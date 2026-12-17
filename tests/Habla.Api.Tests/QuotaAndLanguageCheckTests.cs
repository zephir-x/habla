using System.Net;
using Habla.Api.Models;
using Habla.Api.Tests.Infrastructure;
using Xunit;

namespace Habla.Api.Tests;

// Verifies per-IP Demo turn caps, TTS character caps, CF-Connecting-IP resolution, and 24h RAM caches.
public sealed class QuotaAndLanguageCheckTests
{
    [Fact]
    public async Task AuthMeReflectsConfiguredLimitAndDoesNotConsumeTurns()
    {
        await using var factory = new HablaApiFactory(maxTurnsPerIpDaily: 3);
        using var client = factory.CreateHttpsClient("198.51.100.40");

        var first = await client.GetFromJsonAsync<AuthMeResponse>("/api/auth/me");
        var second = await client.GetFromJsonAsync<AuthMeResponse>("/api/auth/me");

        Assert.NotNull(first);
        Assert.NotNull(second);
        Assert.Equal(3, first.SandboxMaxTurns);
        Assert.Equal(3, first.SandboxRemainingTurns);
        Assert.Equal(3, second.SandboxRemainingTurns);
        Assert.True(second.SandboxAvailable);
    }

    [Fact]
    public async Task DailyPerIpTurnLimitEnforces429WhileDistinctIpRemainsAvailable()
    {
        await using var factory = new HablaApiFactory(maxTurnsPerIpDaily: 2);
        factory.Gemini.SetupResponse(() => new LanguageCheckModelOutput(
            Status: "translated",
            DetectedDirection: "ui_to_es",
            CorrectedSpanish: "Hola.",
            Translation: "Cześć.",
            Note: "Przetłumaczyłam.",
            ExampleEs: null,
            ExampleTranslation: null));

        using var ipOne = factory.CreateHttpsClient("198.51.100.41");
        using var ipTwo = factory.CreateHttpsClient("198.51.100.42");

        var firstRes = await ipOne.PostAsJsonAsync("/api/language/check", new LanguageCheckRequest("cześć", "pl"));
        var secondRes = await ipOne.PostAsJsonAsync("/api/language/check", new LanguageCheckRequest("dobranoc", "pl"));
        var thirdRes = await ipOne.PostAsJsonAsync("/api/language/check", new LanguageCheckRequest("dziękuję", "pl"));

        Assert.Equal(HttpStatusCode.OK, firstRes.StatusCode);
        Assert.Equal(HttpStatusCode.OK, secondRes.StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, thirdRes.StatusCode);

        var meOne = await ipOne.GetFromJsonAsync<AuthMeResponse>("/api/auth/me");
        var meTwo = await ipTwo.GetFromJsonAsync<AuthMeResponse>("/api/auth/me");
        Assert.NotNull(meOne);
        Assert.NotNull(meTwo);
        Assert.Equal(0, meOne.SandboxRemainingTurns);
        Assert.False(meOne.SandboxAvailable);
        Assert.Equal(2, meTwo.SandboxRemainingTurns);
        Assert.True(meTwo.SandboxAvailable);
    }

    [Fact]
    public async Task LanguageCheckPreFilterRejectsSpamAndTooLongInputWithoutCallingGemini()
    {
        await using var factory = new HablaApiFactory(maxTurnsPerIpDaily: 5);
        using var client = factory.CreateHttpsClient("198.51.100.43");

        using var spamRes = await client.PostAsJsonAsync("/api/language/check", new LanguageCheckRequest("aaaaaaaaaa", "pl"));
        Assert.Equal(HttpStatusCode.OK, spamRes.StatusCode);
        var spamBody = await spamRes.Content.ReadFromJsonAsync<LanguageCheckResponse>();
        Assert.NotNull(spamBody);
        Assert.Equal("rejected", spamBody.Status);
        Assert.Equal(0, factory.Gemini.CallCount);

        var tooLong = new string('a', 181);
        using var tooLongRes = await client.PostAsJsonAsync("/api/language/check", new LanguageCheckRequest(tooLong, "pl"));
        Assert.Equal(HttpStatusCode.BadRequest, tooLongRes.StatusCode);
        Assert.Equal(0, factory.Gemini.CallCount);

        var me = await client.GetFromJsonAsync<AuthMeResponse>("/api/auth/me");
        Assert.NotNull(me);
        Assert.Equal(5, me.SandboxRemainingTurns);
    }

