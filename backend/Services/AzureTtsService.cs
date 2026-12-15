using System.Net;
using System.Security;
using System.Text;
using Habla.Api.Configuration;
using Habla.Api.Services.Interfaces;
using Microsoft.Extensions.Options;
using Polly;
using Polly.Retry;

namespace Habla.Api.Services;

// Calls Azure AI Speech REST API directly with XML-escaped SSML payloads (zero native SDK dependencies).
public sealed class AzureTtsService(
    HttpClient httpClient,
    IOptions<AzureSpeechOptions> speechOptions,
    IQuotaService quotaService,
    ILogger<AzureTtsService> logger) : ITtsService
{
    private const string OutputFormat = "audio-24khz-48kbitrate-mono-mp3";
    private const string UserAgentValue = "HablaSpanishApp";
    private const string DefaultVoiceName = "es-ES-ElviraNeural";
    private const string SecondaryVoiceName = "es-ES-AlvaroNeural";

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
        string? voice = null,
        bool slow = false,
        bool isOwner = false,
        CancellationToken ct = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(spanishText);

        if (string.IsNullOrWhiteSpace(_options.Key))
        {
            throw new InvalidOperationException("Azure Speech key is not configured.");
        }

        if (string.IsNullOrWhiteSpace(_options.Region))
        {
            throw new InvalidOperationException("Azure Speech region is not configured.");
        }

        if (!isOwner && !await quotaService.IsSandboxTtsAvailableAsync(ct))
        {
            throw new InvalidOperationException("Daily Sandbox TTS quota has been reached.");
        }

        var trimmedText = spanishText.Trim();
        var voiceName = ResolveVoiceName(voice);
        var rate = slow ? "-22%" : "0%";
        var escapedText = SecurityElement.Escape(trimmedText);
        var ssml = BuildSsml(voiceName, rate, escapedText);
        var endpoint = $"https://{_options.Region.Trim()}.tts.speech.microsoft.com/cognitiveservices/v1";

        using var response = await RetryPipeline.ExecuteAsync(async token =>
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
            request.Headers.Add("Ocp-Apim-Subscription-Key", _options.Key);
            request.Headers.Add("X-Microsoft-OutputFormat", OutputFormat);
            request.Headers.TryAddWithoutValidation("User-Agent", UserAgentValue);
            request.Content = new StringContent(ssml, Encoding.UTF8, "application/ssml+xml");
            return await httpClient.SendAsync(request, token);
        }, ct);

        if (!response.IsSuccessStatusCode)
        {
            var errorBody = await response.Content.ReadAsStringAsync(ct);
            var snippet = errorBody.Length <= 400 ? errorBody : errorBody[..400];
            logger.LogError(
                "Azure TTS error ({StatusCode}) in region {Region}: {Snippet}",
                (int)response.StatusCode,
                _options.Region,
                snippet);
            throw new HttpRequestException($"Azure TTS request failed with status {(int)response.StatusCode}.");
        }

        var audioBytes = await response.Content.ReadAsByteArrayAsync(ct);
        if (audioBytes.Length == 0)
        {
            throw new InvalidOperationException("Azure TTS returned an empty audio stream.");
        }

        await quotaService.RecordTtsUsageAsync(trimmedText.Length, isOwner, ct);
        return audioBytes;
    }

    public static string ResolveVoiceName(string? voice)
    {
        return string.Equals(voice?.Trim(), "alvaro", StringComparison.OrdinalIgnoreCase)
            ? SecondaryVoiceName
            : DefaultVoiceName;
    }

    private static string BuildSsml(string voiceName, string rate, string escapedText)
    {
        return $"<speak version='1.0' xml:lang='es-ES'><voice xml:lang='es-ES' name='{voiceName}'><prosody rate='{rate}'>{escapedText}</prosody></voice></speak>";
    }
}
