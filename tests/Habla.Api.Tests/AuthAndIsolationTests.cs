using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Habla.Api.Data;
using Habla.Api.Data.Entities;
using Habla.Api.Models;
using Habla.Api.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Habla.Api.Tests;

// Verifies strict Owner Vault authentication boundaries, Demo topic localization, and zero Sandbox domain writes.
public sealed class AuthAndIsolationTests
{
    private static readonly JsonSerializerOptions WebJsonOptions = new(JsonSerializerDefaults.Web);
    [Fact]
    public async Task AnonymousClientIsRejectedFromAllOwnerEndpointsWith401()
    {
        await using var factory = new HablaApiFactory();
        using var client = factory.CreateHttpsClient("203.0.113.10");

        using var weakSpotsRes = await client.GetAsync("/api/weakspots");
        using var masterPatchRes = await client.PatchAsJsonAsync("/api/weakspots/1/master", new { mastered = true });
        using var deleteTopicRes = await client.DeleteAsync("/api/topics/1");
        using var importRes = await client.PostAsync("/api/topics/import", new MultipartFormDataContent());

        Assert.Equal(HttpStatusCode.Unauthorized, weakSpotsRes.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, masterPatchRes.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, deleteTopicRes.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, importRes.StatusCode);
    }

    [Fact]
    public async Task OwnerLoginFlowRejectsWrongPasswordUnlocksVaultAndSignsOutCleanly()
    {
        await using var factory = new HablaApiFactory();
        using var client = factory.CreateHttpsClient("203.0.113.11");

        using var badLogin = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("wrong-password"));
        Assert.Equal(HttpStatusCode.Unauthorized, badLogin.StatusCode);

