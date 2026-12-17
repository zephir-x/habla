using System.Net;
using System.Security;
using System.Text;
using Habla.Api.Configuration;
using Habla.Api.Models;
using Habla.Api.Services.Interfaces;
using Microsoft.Extensions.Options;
using Polly;
using Polly.Retry;

namespace Habla.Api.Services;

// Calls Azure AI Speech REST API directly with XML-escaped SSML payloads using es-ES-ElviraNeural.
public sealed partial class AzureTtsService(
    HttpClient httpClient,
    IOptions<AzureSpeechOptions> speechOptions,
    IQuotaService quotaService,
    ILogger<AzureTtsService> logger) : ITtsService
{
    private const string OutputFormat = "audio-24khz-48kbitrate-mono-mp3";
    private const string UserAgentValue = "HablaSpanishApp";
    private const string VoiceName = "es-ES-ElviraNeural";

    private static readonly ResiliencePipeline<HttpResponseMessage> RetryPipeline =
        new ResiliencePipelineBuilder<HttpResponseMessage>()
            .AddRetry(new RetryStrategyOptions<HttpResponseMessage>
            {
                MaxRetryAttempts = 2,
                BackoffType = DelayBackoffType.Exponential,
                Delay = TimeSpan.FromSeconds(1),
                UseJitter = true,
                ShouldHandle = new PredicateBuilder<HttpResponseMessage>()
                    .Handle<HttpRequestException>()
                    .HandleResult(response =>
                        response.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.ServiceUnavailable)
            })
            .Build();

    private readonly AzureSpeechOptions _options = speechOptions.Value;

    public async Task<byte[]> SynthesizeMp3Async(
        string spanishText,
        bool slow = false,
        bool isOwner = false,
        CancellationToken ct = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(spanishText);

        if (string.IsNullOrWhiteSpace(_options.Key) || string.IsNullOrWhiteSpace(_options.Region))
        {
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "AzureSpeech",
                "Speech synthesis service is not configured.");
        }

        if (!isOwner && !await quotaService.IsSandboxTtsAvailableAsync(ct))
        {
            throw new ServiceOperationException(
                StatusCodes.Status429TooManyRequests,
                "Daily Sandbox TTS quota has been reached. Try again after midnight UTC.");
        }

        var trimmedText = spanishText.Trim();
        var rate = slow ? "-22%" : "0%";
        var escapedText = SecurityElement.Escape(trimmedText);
        var ssml = BuildSsml(rate, escapedText);
        var endpoint = $"https://{_options.Region.Trim()}.tts.speech.microsoft.com/cognitiveservices/v1";

        HttpResponseMessage response;
        try
        {
            response = await RetryPipeline.ExecuteAsync(async token =>
            {
                using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
                request.Headers.Add("Ocp-Apim-Subscription-Key", _options.Key);
                request.Headers.Add("X-Microsoft-OutputFormat", OutputFormat);
                request.Headers.TryAddWithoutValidation("User-Agent", UserAgentValue);
                request.Content = new StringContent(ssml, Encoding.UTF8, "application/ssml+xml");
                return await httpClient.SendAsync(request, token);
            }, ct);
        }
        catch (HttpRequestException ex)
        {
            LogTtsNetworkError(logger, ex, _options.Region);
            throw new UpstreamApiException(
                StatusCodes.Status503ServiceUnavailable,
                "AzureSpeech",
                "Speech synthesis service is temporarily unavailable.",
                ex);
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                var errorBody = await response.Content.ReadAsStringAsync(ct);
                var snippet = errorBody.Length <= 400 ? errorBody : errorBody[..400];
                LogTtsHttpError(logger, (int)response.StatusCode, _options.Region, snippet);

                var mappedStatus = response.StatusCode == HttpStatusCode.TooManyRequests
                    ? StatusCodes.Status429TooManyRequests
                    : StatusCodes.Status503ServiceUnavailable;
                var message = mappedStatus == StatusCodes.Status429TooManyRequests
                    ? "Speech synthesis rate limit exceeded."
                    : "Speech synthesis service is temporarily unavailable.";

                throw new UpstreamApiException(mappedStatus, "AzureSpeech", message);
            }

            var audioBytes = await response.Content.ReadAsByteArrayAsync(ct);
            if (audioBytes.Length == 0)
            {
                throw new UpstreamApiException(
                    StatusCodes.Status503ServiceUnavailable,
                    "AzureSpeech",
                    "Speech synthesis service returned an empty audio stream.");
            }

            await quotaService.RecordTtsUsageAsync(trimmedText.Length, isOwner, ct);
            return audioBytes;
        }
    }

    private static string BuildSsml(string rate, string escapedText)
    {
        return $"<speak version='1.0' xml:lang='es-ES'><voice xml:lang='es-ES' name='{VoiceName}'><prosody rate='{rate}'>{escapedText}</prosody></voice></speak>";
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Azure TTS network error in region {Region}")]
    private static partial void LogTtsNetworkError(ILogger logger, Exception ex, string region);

    [LoggerMessage(Level = LogLevel.Error, Message = "Azure TTS error ({StatusCode}) in region {Region}: {Snippet}")]
    private static partial void LogTtsHttpError(ILogger logger, int statusCode, string region, string snippet);
}
