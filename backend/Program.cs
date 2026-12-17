using System.IO.Compression;
using System.Net;
using System.Threading.RateLimiting;
using Habla.Api.Configuration;
using Habla.Api.Data;
using Habla.Api.Endpoints;
using Habla.Api.Models;
using Habla.Api.Services;
using Habla.Api.Services.Interfaces;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

// Handle standalone CLI utilities (--hash-password, --healthcheck) before initializing host or SQLite.
if (args.Length > 0)
{
    switch (args[0])
    {
        case "--hash-password":
        {
            if (args.Length < 2 || string.IsNullOrWhiteSpace(args[1]))
            {
                Console.Error.WriteLine("Usage: dotnet run -- --hash-password \"<plainPassword>\"");
                return 1;
            }

            var cliHasher = new PasswordHasher<object>();
            Console.WriteLine(cliHasher.HashPassword(new object(), args[1]));
            return 0;
        }
        case "--healthcheck":
        {
            try
            {
                var rawPorts = Environment.GetEnvironmentVariable("ASPNETCORE_HTTP_PORTS");
                var port = string.IsNullOrWhiteSpace(rawPorts)
                    ? "8080"
                    : rawPorts.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)[0];
                using var client = new HttpClient();
                client.Timeout = TimeSpan.FromSeconds(5);
                using var response = await client.GetAsync($"http://127.0.0.1:{port}/health");
                return response.IsSuccessStatusCode ? 0 : 1;
            }
            catch
            {
                return 1;
            }
        }
    }
}

var builder = WebApplication.CreateBuilder(args);

// Load root .env in local Development outside Docker without overriding container paths or process env vars.
builder.AddDevelopmentDotEnv();

// Bind strongly-typed configuration options matching Section 12 environment variables.
builder.Services.Configure<GeminiOptions>(builder.Configuration.GetSection(GeminiOptions.SectionName));
builder.Services.Configure<AzureSpeechOptions>(builder.Configuration.GetSection(AzureSpeechOptions.SectionName));
builder.Services.Configure<AuthOptions>(builder.Configuration.GetSection(AuthOptions.SectionName));
builder.Services.Configure<SandboxOptions>(builder.Configuration.GetSection(SandboxOptions.SectionName));
builder.Services.Configure<DataProtectionStorageOptions>(
    builder.Configuration.GetSection(DataProtectionStorageOptions.SectionName));

// Allow multipart PDF uploads up to 20 MB (enforcing 15 MB PDF payload cap in endpoint validation).
builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 20 * 1024 * 1024;
});

// Configure persistent SQLite database path with 5s busy timeout and foreign-key enforcement.
var rawConnectionString = StripSurroundingQuotes(
    builder.Configuration.GetConnectionString("Default") ?? "Data Source=../data/habla.db");
var sqliteBuilder = new SqliteConnectionStringBuilder(rawConnectionString)
{
    DefaultTimeout = 5,
    ForeignKeys = true
};
EnsureSqliteDirectoryExists(sqliteBuilder.ConnectionString);
builder.Services.AddDbContext<AppDbContext>(options => options.UseSqlite(sqliteBuilder.ConnectionString));

// Persist ASP.NET Core DataProtection keys alongside SQLite so Owner cookies survive container rebuilds.
var dataProtectionOptions = builder.Configuration
    .GetSection(DataProtectionStorageOptions.SectionName)
    .Get<DataProtectionStorageOptions>() ?? new DataProtectionStorageOptions();
var configuredKeysPath = string.IsNullOrWhiteSpace(dataProtectionOptions.KeysPath)
    ? builder.Environment.IsDevelopment() ? "../data/keys" : "/app/data/keys"
    : dataProtectionOptions.KeysPath;
var keysPath = StripSurroundingQuotes(configuredKeysPath);
Directory.CreateDirectory(keysPath);
builder.Services.AddDataProtection()
    .SetApplicationName("Habla")
    .PersistKeysToFileSystem(new DirectoryInfo(keysPath));

// Configure trusted reverse proxy headers for Nginx and Cloudflare.
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

// Configure Owner Vault cookie authentication and authorization policy.
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = "habla_owner";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = SameSiteMode.Strict;
        options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
            ? CookieSecurePolicy.SameAsRequest
            : CookieSecurePolicy.Always;
        options.ExpireTimeSpan = TimeSpan.FromDays(30);
        options.SlidingExpiration = true;
        options.Events.OnRedirectToLogin = context =>
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = context =>
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.CompletedTask;
        };
    });

builder.Services.AddAuthorizationBuilder()
    .AddPolicy(AuthEndpoints.OwnerPolicyName, policy =>
        policy.RequireAuthenticatedUser()
            .RequireClaim(ClientIpResolver.OwnerClaimType, ClientIpResolver.OwnerClaimValue));

