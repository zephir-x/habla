using System.Net.Http.Headers;
using Habla.Api.Data;
using Habla.Api.Data.Entities;
using Habla.Api.Models;
using Habla.Api.Services;
using Habla.Api.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Xunit;

namespace Habla.Api.Tests;

// Verifies WeakSpot 2-in-a-row mastery streak, silence/no_speech short-circuits, and 14-day SQLite retention pruning.
public sealed class DomainAndRetentionTests
{
    [Fact]
    public async Task OwnerDrillTwoPerfectHitsInARowMastersWeakSpotAndMistakeResetsStreak()
    {
        await using var factory = new HablaApiFactory();
        int weakSpotId;

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var ws = new WeakSpot
            {
                Category = "conjugation",
                UserMistake = "yo quero",
                CorrectForm = "yo quiero",
                ShortRulePl = "Oboczność e>ie w Presente.",
                ErrorCount = 1,
                CorrectStreak = 0,
                Mastered = false,
                LastSeenAt = DateTime.UtcNow
            };
            db.WeakSpots.Add(ws);
            await db.SaveChangesAsync();
            weakSpotId = ws.Id;
        }

        using var ownerClient = await factory.CreateOwnerClientAsync();

        // First perfect evaluation -> streak 1/2, still not mastered.
        factory.Gemini.SetupResponse(() => new DrillEvaluationModelOutput(
            UserTranscript: "Yo quiero un café.",
            Verdict: "perfect",
            OptimalSpanish: "Yo quiero un café.",
            FeedbackPl: "Świetnie!",
            GrammarCard: new GrammarCardDto("Querer", "Poprawna odmiana.", "yo quiero"),
            WeakSpot: null));

        await EvaluateOwnerDrillAsync(ownerClient, weakSpotId);
        var afterFirst = await LoadWeakSpotAsync(factory, weakSpotId);
        Assert.Equal(1, afterFirst.CorrectStreak);
        Assert.False(afterFirst.Mastered);

        // Mistake resets streak back to 0 and increments ErrorCount.
        factory.Gemini.SetupResponse(() => new DrillEvaluationModelOutput(
            UserTranscript: "Yo quero un café.",
            Verdict: "incorrect",
            OptimalSpanish: "Yo quiero un café.",
            FeedbackPl: "Pamiętaj o e>ie.",
            GrammarCard: new GrammarCardDto("Querer", "Oboczność e>ie.", "yo quiero"),
            WeakSpot: new WeakSpotNoteDto("conjugation", "yo quero", "yo quiero", "Oboczność e>ie w Presente.")));

        await EvaluateOwnerDrillAsync(ownerClient, weakSpotId);
        var afterMistake = await LoadWeakSpotAsync(factory, weakSpotId);
        Assert.Equal(0, afterMistake.CorrectStreak);
        Assert.Equal(2, afterMistake.ErrorCount);
        Assert.False(afterMistake.Mastered);

        // Two consecutive perfect hits -> Mastered = true.
        factory.Gemini.SetupResponse(() => new DrillEvaluationModelOutput(
            UserTranscript: "Yo quiero un café.",
            Verdict: "perfect",
            OptimalSpanish: "Yo quiero un café.",
            FeedbackPl: "Idealnie!",
            GrammarCard: new GrammarCardDto("Querer", "Poprawna odmiana.", "yo quiero"),
            WeakSpot: null));

        await EvaluateOwnerDrillAsync(ownerClient, weakSpotId);
        await EvaluateOwnerDrillAsync(ownerClient, weakSpotId);

