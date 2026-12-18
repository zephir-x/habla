using System.Net;
using System.Text;
using System.Text.Json;
using Habla.Api.Models;
using Habla.Api.Tests.Infrastructure;
using Xunit;

namespace Habla.Api.Tests;

// Verifies baseline HTTP security headers, crawler endpoints, API 404 barrier, bad-JSON mapping, and MIME sanitization.
public sealed class SecurityAndRoutingTests(HablaApiFactory factory) : IClassFixture<HablaApiFactory>
{
    [Fact]
    public async Task HealthEndpointReturnsOkAndAllFiveSecurityHeaders()
    {
        using var client = factory.CreateHttpsClient();

        using var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("strict-origin-when-cross-origin", response.Headers.GetValues("Referrer-Policy").Single());
        Assert.Equal("same-origin", response.Headers.GetValues("Cross-Origin-Opener-Policy").Single());
        Assert.Contains("microphone=(self)", response.Headers.GetValues("Permissions-Policy").Single(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task SitemapEndpointListsAllPublicRoutesIncludingGuide()
    {
        using var client = factory.CreateHttpsClient();

        using var response = await client.GetAsync("/sitemap.xml");
        var xml = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/xml", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains("https://habla.com.pl/", xml, StringComparison.Ordinal);
        Assert.Contains("https://habla.com.pl/studio", xml, StringComparison.Ordinal);
        Assert.Contains("https://habla.com.pl/conversation", xml, StringComparison.Ordinal);
        Assert.Contains("https://habla.com.pl/practice", xml, StringComparison.Ordinal);
        Assert.Contains("https://habla.com.pl/guide", xml, StringComparison.Ordinal);
    }

    [Fact]
    public async Task UnknownApiRouteReturnsStructured404JsonInsteadOfSpaHtml()
    {
        using var client = factory.CreateHttpsClient();

        using var response = await client.GetAsync("/api/does-not-exist");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        using var doc = JsonDocument.Parse(body);
        Assert.Equal("/api/does-not-exist", doc.RootElement.GetProperty("path").GetString());
    }

    [Fact]
    public async Task MalformedJsonPayloadMapsTo400BadRequestInsteadOf500()
    {
        using var client = factory.CreateHttpsClient();
        using var content = new StringContent("{invalid-json", Encoding.UTF8, "application/json");

        using var response = await client.PostAsync("/api/language/check", content);
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.DoesNotContain("Exception", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("StackTrace", body, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void GeminiInputPartFromAudioStripsCodecParametersAndRejectsUnsupportedMimeTypes()
    {
        var part = GeminiInputPart.FromAudio([1, 2, 3, 4], "audio/webm;codecs=opus");
        Assert.Equal("audio/webm", part.MimeType);

        var mp4Part = GeminiInputPart.FromAudio([1, 2, 3, 4], "AUDIO/MP4; codecs=mp4a.40.2");
        Assert.Equal("audio/mp4", mp4Part.MimeType);

        Assert.Throws<ArgumentException>(() => GeminiInputPart.FromAudio([1, 2, 3], "video/x-matroska"));
    }
}
