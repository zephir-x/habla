namespace Habla.Api.Services.Interfaces;

// Synthesizes European Spanish speech to MP3 via Azure AI Speech REST API and SSML.
public interface ITtsService
{
    Task<byte[]> SynthesizeMp3Async(
        string spanishText,
        string? voice = null,
        bool slow = false,
        bool isOwner = false,
        CancellationToken ct = default);
}