// Configure burst-only per-IP rate limiting (daily per-IP turn caps live in IQuotaService).
var sandboxConfig = builder.Configuration.GetSection(SandboxOptions.SectionName).Get<SandboxOptions>()
    ?? new SandboxOptions();
var burstLimitPerMinute = Math.Max(1, sandboxConfig.BurstPermitLimitPerMinute);

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, ct) =>
    {
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(
            new { error = "Too many requests. Please wait a moment before trying again." },
            ct);
    };

    options.AddPolicy(AuthEndpoints.SandboxBurstPolicyName, httpContext =>
    {
        if (httpContext.User.IsOwner())
        {
            return RateLimitPartition.GetNoLimiter("owner");
        }

        var clientIp = ClientIpResolver.GetClientIp(httpContext);
        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: clientIp,
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = burstLimitPerMinute,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            });
    });
});

// Enable Brotli and Gzip response compression for API JSON payloads, SPA assets, and crawler files.
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
    options.MimeTypes = ResponseCompressionDefaults.MimeTypes.Concat(
    [
        "application/json",
        "application/manifest+json",
        "application/xml",
        "image/svg+xml",
        "text/xml"
    ]);
});
builder.Services.Configure<BrotliCompressionProviderOptions>(options =>
{
    options.Level = CompressionLevel.Fastest;
});
builder.Services.Configure<GzipCompressionProviderOptions>(options =>
{
    options.Level = CompressionLevel.Fastest;
});

// Register application services, in-memory cache, and resilient HTTP clients.
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<IPasswordHasher<object>, PasswordHasher<object>>();
builder.Services.AddScoped<IQuotaService, QuotaService>();
builder.Services.AddScoped<ISessionService, SessionService>();
builder.Services.AddHttpClient<IGeminiService, GeminiService>(client =>
{
    client.Timeout = TimeSpan.FromMinutes(3);
    client.DefaultRequestVersion = HttpVersion.Version20;
    client.DefaultVersionPolicy = HttpVersionPolicy.RequestVersionOrLower;
}).ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
{
    PooledConnectionLifetime = TimeSpan.FromMinutes(10),
    EnableMultipleHttp2Connections = true,
    AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate
});
builder.Services.AddHttpClient<ITtsService, AzureTtsService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(30);
    client.DefaultRequestVersion = HttpVersion.Version20;
    client.DefaultVersionPolicy = HttpVersionPolicy.RequestVersionOrLower;
}).ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
{
    PooledConnectionLifetime = TimeSpan.FromMinutes(10),
    EnableMultipleHttp2Connections = true
});
builder.Services.AddSingleton<IPdfIngestionService, PdfIngestionService>();
builder.Services.AddHostedService<DatabaseRetentionService>();

var app = builder.Build();

// Apply EF Core migrations, enable SQLite WAL + NORMAL sync mode, and seed demo topics on startup.
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    await db.Database.ExecuteSqlRawAsync(/* language=SQLite */ "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;");
    await DemoSeeder.SeedAsync(db);
}

app.UseForwardedHeaders();

// Apply baseline security headers across all HTML, static asset, and API responses.
app.Use(async (context, next) =>
{
    var headers = context.Response.Headers;
    headers.XContentTypeOptions = "nosniff";
    headers.XFrameOptions = "DENY";
    headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    headers["Cross-Origin-Opener-Policy"] = "same-origin";
    headers["Permissions-Policy"] = "microphone=(self), camera=(), geolocation=(), payment=(), usb=()";
    await next();
});

app.UseResponseCompression();

// Map upstream AI/TTS overload, rate-limit, and domain errors to clean JSON without leaking stack traces.
app.UseExceptionHandler(exceptionApp =>
{
    exceptionApp.Run(async context =>
    {
        var exception = context.Features.Get<IExceptionHandlerFeature>()?.Error;
        var exceptionLogger = context.RequestServices.GetRequiredService<ILoggerFactory>()
            .CreateLogger("GlobalExceptionHandler");

        var (statusCode, errorMessage) = exception switch
        {
            ServiceOperationException opEx => (opEx.StatusCode, opEx.Message),
            UpstreamApiException upstreamEx => (upstreamEx.StatusCode, upstreamEx.Message),
            BadHttpRequestException badReq => (badReq.StatusCode, "Invalid request payload."),
            TimeoutException => (
                StatusCodes.Status503ServiceUnavailable,
                "Upstream AI service timed out. Please try again in a moment."),
            HttpRequestException { StatusCode: HttpStatusCode.TooManyRequests } => (
                StatusCodes.Status429TooManyRequests,
                "Upstream service rate limit exceeded. Please wait a moment and try again."),
            HttpRequestException => (
                StatusCodes.Status503ServiceUnavailable,
                "Upstream service is temporarily unavailable. Please try again in a moment."),
            _ => (
                StatusCodes.Status500InternalServerError,
                "An unexpected server error occurred.")
        };

        if (exception is UpstreamApiException upstream)
        {
            GlobalExceptionLogs.LogUpstreamError(exceptionLogger, upstream, upstream.Provider, statusCode);
        }
        else if (statusCode >= StatusCodes.Status500InternalServerError && exception is not null)
        {
            GlobalExceptionLogs.LogUnhandledError(exceptionLogger, exception, statusCode);
        }

        context.Response.StatusCode = statusCode;
        context.Response.ContentType = "application/json";
        await context.Response.WriteAsJsonAsync(new { error = errorMessage });
    });
});