        using var goodLogin = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(HablaApiFactory.TestOwnerPassword));
        Assert.Equal(HttpStatusCode.OK, goodLogin.StatusCode);

        var meOwner = await client.GetFromJsonAsync<AuthMeResponse>("/api/auth/me");
        Assert.NotNull(meOwner);
        Assert.True(meOwner.IsOwner);

        using var ownerWeakSpots = await client.GetAsync("/api/weakspots");
        Assert.Equal(HttpStatusCode.OK, ownerWeakSpots.StatusCode);

        using var logoutRes = await client.PostAsync("/api/auth/logout", content: null);
        Assert.Equal(HttpStatusCode.OK, logoutRes.StatusCode);

        var meAfterLogout = await client.GetFromJsonAsync<AuthMeResponse>("/api/auth/me");
        Assert.NotNull(meAfterLogout);
        Assert.False(meAfterLogout.IsOwner);
    }

    [Fact]
    public async Task DemoTopicsHidePrivateOwnerTopicsAndLocalizeToEnglishWhenRequested()
    {
        await using var factory = new HablaApiFactory();

        // Seed a private Owner-only topic directly into SQLite.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Topics.Add(new Topic
            {
                SourceName = "private-notes.pdf",
                Level = "A2",
                Title = "Prywatny temat właściciela",
                GrammarFocusJson = "[\"Presente\"]",
                VocabularyJson = "[{\"es\":\"hola\",\"pl\":\"cześć\"}]",
                IsDemoSeed = false,
                CreatedAt = DateTime.UtcNow
            });
            await db.SaveChangesAsync();
        }

        using var sandboxClient = factory.CreateHttpsClient("203.0.113.12");
        var plTopics = await sandboxClient.GetFromJsonAsync<List<TopicDto>>("/api/topics?lang=pl");
        var enTopics = await sandboxClient.GetFromJsonAsync<List<TopicDto>>("/api/topics?lang=en");

        Assert.NotNull(plTopics);
        Assert.NotNull(enTopics);
        Assert.Equal(4, plTopics.Count);
        Assert.All(plTopics, t => Assert.True(t.IsDemoSeed));
        Assert.Contains(plTopics, t => t.Title == "W hiszpańskim barze");
        Assert.Contains(enTopics, t => t.Title == "At a Spanish Bar");

        using var ownerClient = await factory.CreateOwnerClientAsync();
        var ownerTopics = await ownerClient.GetFromJsonAsync<List<TopicDto>>("/api/topics?lang=en");

        Assert.NotNull(ownerTopics);
        Assert.Equal(5, ownerTopics.Count);
        Assert.Contains(ownerTopics, t => t.Title == "Prywatny temat właściciela");
        // Owner Vault stays Polish-locked even if ?lang=en is passed.
        Assert.Contains(ownerTopics, t => t.Title == "W hiszpańskim barze");
    }

    [Fact]
    public async Task SandboxRoleplayAndDrillNeverWriteToDomainTables()
    {
        await using var factory = new HablaApiFactory();
        factory.Gemini.SetupResponse(() => new RoleplayScenarioDto(
            ScenarioTitlePl: "W barze",
            SettingPl: "Zamawiasz kawę w Madrycie.",
            AiRole: "Kelner",
            GoalsPl: ["Zamów kawę", "Poproś o rachunek", "Podziękuj"],
            OpeningLineEs: "¡Hola! ¿Qué deseas tomar?",
            OpeningLinePl: "Cześć! Czego się napijesz?"));
        factory.Gemini.SetupResponse(() => new RoleplayTurnModelOutput(
            UserTranscript: "Quiero un cafe.",
            AssistantReplyEs: "¡Perfecto! Aquí tienes.",
            AssistantReplyPl: "Świetnie! Proszę bardzo.",
            NewlyCompletedGoalIndexes: [0],
            ConversationShouldWrapUp: false,
            SilentAuditNote: new SilentAuditNoteDto(true, "accent", "cafe", "café", "Akcent na końcu.")));
        factory.Gemini.SetupResponse(() => new DrillBatchModelOutput(
        [
            new DrillItemDto(1, "Chcę kawę.", "Querer + rzeczownik", "Quiero un café.")
        ]));
        factory.Gemini.SetupResponse(() => new DrillEvaluationModelOutput(
            UserTranscript: "Quero un cafe",
            Verdict: "incorrect",
            OptimalSpanish: "Quiero un café.",
            FeedbackPl: "Uważaj na oboczność e>ie.",
            GrammarCard: new GrammarCardDto("Querer", "Odmiana nieregularna.", "yo quiero"),
            WeakSpot: new WeakSpotNoteDto("conjugation", "quero", "quiero", "e>ie w Presente.")));

        using var sandboxClient = factory.CreateHttpsClient("203.0.113.13");

        var startRes = await sandboxClient.PostAsJsonAsync("/api/roleplay/start", new RoleplayStartRequest());
        startRes.EnsureSuccessStatusCode();
        var started = await startRes.Content.ReadFromJsonAsync<RoleplayStartResponse>();
        Assert.NotNull(started);
        Assert.Null(started.SessionId);

        var sandboxState = new SandboxRoleplayStateDto(
            TopicId: started.TopicId,
            Scenario: started.Scenario,
            CompletedGoalIndexes: [],
            History: [new RoleplayHistoryMessageDto("Assistant", started.Scenario.OpeningLineEs)]);

        using (var turnForm = CreateAudioForm("audio/webm"))
        {
            turnForm.Add(new StringContent(JsonSerializer.Serialize(sandboxState, WebJsonOptions), Encoding.UTF8), "sandboxState");
            var turnRes = await sandboxClient.PostAsync("/api/roleplay/turn", turnForm);
            turnRes.EnsureSuccessStatusCode();
        }

        var drillStartRes = await sandboxClient.PostAsJsonAsync("/api/drill/start", new DrillStartRequest());
        drillStartRes.EnsureSuccessStatusCode();
        var drillStarted = await drillStartRes.Content.ReadFromJsonAsync<DrillStartResponse>();
        Assert.NotNull(drillStarted);
        Assert.Null(drillStarted.SessionId);

        using (var evalForm = CreateAudioForm("audio/webm"))
        {
            evalForm.Add(new StringContent("Chcę kawę."), "polishPrompt");
            evalForm.Add(new StringContent("Quiero un café."), "referenceSpanish");
            var evalRes = await sandboxClient.PostAsync("/api/drill/evaluate", evalForm);
            evalRes.EnsureSuccessStatusCode();
        }

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal(0, await db.Sessions.CountAsync());
        Assert.Equal(0, await db.Messages.CountAsync());
        Assert.Equal(0, await db.WeakSpots.CountAsync());
    }

    private static MultipartFormDataContent CreateAudioForm(string mimeType)
    {
        var form = new MultipartFormDataContent();
        var audio = new ByteArrayContent([0x1A, 0x45, 0xDF, 0xA3, 0x01, 0x02, 0x03, 0x04]);
        audio.Headers.ContentType = new MediaTypeHeaderValue(mimeType);
        form.Add(audio, "audio", "clip.webm");
        form.Add(new StringContent(mimeType), "mimeType");
        return form;
    }
}
