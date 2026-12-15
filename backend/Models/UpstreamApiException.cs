namespace Habla.Api.Models;

// Controlled exception representing transient overload or quota errors from Gemini or Azure Speech.
public sealed class UpstreamApiException(
    int statusCode,
    string provider,
    string message,
    Exception? innerException = null) : Exception(message, innerException)
{
    public int StatusCode { get; } = statusCode;
    public string Provider { get; } = provider;
}