var contentTypeProvider = new FileExtensionContentTypeProvider
{
    Mappings =
    {
        [".webmanifest"] = "application/manifest+json"
    }
};

app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = contentTypeProvider,
    OnPrepareResponse = ctx =>
    {
        var path = ctx.Context.Request.Path.Value ?? string.Empty;
        var headers = ctx.Context.Response.Headers;

        if (path.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase))
        {
            headers.CacheControl = "public, max-age=31536000, immutable";
        }
        else if (path.Equals("/index.html", StringComparison.OrdinalIgnoreCase) || path == "/")
        {
            headers.CacheControl = "no-cache, no-store, must-revalidate";
        }
        else if (path.Equals("/robots.txt", StringComparison.OrdinalIgnoreCase))
        {
            headers.CacheControl = "public, max-age=86400";
        }
        else
        {
            headers.CacheControl = "public, max-age=604800";
        }
    }
});

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapGet("/sitemap.xml", (HttpContext context) =>
{
    context.Response.Headers.CacheControl = "public, max-age=86400";
    const string sitemapXml =
        """
        <?xml version="1.0" encoding="UTF-8"?>
        <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
          <url>
            <loc>https://habla.com.pl/conversation</loc>
            <changefreq>weekly</changefreq>
            <priority>1.0</priority>
          </url>
          <url>
            <loc>https://habla.com.pl/practice</loc>
            <changefreq>weekly</changefreq>
            <priority>0.9</priority>
          </url>
          <url>
            <loc>https://habla.com.pl/guide</loc>
            <changefreq>weekly</changefreq>
            <priority>0.85</priority>
          </url>
        </urlset>
        """;
    return Results.Content(sitemapXml, "application/xml; charset=utf-8");
});

app.MapGet("/health", async (AppDbContext db, CancellationToken ct) =>
{
    var canConnect = await db.Database.CanConnectAsync(ct);
    return canConnect
        ? Results.Ok(new { status = "healthy", database = "connected" })
        : Results.Json(
            new { status = "unhealthy", database = "disconnected" },
            statusCode: StatusCodes.Status503ServiceUnavailable);
});

app.MapAuthEndpoints();
app.MapTopicEndpoints();
app.MapRoleplayEndpoints();
app.MapDrillEndpoints();
app.MapWeakSpotEndpoints();
app.MapTtsEndpoints();
app.MapLanguageEndpoints();

// Return 404 JSON for unknown /api paths before falling back to the React SPA index.html.
app.Map("/api/{**path}", (string? path) =>
{
    var unknownPath = string.IsNullOrWhiteSpace(path) ? "/api" : $"/api/{path}";
    return Results.NotFound(new { error = "API endpoint not found.", path = unknownPath });
});
app.MapFallbackToFile("index.html").AddEndpointFilter(async (context, next) =>
{
    context.HttpContext.Response.Headers.CacheControl = "no-cache, no-store, must-revalidate";
    return await next(context);
});

await app.RunAsync();
return 0;

static string StripSurroundingQuotes(string value)
{
    var trimmed = value.Trim();
    return trimmed is ['"', .., '"'] or ['\'', .., '\'']
        ? trimmed[1..^1]
        : trimmed;
}

static void EnsureSqliteDirectoryExists(string connectionString)
{
    var csb = new SqliteConnectionStringBuilder(connectionString);
    if (string.IsNullOrWhiteSpace(csb.DataSource) || csb.DataSource == ":memory:")
    {
        return;
    }

    var fullPath = Path.GetFullPath(csb.DataSource);
    var directory = Path.GetDirectoryName(fullPath);
    if (!string.IsNullOrEmpty(directory))
    {
        Directory.CreateDirectory(directory);
    }
}

internal static partial class GlobalExceptionLogs
{
    [LoggerMessage(Level = LogLevel.Warning, Message = "Handled upstream {Provider} error mapped to HTTP {StatusCode}")]
    public static partial void LogUpstreamError(ILogger logger, Exception ex, string provider, int statusCode);

    [LoggerMessage(Level = LogLevel.Error, Message = "Unhandled server exception mapped to HTTP {StatusCode}")]
    public static partial void LogUnhandledError(ILogger logger, Exception ex, int statusCode);
}
