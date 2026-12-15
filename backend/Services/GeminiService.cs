using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Habla.Api.Configuration;
using Habla.Api.Models;
using Habla.Api.Services.Interfaces;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using Polly;
using Polly.Retry;

namespace Habla.Api.Services;

// Calls Google Gemini v1beta REST API with dual-model routing, HeavyModel 429 fail-fast cooldown, and Structured Outputs.
public sealed class GeminiService(
    HttpClient httpClient,
    IOptions<GeminiOptions> geminiOptions,
    IQuotaService quotaService,
    IMemoryCache memoryCache,
    ILogger<GeminiService> logger) : IGeminiService
{
    private const string ApiBaseUrl = "https://generativelanguage.googleapis.com/v1beta/models";
    private const string HeavyCooldownCacheKey = "gemini:heavy-model-cooldown";
    private static readonly TimeSpan HeavyCooldownDuration = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan HeavyAttemptTimeout = TimeSpan.FromSeconds(45);
    private static readonly TimeSpan FastAttemptTimeout = TimeSpan.FromSeconds(30);

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true
    };

    private static readonly ResiliencePipeline<HttpResponseMessage> FastRetryPipeline =
        new ResiliencePipelineBuilder<HttpResponseMessage>()
            .AddRetry(new RetryStrategyOptions<HttpResponseMessage>
            {
                MaxRetryAttempts = 2,
                BackoffType = DelayBackoffType.Exponential,
                Delay = TimeSpan.FromSeconds(2),
                UseJitter = true,
                ShouldHandle = new PredicateBuilder<HttpResponseMessage>()
                    .Handle<HttpRequestException>()
                    .Handle<TimeoutException>()
                    .HandleResult(response =>
                        response.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.ServiceUnavailable)
            })
            .Build();

    private static readonly ResiliencePipeline<HttpResponseMessage> HeavyRetryPipeline =
        new ResiliencePipelineBuilder<HttpResponseMessage>()
            .AddRetry(new RetryStrategyOptions<HttpResponseMessage>
            {
                MaxRetryAttempts = 2,
                BackoffType = DelayBackoffType.Exponential,
                Delay = TimeSpan.FromSeconds(2),
                UseJitter = true,
                ShouldHandle = new PredicateBuilder<HttpResponseMessage>()
                    .Handle<HttpRequestException>()
                    .Handle<TimeoutException>()
                    .HandleResult(response => response.StatusCode == HttpStatusCode.ServiceUnavailable)
            })
            .Build();

    private readonly GeminiOptions _options = geminiOptions.Value;

    public async Task<TResponse> GenerateStructuredAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(_options.ApiKey))
        {
            throw new InvalidOperationException("Gemini API key is not configured.");
        }

        var (primaryModel, primaryThinking, usesHeavyModel) = ResolveRouting(profile);
        var hasDistinctFastFallback = usesHeavyModel
            && !string.Equals(primaryModel, _options.FastModel, StringComparison.OrdinalIgnoreCase);

        if (hasDistinctFastFallback && memoryCache.TryGetValue(HeavyCooldownCacheKey, out _))
        {
            if (logger.IsEnabled(LogLevel.Warning))
            {
                logger.LogWarning(
                    "Heavy Gemini model {HeavyModel} is in 429 cooldown; routing {Profile} directly to {FastModel}",
                    primaryModel,
                    profile,
                    _options.FastModel);
            }

            return await ExecuteStructuredCallAsync<TResponse>(
                _options.FastModel,
                "low",
                profile,
                systemInstruction,
                contents,
                responseSchema,
                FastAttemptTimeout,
                FastRetryPipeline,
                ct);
        }

        var primaryTimeout = usesHeavyModel ? HeavyAttemptTimeout : FastAttemptTimeout;
        var primaryPipeline = usesHeavyModel ? HeavyRetryPipeline : FastRetryPipeline;

        try
        {
            return await ExecuteStructuredCallAsync<TResponse>(
                primaryModel,
                primaryThinking,
                profile,
                systemInstruction,
                contents,
                responseSchema,
                primaryTimeout,
                primaryPipeline,
                ct);
        }
        catch (Exception ex) when (hasDistinctFastFallback && IsTransientAvailabilityFailure(ex))
        {
            if (ex is HttpRequestException { StatusCode: HttpStatusCode.TooManyRequests })
            {
                memoryCache.Set(HeavyCooldownCacheKey, true, HeavyCooldownDuration);
            }

            if (logger.IsEnabled(LogLevel.Warning))
            {
                logger.LogWarning(
                    ex,
                    "Heavy Gemini model {HeavyModel} unavailable for {Profile}; falling back to {FastModel}",
                    primaryModel,
                    profile,
                    _options.FastModel);
            }

            return await ExecuteStructuredCallAsync<TResponse>(
                _options.FastModel,
                "low",
                profile,
                systemInstruction,
                contents,
                responseSchema,
                FastAttemptTimeout,
                FastRetryPipeline,
                ct);
        }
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

        using var response = await retryPipeline.ExecuteAsync(async token =>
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
            throw new HttpRequestException(
                $"Gemini API request failed with status {(int)response.StatusCode} for model '{model}'.",
                null,
                response.StatusCode);
        }

        var outputJson = ExtractCandidateJsonText(rawBody);
        var parsed = JsonSerializer.Deserialize<TResponse>(outputJson, JsonOptions);
        return parsed ?? throw new InvalidOperationException("Gemini returned an empty or null structured JSON payload.");
    }

    private static bool IsTransientAvailabilityFailure(Exception ex)
    {
        return ex is TimeoutException
            or HttpRequestException
            {
                StatusCode: HttpStatusCode.TooManyRequests or HttpStatusCode.ServiceUnavailable
            };
    }

    private (string Model, string ThinkingLevel, bool UsesHeavyModel) ResolveRouting(GeminiTaskProfile profile)
    {
        return profile switch
        {
            GeminiTaskProfile.HeavyIngestion => (_options.HeavyModel, "medium", true),
            GeminiTaskProfile.HeavyPlanning => (_options.FastModel, "low", false),
            GeminiTaskProfile.FastTurn => (_options.FastModel, "minimal", false),
            GeminiTaskProfile.FastEvaluation => (_options.FastModel, "low", false),
            _ => throw new ArgumentOutOfRangeException(nameof(profile), profile, "Unknown Gemini task profile.")
        };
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
            throw new InvalidOperationException("Gemini response contained no candidates.");
        }

        var firstCandidate = candidates[0];
        if (!firstCandidate.TryGetProperty("content", out var content)
            || !content.TryGetProperty("parts", out var parts))
        {
            throw new InvalidOperationException("Gemini candidate contained no content parts.");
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

        throw new InvalidOperationException("Gemini response contained no JSON text part.");
    }
}
