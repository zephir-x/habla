using System.Text.Json;

namespace Habla.Api.Models;

// Strict Gemini responseSchema definitions for Structured Outputs.
public static class GeminiSchemas
{
    public static JsonElement PdfIngestionSchema { get; } = ParseSchema(
        """
        {
          "type": "OBJECT",
          "properties": {
            "detectedLevel": { "type": "STRING", "enum": ["A1", "A2", "B1"] },
            "grammarStructures": {
              "type": "ARRAY",
              "items": { "type": "STRING" }
            },
            "topics": {
              "type": "ARRAY",
              "items": {
                "type": "OBJECT",
                "properties": {
                  "title": { "type": "STRING" },
                  "grammarFocus": { "type": "ARRAY", "items": { "type": "STRING" } },
                  "vocabulary": {
                    "type": "ARRAY",
                    "items": {
                      "type": "OBJECT",
                      "properties": {
                        "es": { "type": "STRING" },
                        "pl": { "type": "STRING" }
                      },
                      "required": ["es", "pl"]
                    }
                  }
                },
                "required": ["title", "grammarFocus", "vocabulary"]
              }
            }
          },
          "required": ["detectedLevel", "grammarStructures", "topics"]
        }
        """);

    private static JsonElement ParseSchema(string json)
    {
        using var document = JsonDocument.Parse(json);
        return document.RootElement.Clone();
    }
}
