using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Habla.Api.Configuration;
using Habla.Api.Models;
using Habla.Api.Services.Interfaces;
using Microsoft.Extensions.Options;
using Polly;
using Polly.Retry;

namespace Habla.Api.Services;

// Calls Google Gemini v1beta REST API using FastModel routing, profile-specific Polly retries, and Structured Outputs.
public sealed class GeminiService(
    HttpClient httpClient,
    IOptions<GeminiOptions> geminiOptions,
    IQuotaService quotaService,
    ILogger<GeminiService> logger) : IGeminiService
{
    private const string ApiBaseUrl = "https://generativelanguage.googleapis.com/v1beta/models";
    private const int InteractiveMaxRetries = 2;
    private const int IngestionMaxRetries = 5;
    private static readonly TimeSpan FastTurnAttemptTimeout = TimeSpan.FromSeconds(16);
    private static readonly TimeSpan InteractiveAttemptTimeout = TimeSpan.FromSeconds(25);
    private static readonly TimeSpan IngestionAttemptTimeout = TimeSpan.FromSeconds(45);

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true
    };

    private static readonly ResiliencePipeline<HttpResponseMessage> InteractiveRetryPipeline =
        BuildRetryPipeline(InteractiveMaxRetries, TimeSpan.FromSeconds(2), TimeSpan.FromSeconds(10), null);

    private readonly GeminiOptions _options = geminiOptions.Value;

    public async Task<TResponse> GenerateStructuredAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        CancellationToken ct = default,
        Action<string>? onStatusUpdate = null)
    {
        if (string.IsNullOrWhiteSpace(_options.ApiKey))
        {
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service is not configured.");
        }

        var (model, thinkingLevel, isBackgroundIngestion) = ResolveRouting(profile);
        var attemptTimeout = profile switch
        {
            GeminiTaskProfile.HeavyIngestion => IngestionAttemptTimeout,
            GeminiTaskProfile.FastTurn => FastTurnAttemptTimeout,
            _ => InteractiveAttemptTimeout
        };
        var retryPipeline = isBackgroundIngestion
            ? BuildRetryPipeline(IngestionMaxRetries, TimeSpan.FromSeconds(3), TimeSpan.FromSeconds(30), onStatusUpdate)
            : onStatusUpdate is null
                ? InteractiveRetryPipeline
                : BuildRetryPipeline(InteractiveMaxRetries, TimeSpan.FromSeconds(2), TimeSpan.FromSeconds(10), onStatusUpdate);

        return await ExecuteStructuredCallAsync<TResponse>(
            model,
            thinkingLevel,
            profile,
            systemInstruction,
            contents,
            responseSchema,
            attemptTimeout,
            retryPipeline,
            ct);
    }

    private async Task<TResponse> ExecuteStructuredCallAsync<TResponse>(
        string model,
        string thinkingLevel,
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        TimeSpan attemptTimeout,
        ResiliencePipeline<HttpResponseMessage> retryPipeline,
        CancellationToken ct)
    {
        var endpoint = $"{ApiBaseUrl}/{Uri.EscapeDataString(model)}:generateContent";
        var requestBody = BuildRequestJson(systemInstruction, contents, responseSchema, thinkingLevel);

        await quotaService.RecordGeminiCallAsync(ct);

        HttpResponseMessage response;
        try
        {
            response = await retryPipeline.ExecuteAsync(async token =>
            {
                using var attemptCts = CancellationTokenSource.CreateLinkedTokenSource(token);
                attemptCts.CancelAfter(attemptTimeout);

                using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
                request.Headers.Add("x-goog-api-key", _options.ApiKey);
                request.Content = new StringContent(requestBody, Encoding.UTF8, "application/json");

                try
                {
                    return await httpClient.SendAsync(request, attemptCts.Token);
                }
                catch (OperationCanceledException) when (!token.IsCancellationRequested)
                {
                    throw new TimeoutException(
                        $"Gemini request to '{model}' timed out after {(int)attemptTimeout.TotalSeconds}s.");
                }
            }, ct);
        }
        catch (TimeoutException ex)
        {
            logger.LogWarning(ex, "Gemini request timed out for model {Model} profile {Profile}", model, profile);
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service is temporarily overloaded. Please try again in a moment.",
                ex);
        }
        catch (HttpRequestException ex)
        {
            logger.LogError(ex, "Gemini network error for model {Model} profile {Profile}", model, profile);
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service is temporarily unavailable. Please try again in a moment.",
                ex);
        }

        using (response)
        {
            var rawBody = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
            {
                var snippet = rawBody.Length <= 500 ? rawBody : rawBody[..500];
                logger.LogError(
                    "Gemini API error ({StatusCode}) for model {Model} profile {Profile}: {Snippet}",
                    (int)response.StatusCode,
                    model,
                    profile,
                    snippet);

                var mappedStatus = response.StatusCode == HttpStatusCode.TooManyRequests
                    ? StatusCodes.Status429TooManyRequests
                    : StatusCodes.Status503ServiceUnavailable;
                var message = mappedStatus == StatusCodes.Status429TooManyRequests
                    ? "AI service rate limit exceeded. Please wait a moment and try again."
                    : "AI service is temporarily overloaded. Please try again in a moment.";

                throw new UpstreamApiException(mappedStatus, "Gemini", message);
            }

            var outputJson = ExtractCandidateJsonText(rawBody);
            var parsed = JsonSerializer.Deserialize<TResponse>(outputJson, JsonOptions);
            return parsed ?? throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service returned an empty structured response.");
        }
    }

    private (string Model, string ThinkingLevel, bool IsBackgroundIngestion) ResolveRouting(GeminiTaskProfile profile)
    {
        var activeModel = string.IsNullOrWhiteSpace(_options.FastModel)
            ? _options.HeavyModel
            : _options.FastModel;

        return profile switch
        {
            GeminiTaskProfile.HeavyIngestion => (activeModel, "low", true),
            GeminiTaskProfile.HeavyPlanning => (activeModel, "low", false),
            GeminiTaskProfile.FastTurn => (activeModel, "minimal", false),
            GeminiTaskProfile.FastEvaluation => (activeModel, "low", false),
            _ => throw new ArgumentOutOfRangeException(nameof(profile), profile, "Unknown Gemini task profile.")
        };
    }

    private static ResiliencePipeline<HttpResponseMessage> BuildRetryPipeline(
        int maxRetries,
        TimeSpan baseDelay,
        TimeSpan maxDelay,
        Action<string>? onStatusUpdate)
    {
        return new ResiliencePipelineBuilder<HttpResponseMessage>()
            .AddRetry(new RetryStrategyOptions<HttpResponseMessage>
            {
                MaxRetryAttempts = maxRetries,
                BackoffType = DelayBackoffType.Exponential,
                Delay = baseDelay,
                MaxDelay = maxDelay,
                UseJitter = true,
                ShouldHandle = new PredicateBuilder<HttpResponseMessage>()
                    .Handle<HttpRequestException>()
                    .Handle<TimeoutException>()
                    .HandleResult(response =>
                        response.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.ServiceUnavailable),
                OnRetry = args =>
                {
                    var statusCode = args.Outcome.Result?.StatusCode;
                    args.Outcome.Result?.Dispose();

                    if (onStatusUpdate is null)
                    {
                        return ValueTask.CompletedTask;
                    }

                    var nextAttempt = args.AttemptNumber + 1;
                    var waitSeconds = Math.Max(1, (int)Math.Ceiling(args.RetryDelay.TotalSeconds));
                    var message = statusCode == HttpStatusCode.TooManyRequests
                        ? $"Osiągnięto chwilowy limit zapytań AI — ponawiam próbę {nextAttempt}/{maxRetries} za {waitSeconds} s..."
                        : $"Chwilowe przeciążenie AI — ponawiam próbę {nextAttempt}/{maxRetries} za {waitSeconds} s...";
                    onStatusUpdate(message);

                    return ValueTask.CompletedTask;
                }
            })
            .Build();
    }

    private static string BuildRequestJson(
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        string thinkingLevel)
    {
        var contentsArray = new JsonArray();
        foreach (var turn in contents)
        {
            var partsArray = new JsonArray();
            foreach (var part in turn.Parts)
            {
                if (part.Text is not null)
                {
                    partsArray.Add(new JsonObject { ["text"] = part.Text });
                }
                else if (part.MimeType is not null && part.Base64Data is not null)
                {
                    partsArray.Add(new JsonObject
                    {
                        ["inlineData"] = new JsonObject
                        {
                            ["mimeType"] = part.MimeType,
                            ["data"] = part.Base64Data
                        }
                    });
                }
            }

            contentsArray.Add(new JsonObject
            {
                ["role"] = turn.Role,
                ["parts"] = partsArray
            });
        }

        var payload = new JsonObject
        {
            ["systemInstruction"] = new JsonObject
            {
                ["parts"] = new JsonArray
                {
                    new JsonObject { ["text"] = systemInstruction }
                }
            },
            ["contents"] = contentsArray,
            ["generationConfig"] = new JsonObject
            {
                ["responseMimeType"] = "application/json",
                ["responseSchema"] = JsonNode.Parse(responseSchema.GetRawText()),
                ["thinkingConfig"] = new JsonObject
                {
                    ["thinkingLevel"] = thinkingLevel
                }
            }
        };

        return payload.ToJsonString();
    }

    private static string ExtractCandidateJsonText(string responseBody)
    {
        using var document = JsonDocument.Parse(responseBody);
        var root = document.RootElement;

        if (!root.TryGetProperty("candidates", out var candidates) || candidates.GetArrayLength() == 0)
        {
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service returned no candidates.");
        }

        var firstCandidate = candidates[0];
        if (!firstCandidate.TryGetProperty("content", out var content)
            || !content.TryGetProperty("parts", out var parts))
        {
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service returned an empty candidate.");
        }

        foreach (var part in parts.EnumerateArray())
        {
            if (part.TryGetProperty("thought", out var thoughtProp)
                && thoughtProp.ValueKind == JsonValueKind.True)
            {
                continue;
            }

            if (!part.TryGetProperty("text", out var textProp) || textProp.ValueKind != JsonValueKind.String)
            {
                continue;
            }

            var text = textProp.GetString();
            if (!string.IsNullOrWhiteSpace(text))
            {
                return text;
            }
        }

        throw new UpstreamApiException(
            StatusCodes.Status503ServiceUnavailable,
            "Gemini",
            "AI service returned no JSON text part.");
    }
}