        var afterStreak = await LoadWeakSpotAsync(factory, weakSpotId);
        Assert.Equal(2, afterStreak.CorrectStreak);
        Assert.True(afterStreak.Mastered);
    }

    [Fact]
    public async Task EmptyTranscriptInDrillShortCircuitsToNoSpeechWithoutTtsOrWeakSpot()
    {
        await using var factory = new HablaApiFactory();
        factory.Gemini.SetupResponse(() => new DrillEvaluationModelOutput(
            UserTranscript: "(silence)",
            Verdict: "incorrect",
            OptimalSpanish: "Quiero un café.",
            FeedbackPl: "Brak mowy.",
            GrammarCard: new GrammarCardDto("Querer", "Test", "yo quiero"),
            WeakSpot: new WeakSpotNoteDto("vocabulary", "(silence)", "Quiero un café.", "Powtórz.")));

        using var ownerClient = await factory.CreateOwnerClientAsync();
        factory.Tts.Reset();

        var response = await EvaluateOwnerDrillAsync(ownerClient, targetWeakSpotId: null);

        Assert.Equal("no_speech", response.Verdict);
        Assert.Equal(string.Empty, response.AudioBase64);
        Assert.Equal(0, factory.Tts.CallCount);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal(0, await db.WeakSpots.CountAsync());
    }

    [Fact]
    public async Task DatabaseRetentionPrunesRowsOlderThan14DaysWhilePreservingFreshRowsAndTopics()
    {
        await using var factory = new HablaApiFactory();
        var oldUtc = DateTime.UtcNow.AddDays(-20);
        var freshUtc = DateTime.UtcNow;
        var oldDate = oldUtc.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        var freshDate = freshUtc.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var demoTopicId = await db.Topics.Select(t => t.Id).FirstAsync();

            db.SandboxIpDailyUsages.AddRange(
                new SandboxIpDailyUsage { DateUtc = oldDate, ClientIp = "198.51.100.1", TurnsUsed = 5 },
                new SandboxIpDailyUsage { DateUtc = freshDate, ClientIp = "198.51.100.2", TurnsUsed = 1 });

            db.DailyUsageCounters.AddRange(
                new DailyUsageCounter { DateUtc = oldDate, SandboxTtsChars = 100, OwnerTtsChars = 50, GeminiCallsCount = 4 },
                new DailyUsageCounter { DateUtc = freshDate, SandboxTtsChars = 10, OwnerTtsChars = 0, GeminiCallsCount = 1 });

            db.WeakSpots.AddRange(
                new WeakSpot { Category = "article", UserMistake = "la problema", CorrectForm = "el problema", ShortRulePl = "Rodzaj męski.", LastSeenAt = oldUtc },
                new WeakSpot { Category = "article", UserMistake = "el mano", CorrectForm = "la mano", ShortRulePl = "Rodzaj żeński.", LastSeenAt = freshUtc });

            var oldSession = new Session
            {
                Id = Guid.NewGuid(),
                Mode = "Roleplay",
                TopicId = demoTopicId,
                ScenarioJson = "{}",
                Status = "Finished",
                CreatedAt = oldUtc
            };
            oldSession.Messages.Add(new Message
            {
                SessionId = oldSession.Id,
                Role = "User",
                Transcript = "Hola",
                CreatedAt = oldUtc
            });

            var freshSession = new Session
            {
                Id = Guid.NewGuid(),
                Mode = "VoiceDrill",
                TopicId = demoTopicId,
                ScenarioJson = "{}",
                Status = "Active",
                CreatedAt = freshUtc
            };

            db.Sessions.AddRange(oldSession, freshSession);
            await db.SaveChangesAsync();
        }

        var retentionService = factory.Services
            .GetServices<IHostedService>()
            .OfType<DatabaseRetentionService>()
            .Single();

        var result = await retentionService.RunCleanupOnceAsync();

        Assert.Equal(1, result.DeletedIpRows);
        Assert.Equal(1, result.DeletedUsageRows);
        Assert.Equal(1, result.DeletedWeakSpots);
        Assert.Equal(1, result.DeletedSessions);

        using (var verifyScope = factory.Services.CreateScope())
        {
            var db = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.Equal(1, await db.SandboxIpDailyUsages.CountAsync());
            Assert.Equal(1, await db.DailyUsageCounters.CountAsync());
            Assert.Equal(1, await db.WeakSpots.CountAsync());
            Assert.Equal(1, await db.Sessions.CountAsync());
            Assert.Equal(0, await db.Messages.CountAsync());
            Assert.Equal(4, await db.Topics.CountAsync());
            Assert.Equal(1, await db.LearnerProfiles.CountAsync());
        }
    }

    private static async Task<DrillEvaluateResponse> EvaluateOwnerDrillAsync(HttpClient ownerClient, int? targetWeakSpotId)
    {
        using var form = new MultipartFormDataContent();
        var audio = new ByteArrayContent([0x1A, 0x45, 0xDF, 0xA3, 0x01, 0x02, 0x03, 0x04]);
        audio.Headers.ContentType = new MediaTypeHeaderValue("audio/webm");
        form.Add(audio, "audio", "drill.webm");
        form.Add(new StringContent("audio/webm"), "mimeType");
        form.Add(new StringContent("Chcę kawę."), "polishPrompt");
        form.Add(new StringContent("Quiero un café."), "referenceSpanish");
        if (targetWeakSpotId.HasValue)
        {
            form.Add(new StringContent(targetWeakSpotId.Value.ToString(System.Globalization.CultureInfo.InvariantCulture)), "targetWeakSpotId");
        }

        using var response = await ownerClient.PostAsync("/api/drill/evaluate", form);
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<DrillEvaluateResponse>();
        Assert.NotNull(payload);
        return payload;
    }

    private static async Task<WeakSpot> LoadWeakSpotAsync(HablaApiFactory factory, int id)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.WeakSpots.AsNoTracking().SingleAsync(w => w.Id == id);
    }
}
