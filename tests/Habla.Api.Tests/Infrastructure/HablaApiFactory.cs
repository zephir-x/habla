using System.Text.Json;
using Habla.Api.Models;
using Habla.Api.Services.Interfaces;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Habla.Api.Tests.Infrastructure;

// Isolated WebApplicationFactory with a per-test-class SQLite database and deterministic Gemini/TTS test doubles.
public sealed class HablaApiFactory : WebApplicationFactory<Program>
{
    public const string TestOwnerPassword = "habla-test-owner-password-2026";
    private readonly string _tempRoot = Path.Combine(Path.GetTempPath(), $"habla-tests-{Guid.NewGuid():N}");
    private readonly string _ownerPasswordHash;

    public HablaApiFactory()
        : this(maxTurnsPerIpDaily: 10)
    {
    }

    internal HablaApiFactory(int maxTurnsPerIpDaily = 10, int maxDailyTtsChars = 15000, int burstLimitPerMinute = 100)
    {
        MaxTurnsPerIpDaily = maxTurnsPerIpDaily;
        MaxDailyTtsChars = maxDailyTtsChars;
        BurstLimitPerMinute = burstLimitPerMinute;
        var hasher = new PasswordHasher<object>();
        _ownerPasswordHash = hasher.HashPassword(new object(), TestOwnerPassword);
    }

    private int MaxTurnsPerIpDaily { get; }
    private int MaxDailyTtsChars { get; }
    private int BurstLimitPerMinute { get; }

    public FakeGeminiService Gemini { get; } = new();
    public FakeTtsService Tts { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        Directory.CreateDirectory(_tempRoot);
        var dbPath = Path.Combine(_tempRoot, "habla-test.db");
        var keysPath = Path.Combine(_tempRoot, "keys");

        builder.UseEnvironment("Production");
        // UseSetting populates WebApplicationBuilder.Configuration before Program.cs reads ConnectionStrings and KeysPath.
        builder.UseSetting("ConnectionStrings:Default", $"Data Source={dbPath}");
        builder.UseSetting("DataProtection:KeysPath", keysPath);
        builder.UseSetting("Auth:OwnerPasswordHash", _ownerPasswordHash);
        builder.UseSetting("Sandbox:MaxTurnsPerIpDaily", MaxTurnsPerIpDaily.ToString(System.Globalization.CultureInfo.InvariantCulture));
        builder.UseSetting("Sandbox:MaxDailyTtsChars", MaxDailyTtsChars.ToString(System.Globalization.CultureInfo.InvariantCulture));
        builder.UseSetting("Sandbox:BurstPermitLimitPerMinute", BurstLimitPerMinute.ToString(System.Globalization.CultureInfo.InvariantCulture));
        builder.UseSetting("Gemini:ApiKey", "test-fake-key");
        builder.UseSetting("AzureSpeech:Key", "test-fake-key");
        builder.UseSetting("AzureSpeech:Region", "germanywestcentral");

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IGeminiService>();
            services.RemoveAll<ITtsService>();
            services.AddSingleton<IGeminiService>(Gemini);
            services.AddSingleton<ITtsService>(sp =>
            {
                Tts.AttachScopeFactory(sp.GetRequiredService<IServiceScopeFactory>());
                return Tts;
            });
        });
    }

    public HttpClient CreateHttpsClient(string? clientIp = null)
    {
        var client = CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
            HandleCookies = true
        });

        if (!string.IsNullOrWhiteSpace(clientIp))
        {
            client.DefaultRequestHeaders.Add("CF-Connecting-IP", clientIp);
        }

        return client;
    }

    public async Task<HttpClient> CreateOwnerClientAsync()
    {
        var client = CreateHttpsClient("198.51.100.1");
        var loginResponse = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(TestOwnerPassword));
        loginResponse.EnsureSuccessStatusCode();
        return client;
    }

    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        SqliteConnection.ClearAllPools();
        if (Directory.Exists(_tempRoot))
        {
            try
            {
                Directory.Delete(_tempRoot, recursive: true);
            }
            catch (IOException)
            {
                // Ignore transient Windows file lock on temporary directory cleanup.
            }
        }
    }
}

// Deterministic Gemini test double tracking call counts and returning typed responses without network I/O.
public sealed class FakeGeminiService : IGeminiService
{
    private readonly Dictionary<Type, Func<object>> _factories = new();

    public int CallCount { get; private set; }

    public void Reset()
    {
        CallCount = 0;
        _factories.Clear();
    }

    public void SetupResponse<TResponse>(Func<TResponse> factory) where TResponse : notnull
    {
        _factories[typeof(TResponse)] = () => factory();
    }

    public Task<TResponse> GenerateStructuredAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        Action<string>? onStatusUpdate = null,
        CancellationToken ct = default)
    {
        CallCount++;
        return Task.FromResult(ResolveResponse<TResponse>());
    }

    public Task<TResponse> GenerateStructuredStreamingAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        Action<string>? onPartialJsonUpdated = null,
        CancellationToken ct = default)
    {
        CallCount++;
        var result = ResolveResponse<TResponse>();
        onPartialJsonUpdated?.Invoke(JsonSerializer.Serialize(result));
        return Task.FromResult(result);
    }

    private TResponse ResolveResponse<TResponse>()
    {
        if (_factories.TryGetValue(typeof(TResponse), out var factory))
        {
            return (TResponse)factory();
        }

        throw new InvalidOperationException($"No FakeGeminiService response configured for {typeof(TResponse).Name}.");
    }
}

// Deterministic Azure TTS test double that records character usage in IQuotaService and returns valid synthetic MP3 bytes.
public sealed class FakeTtsService : ITtsService
{
    private static readonly byte[] MinimalMp3Frame = [0xFF, 0xFB, 0x90, 0x64, 0x00, 0x0F, 0xF0, 0x00];
    private IServiceScopeFactory? _scopeFactory;

    public int CallCount { get; private set; }

    public void AttachScopeFactory(IServiceScopeFactory scopeFactory)
    {
        _scopeFactory = scopeFactory;
    }

    public void Reset()
    {
        CallCount = 0;
    }

    public async Task<byte[]> SynthesizeMp3Async(
        string spanishText,
        bool slow = false,
        bool isOwner = false,
        CancellationToken ct = default)
    {
        CallCount++;
        if (_scopeFactory is null)
        {
            return MinimalMp3Frame;
        }

        await using var scope = _scopeFactory.CreateAsyncScope();
        var quotaService = scope.ServiceProvider.GetRequiredService<IQuotaService>();
        await quotaService.RecordTtsUsageAsync(spanishText.Trim().Length, isOwner, ct);

        return MinimalMp3Frame;
    }
}