    [Fact]
    public async Task LanguageCheckServesRepeatedPhraseFrom24HCacheWithoutGeminiOrTurnSpend()
    {
        await using var factory = new HablaApiFactory(maxTurnsPerIpDaily: 5);
        factory.Gemini.SetupResponse(() => new LanguageCheckModelOutput(
            Status: "corrected",
            DetectedDirection: "es_to_ui",
            CorrectedSpanish: "Quiero un café.",
            Translation: "Chcę kawę.",
            Note: "Poprawiłam literówkę i dodałam akcent.",
            ExampleEs: null,
            ExampleTranslation: null));

        using var client = factory.CreateHttpsClient("198.51.100.44");

        var firstRes = await client.PostAsJsonAsync("/api/language/check", new LanguageCheckRequest("quero un cafe", "pl"));
        firstRes.EnsureSuccessStatusCode();
        var first = await firstRes.Content.ReadFromJsonAsync<LanguageCheckResponse>();

        var secondRes = await client.PostAsJsonAsync("/api/language/check", new LanguageCheckRequest("  Quero   UN cafe ", "pl"));
        secondRes.EnsureSuccessStatusCode();
        var second = await secondRes.Content.ReadFromJsonAsync<LanguageCheckResponse>();

        Assert.NotNull(first);
        Assert.NotNull(second);
        Assert.False(first.Cached);
        Assert.True(second.Cached);
        Assert.Equal("Quiero un café.", second.CorrectedSpanish);
        Assert.Equal(1, factory.Gemini.CallCount);

        var me = await client.GetFromJsonAsync<AuthMeResponse>("/api/auth/me");
        Assert.NotNull(me);
        Assert.Equal(4, me.SandboxRemainingTurns);
    }

    [Fact]
    public async Task PublicTtsReplayCaches24HAndEnforcesSandboxDailyCharacterCap()
    {
        await using var factory = new HablaApiFactory(maxDailyTtsChars: 25);
        using var client = factory.CreateHttpsClient("198.51.100.45");

        var firstRes = await client.PostAsJsonAsync("/api/tts/replay", new TtsReplayRequest("Buenos días, ¿qué tal?", Slow: false));
        firstRes.EnsureSuccessStatusCode();
        var first = await firstRes.Content.ReadFromJsonAsync<TtsReplayResponse>();

        var cachedRes = await client.PostAsJsonAsync("/api/tts/replay", new TtsReplayRequest("Buenos días, ¿qué tal?", Slow: false));
        cachedRes.EnsureSuccessStatusCode();
        var cached = await cachedRes.Content.ReadFromJsonAsync<TtsReplayResponse>();

        Assert.NotNull(first);
        Assert.NotNull(cached);
        Assert.False(first.Cached);
        Assert.True(cached.Cached);
        Assert.Equal(1, factory.Tts.CallCount);

        // First call spent 22 chars; next uncached call crosses the 25-char Sandbox cap -> 429.
        var secondUncached = await client.PostAsJsonAsync("/api/tts/replay", new TtsReplayRequest("Hola amigo", Slow: false));
        Assert.Equal(HttpStatusCode.OK, secondUncached.StatusCode);

        var blockedRes = await client.PostAsJsonAsync("/api/tts/replay", new TtsReplayRequest("Hasta mañana", Slow: false));
        Assert.Equal(HttpStatusCode.TooManyRequests, blockedRes.StatusCode);
    }
}
