using System.Diagnostics;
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

// Calls Google Gemini v1beta REST API with SSE streaming, fast secondary-model failover, structured outputs, and latency telemetry.
public sealed partial class GeminiService(
    HttpClient httpClient,
    IOptions<GeminiOptions> geminiOptions,
    IQuotaService quotaService,
    IMemoryCache memoryCache,
    ILogger<GeminiService> logger) : IGeminiService
{
    private const string ApiBaseUrl = "https://generativelanguage.googleapis.com/v1beta/models";
    private const string PrimaryCooldownCacheKey = "gemini:primary_fast_cooldown";
    private const int IngestionMaxRetries = 5;

    private static readonly TimeSpan FastTurnAttemptTimeout = TimeSpan.FromSeconds(8);
    private static readonly TimeSpan FastEvaluationAttemptTimeout = TimeSpan.FromSeconds(10);
    private static readonly TimeSpan PlanningAttemptTimeout = TimeSpan.FromSeconds(12);
    private static readonly TimeSpan IngestionAttemptTimeout = TimeSpan.FromSeconds(45);
    private static readonly TimeSpan FastRetryDelay = TimeSpan.FromMilliseconds(350);
    private static readonly TimeSpan PrimaryCooldownDuration = TimeSpan.FromSeconds(90);

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true
    };

    private readonly GeminiOptions _options = geminiOptions.Value;

    public Task<TResponse> GenerateStructuredAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        Action<string>? onStatusUpdate = null,
        CancellationToken ct = default)
    {
        EnsureConfigured();

        if (profile == GeminiTaskProfile.HeavyIngestion)
        {
            return ExecuteIngestionCallAsync<TResponse>(
                systemInstruction,
                contents,
                responseSchema,
                onStatusUpdate,
                ct);
        }

        return ExecuteInteractiveCallAsync<TResponse>(
            profile,
            systemInstruction,
            contents,
            responseSchema,
            streaming: false,
            onPartialJsonUpdated: null,
            ct);
    }

    public Task<TResponse> GenerateStructuredStreamingAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        Action<string>? onPartialJsonUpdated = null,
        CancellationToken ct = default)
    {
        EnsureConfigured();

        return ExecuteInteractiveCallAsync<TResponse>(
            profile,
            systemInstruction,
            contents,
            responseSchema,
            streaming: true,
            onPartialJsonUpdated,
            ct);
    }

    private void EnsureConfigured()
    {
        if (string.IsNullOrWhiteSpace(_options.ApiKey))
        {
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service is not configured.");
        }
    }

    // Executes interactive calls with tight per-attempt timeouts, fast 350ms backoff, optional SSE streaming, and automatic fallback model pool.
    private async Task<TResponse> ExecuteInteractiveCallAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        bool streaming,
        Action<string>? onPartialJsonUpdated,
        CancellationToken ct)
    {
        var (thinkingLevel, maxOutputTokens, attemptTimeout) = ResolveInteractiveConfig(profile);
        var requestBody = BuildRequestJson(systemInstruction, contents, responseSchema, thinkingLevel, maxOutputTokens);

        var primaryModel = ResolvePrimaryFastModel();
        var fallbackModel = ResolveFallbackFastModel(primaryModel);
        var primaryInCooldown = memoryCache.TryGetValue(PrimaryCooldownCacheKey, out _);

        var totalStopwatch = Stopwatch.StartNew();
        var primaryFailures = 0;
        var currentModel = primaryInCooldown && fallbackModel is not null ? fallbackModel : primaryModel;
        const int maxTotalAttempts = 3;

        UpstreamApiException? lastException = null;

        for (var attempts = 1; attempts <= maxTotalAttempts; attempts++)
        {
            var attemptStopwatch = Stopwatch.StartNew();

            try
            {
                var result = await SendSingleAttemptAsync<TResponse>(
                    currentModel,
                    requestBody,
                    attemptTimeout,
                    streaming,
                    onPartialJsonUpdated,
                    ct);

                totalStopwatch.Stop();
                await quotaService.RecordGeminiCallAsync(ct);

                LogGeminiCompleted(
                    logger,
                    profile,
                    currentModel,
                    streaming,
                    attempts,
                    result.TtftMs,
                    totalStopwatch.ElapsedMilliseconds,
                    result.PromptTokens,
                    result.OutputTokens);

                return result.Payload;
            }
            catch (TransientGeminiAttemptException ex)
            {
                attemptStopwatch.Stop();
                lastException = ex.UpstreamException;

                var isPrimary = string.Equals(currentModel, primaryModel, StringComparison.OrdinalIgnoreCase);
                if (isPrimary)
                {
                    primaryFailures++;
                }

                LogGeminiTransientFailure(
                    logger,
                    profile,
                    currentModel,
                    attempts,
                    maxTotalAttempts,
                    attemptStopwatch.ElapsedMilliseconds,
                    ex.Reason);

                if (attempts >= maxTotalAttempts)
                {
                    break;
                }

                // Switch immediately to fallback pool if primary timed out, stalled >= 3.5s, hit 429, or failed twice.
                switch (isPrimary)
                {
                    case true when fallbackModel is not null:
                    {
                        var shouldSwitchImmediately =
                            ex.IsTimeout
                            || ex.StatusCode == HttpStatusCode.TooManyRequests
                            || attemptStopwatch.ElapsedMilliseconds >= 3500
                            || primaryFailures >= 2;

                        if (shouldSwitchImmediately)
                        {
                            if (primaryFailures >= 2 || ex.IsTimeout)
                            {
                                memoryCache.Set(PrimaryCooldownCacheKey, true, PrimaryCooldownDuration);
                            }

                            currentModel = fallbackModel;
                            continue;
                        }

                        break;
                    }
                    case false when !primaryInCooldown:
                        currentModel = primaryModel;
                        break;
                }

                await Task.Delay(FastRetryDelay, ct);
            }
        }

        throw lastException ?? new UpstreamApiException(
            StatusCodes.Status503ServiceUnavailable,
            "Gemini",
            "AI service is temporarily overloaded. Please try again in a moment.");
    }

    private async Task<AttemptResult<TResponse>> SendSingleAttemptAsync<TResponse>(
        string model,
        string requestBody,
        TimeSpan attemptTimeout,
        bool streaming,
        Action<string>? onPartialJsonUpdated,
        CancellationToken ct)
    {
        var methodSuffix = streaming ? ":streamGenerateContent?alt=sse" : ":generateContent";
        var endpoint = $"{ApiBaseUrl}/{Uri.EscapeDataString(model)}{methodSuffix}";

        using var attemptCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        attemptCts.CancelAfter(attemptTimeout);

        using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
        request.Headers.Add("x-goog-api-key", _options.ApiKey);
        request.Content = new StringContent(requestBody, Encoding.UTF8, "application/json");

        var sw = Stopwatch.StartNew();
        HttpResponseMessage response;
        try
        {
            var completionOption = streaming
                ? HttpCompletionOption.ResponseHeadersRead
                : HttpCompletionOption.ResponseContentRead;
            response = await httpClient.SendAsync(request, completionOption, attemptCts.Token);
        }
        catch (OperationCanceledException ex) when (!ct.IsCancellationRequested)
        {
            throw new TransientGeminiAttemptException(
                isTimeout: true,
                statusCode: null,
                reason: $"Timed out after {(int)attemptTimeout.TotalSeconds}s",
                new UpstreamApiException(
                    StatusCodes.Status503ServiceUnavailable,
                    "Gemini",
                    "AI service is temporarily overloaded. Please try again in a moment.",
                    ex));
        }
        catch (HttpRequestException ex)
        {
            throw new TransientGeminiAttemptException(
                isTimeout: false,
                statusCode: null,
                reason: ex.Message,
                new UpstreamApiException(
                    StatusCodes.Status503ServiceUnavailable,
                    "Gemini",
                    "AI service is temporarily unavailable. Please try again in a moment.",
                    ex));
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                var rawError = await response.Content.ReadAsStringAsync(ct);
                var snippet = rawError.Length <= 400 ? rawError : rawError[..400];
                var mappedStatus = response.StatusCode == HttpStatusCode.TooManyRequests
                    ? StatusCodes.Status429TooManyRequests
                    : StatusCodes.Status503ServiceUnavailable;
                var message = mappedStatus == StatusCodes.Status429TooManyRequests
                    ? "AI service rate limit exceeded. Please wait a moment and try again."
                    : "AI service is temporarily overloaded. Please try again in a moment.";

                var upstreamEx = new UpstreamApiException(mappedStatus, "Gemini", message);

                if (response.StatusCode is HttpStatusCode.TooManyRequests
                    or HttpStatusCode.ServiceUnavailable
                    or HttpStatusCode.BadGateway
                    or HttpStatusCode.GatewayTimeout)
                {
                    throw new TransientGeminiAttemptException(
                        isTimeout: false,
                        statusCode: response.StatusCode,
                        reason: $"HTTP {(int)response.StatusCode}: {snippet}",
                        upstreamEx);
                }

                LogGeminiNonRetryableError(logger, (int)response.StatusCode, model, snippet);
                throw upstreamEx;
            }

            if (streaming)
            {
                try
                {
                    var streamed = await ReadSseStreamAsync(response, sw, onPartialJsonUpdated, attemptCts.Token);
                    var parsedStream = DeserializeStructuredPayload<TResponse>(streamed.JsonText);
                    return new AttemptResult<TResponse>(
                        parsedStream,
                        streamed.TtftMs,
                        streamed.PromptTokens,
                        streamed.OutputTokens);
                }
                catch (UpstreamApiException ex)
                {
                    // Truncated or empty SSE streams are transient upstream glitches; retry automatically instead of surfacing 503.
                    throw new TransientGeminiAttemptException(
                        isTimeout: false,
                        statusCode: null,
                        reason: ex.Message,
                        ex);
                }
                catch (OperationCanceledException ex) when (!ct.IsCancellationRequested)
                {
                    throw new TransientGeminiAttemptException(
                        isTimeout: true,
                        statusCode: null,
                        reason: $"Stream timed out after {(int)attemptTimeout.TotalSeconds}s",
                        new UpstreamApiException(
                            StatusCodes.Status503ServiceUnavailable,
                            "Gemini",
                            "AI service is temporarily overloaded. Please try again in a moment.",
                            ex));
                }
                catch (IOException ex)
                {
                    throw new TransientGeminiAttemptException(
                        isTimeout: false,
                        statusCode: null,
                        reason: $"Stream read error: {ex.Message}",
                        new UpstreamApiException(
                            StatusCodes.Status503ServiceUnavailable,
                            "Gemini",
                            "AI service connection was interrupted. Please try again in a moment.",
                            ex));
                }
            }

            var rawBody = await response.Content.ReadAsStringAsync(attemptCts.Token);
            var ttftMs = sw.ElapsedMilliseconds;
            var (outputJson, promptTokens, outputTokens) = ExtractCandidateJsonAndUsage(rawBody);
            var parsed = DeserializeStructuredPayload<TResponse>(outputJson);
            return new AttemptResult<TResponse>(parsed, ttftMs, promptTokens, outputTokens);
        }
    }

    private static async Task<(string JsonText, long TtftMs, int? PromptTokens, int? OutputTokens)> ReadSseStreamAsync(
        HttpResponseMessage response,
        Stopwatch sw,
        Action<string>? onPartialJsonUpdated,
        CancellationToken ct)
    {
        await using var stream = await response.Content.ReadAsStreamAsync(ct);
        using var reader = new StreamReader(stream, Encoding.UTF8);

        var accumulated = new StringBuilder(512);
        long? ttftMs = null;
        int? promptTokens = null;
        int? outputTokens = null;

        while (true)
        {
            var line = await reader.ReadLineAsync(ct);
            if (line is null)
            {
                break;
            }

            if (!line.StartsWith("data:", StringComparison.Ordinal))
            {
                continue;
            }

            var dataPayload = line[5..].Trim();
            if (dataPayload.Length == 0 || dataPayload == "[DONE]")
            {
                continue;
            }

            using var chunkDoc = JsonDocument.Parse(dataPayload);
            var root = chunkDoc.RootElement;

            if (root.TryGetProperty("usageMetadata", out var usage))
            {
                if (usage.TryGetProperty("promptTokenCount", out var pTok) && pTok.TryGetInt32(out var pVal))
                {
                    promptTokens = pVal;
                }

                if (usage.TryGetProperty("candidatesTokenCount", out var cTok) && cTok.TryGetInt32(out var cVal))
                {
                    outputTokens = cVal;
                }
            }

            if (!root.TryGetProperty("candidates", out var candidates) || candidates.GetArrayLength() == 0)
            {
                continue;
            }

            var firstCandidate = candidates[0];
            if (!firstCandidate.TryGetProperty("content", out var content)
                || !content.TryGetProperty("parts", out var parts))
            {
                continue;
            }

            var appendedAny = false;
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

                var delta = textProp.GetString();
                if (string.IsNullOrEmpty(delta))
                {
                    continue;
                }

                ttftMs ??= sw.ElapsedMilliseconds;
                accumulated.Append(delta);
                appendedAny = true;
            }

            if (appendedAny && onPartialJsonUpdated is not null)
            {
                onPartialJsonUpdated(accumulated.ToString());
            }
        }

        var fullJson = accumulated.ToString().Trim();
        if (fullJson.Length == 0)
        {
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service returned an empty streamed response.");
        }

        return (fullJson, ttftMs ?? sw.ElapsedMilliseconds, promptTokens, outputTokens);
    }

    // Preserves the 5-retry exponential background pipeline specifically for long-running PDF ingestion jobs.
    private async Task<TResponse> ExecuteIngestionCallAsync<TResponse>(
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        Action<string>? onStatusUpdate,
        CancellationToken ct)
    {
        var model = ResolvePrimaryFastModel();
        var endpoint = $"{ApiBaseUrl}/{Uri.EscapeDataString(model)}:generateContent";
        var requestBody = BuildRequestJson(systemInstruction, contents, responseSchema, "low", maxOutputTokens: null);
        var retryPipeline = BuildIngestionRetryPipeline(onStatusUpdate);

        HttpResponseMessage response;
        try
        {
            response = await retryPipeline.ExecuteAsync(async token =>
            {
                using var attemptCts = CancellationTokenSource.CreateLinkedTokenSource(token);
                attemptCts.CancelAfter(IngestionAttemptTimeout);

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
                        $"Gemini ingestion request to '{model}' timed out after {(int)IngestionAttemptTimeout.TotalSeconds}s.");
                }
            }, ct);
        }
        catch (TimeoutException ex)
        {
            LogGeminiIngestionTimeout(logger, ex, model);
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service is temporarily overloaded. Please try again in a moment.",
                ex);
        }
        catch (HttpRequestException ex)
        {
            LogGeminiIngestionNetworkError(logger, ex, model);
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
                LogGeminiIngestionApiError(logger, (int)response.StatusCode, model, snippet);

                var mappedStatus = response.StatusCode == HttpStatusCode.TooManyRequests
                    ? StatusCodes.Status429TooManyRequests
                    : StatusCodes.Status503ServiceUnavailable;
                var message = mappedStatus == StatusCodes.Status429TooManyRequests
                    ? "AI service rate limit exceeded. Please wait a moment and try again."
                    : "AI service is temporarily overloaded. Please try again in a moment.";

                throw new UpstreamApiException(mappedStatus, "Gemini", message);
            }

            await quotaService.RecordGeminiCallAsync(ct);
            var (outputJson, _, _) = ExtractCandidateJsonAndUsage(rawBody);
            return DeserializeStructuredPayload<TResponse>(outputJson);
        }
    }

    private string ResolvePrimaryFastModel()
    {
        return string.IsNullOrWhiteSpace(_options.FastModel)
            ? _options.HeavyModel
            : _options.FastModel.Trim();
    }

    private string? ResolveFallbackFastModel(string primaryModel)
    {
        var candidate = _options.FallbackFastModel.Trim();
        if (candidate.Length == 0 || string.Equals(candidate, primaryModel, StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        return candidate;
    }

    private static (string ThinkingLevel, int? MaxOutputTokens, TimeSpan AttemptTimeout) ResolveInteractiveConfig(
        GeminiTaskProfile profile)
    {
        return profile switch
        {
            GeminiTaskProfile.FastTurn => ("minimal", 380, FastTurnAttemptTimeout),
            GeminiTaskProfile.FastEvaluation => ("minimal", 480, FastEvaluationAttemptTimeout),
            GeminiTaskProfile.HeavyPlanning => ("minimal", 1400, PlanningAttemptTimeout),
            _ => ("minimal", 480, FastEvaluationAttemptTimeout)
        };
    }

    private static ResiliencePipeline<HttpResponseMessage> BuildIngestionRetryPipeline(Action<string>? onStatusUpdate)
    {
        return new ResiliencePipelineBuilder<HttpResponseMessage>()
            .AddRetry(new RetryStrategyOptions<HttpResponseMessage>
            {
                MaxRetryAttempts = IngestionMaxRetries,
                BackoffType = DelayBackoffType.Exponential,
                Delay = TimeSpan.FromSeconds(3),
                MaxDelay = TimeSpan.FromSeconds(30),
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
                        ? $"Osiągnięto chwilowy limit zapytań AI - ponawiam próbę {nextAttempt}/{IngestionMaxRetries} za {waitSeconds} s..."
                        : $"Chwilowe przeciążenie AI - ponawiam próbę {nextAttempt}/{IngestionMaxRetries} za {waitSeconds} s...";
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
        string thinkingLevel,
        int? maxOutputTokens)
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

        var generationConfig = new JsonObject
        {
            ["responseMimeType"] = "application/json",
            ["responseSchema"] = JsonNode.Parse(responseSchema.GetRawText()),
            ["thinkingConfig"] = new JsonObject
            {
                ["thinkingLevel"] = thinkingLevel
            }
        };

        if (maxOutputTokens is { } maxTokens)
        {
            generationConfig["maxOutputTokens"] = maxTokens;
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
            ["generationConfig"] = generationConfig
        };

        return payload.ToJsonString();
    }

    private static (string JsonText, int? PromptTokens, int? OutputTokens) ExtractCandidateJsonAndUsage(
        string responseBody)
    {
        using var document = JsonDocument.Parse(responseBody);
        var root = document.RootElement;

        int? promptTokens = null;
        int? outputTokens = null;
        if (root.TryGetProperty("usageMetadata", out var usage))
        {
            if (usage.TryGetProperty("promptTokenCount", out var pTok) && pTok.TryGetInt32(out var pVal))
            {
                promptTokens = pVal;
            }

            if (usage.TryGetProperty("candidatesTokenCount", out var cTok) && cTok.TryGetInt32(out var cVal))
            {
                outputTokens = cVal;
            }
        }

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
                return (text, promptTokens, outputTokens);
            }
        }

        throw new UpstreamApiException(
            StatusCodes.Status503ServiceUnavailable,
            "Gemini",
            "AI service returned no JSON text part.");
    }

    private static TResponse DeserializeStructuredPayload<TResponse>(string outputJson)
    {
        try
        {
            var parsed = JsonSerializer.Deserialize<TResponse>(outputJson, JsonOptions);
            return parsed ?? throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service returned an empty structured response.");
        }
        catch (JsonException ex)
        {
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Gemini",
                "AI service returned a malformed structured response.",
                ex);
        }
    }

    private sealed record AttemptResult<TResponse>(
        TResponse Payload,
        long TtftMs,
        int? PromptTokens,
        int? OutputTokens);

    private sealed class TransientGeminiAttemptException(
        bool isTimeout,
        HttpStatusCode? statusCode,
        string reason,
        UpstreamApiException upstreamException) : Exception(reason)
    {
        public bool IsTimeout { get; } = isTimeout;
        public HttpStatusCode? StatusCode { get; } = statusCode;
        public string Reason { get; } = reason;
        public UpstreamApiException UpstreamException { get; } = upstreamException;
    }

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Gemini {Profile} completed: model={Model}, streaming={Streaming}, attempts={Attempts}, ttftMs={TtftMs}, totalMs={TotalMs}, promptTok={PromptTok}, outTok={OutTok}")]
    private static partial void LogGeminiCompleted(
        ILogger logger,
        GeminiTaskProfile profile,
        string model,
        bool streaming,
        int attempts,
        long ttftMs,
        long totalMs,
        int? promptTok,
        int? outTok);

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Gemini {Profile} transient failure on model={Model} (attempt {Attempt}/{MaxAttempts}, {AttemptMs}ms): {Reason}")]
    private static partial void LogGeminiTransientFailure(
        ILogger logger,
        GeminiTaskProfile profile,
        string model,
        int attempt,
        int maxAttempts,
        long attemptMs,
        string reason);

    [LoggerMessage(
        Level = LogLevel.Error,
        Message = "Gemini API non-retryable error ({StatusCode}) for model {Model}: {Snippet}")]
    private static partial void LogGeminiNonRetryableError(ILogger logger, int statusCode, string model, string snippet);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Gemini ingestion request timed out for model {Model}")]
    private static partial void LogGeminiIngestionTimeout(ILogger logger, Exception ex, string model);

    [LoggerMessage(Level = LogLevel.Error, Message = "Gemini ingestion network error for model {Model}")]
    private static partial void LogGeminiIngestionNetworkError(ILogger logger, Exception ex, string model);

    [LoggerMessage(
        Level = LogLevel.Error,
        Message = "Gemini ingestion API error ({StatusCode}) for model {Model}: {Snippet}")]
    private static partial void LogGeminiIngestionApiError(ILogger logger, int statusCode, string model, string snippet);
}
