using System.Text.Json;

namespace Habla.Api.Models;

// Strict Gemini responseSchema definitions for Structured Outputs across all AI pipelines.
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

    public static JsonElement RoleplayScenarioSchema { get; } = ParseSchema(
        """
        {
          "type": "OBJECT",
          "properties": {
            "scenarioTitlePl": { "type": "STRING" },
            "settingPl": { "type": "STRING" },
            "aiRole": { "type": "STRING" },
            "goalsPl": {
              "type": "ARRAY",
              "items": { "type": "STRING" }
            },
            "openingLineEs": { "type": "STRING" },
            "openingLinePl": { "type": "STRING" }
          },
          "propertyOrdering": ["openingLineEs", "openingLinePl", "scenarioTitlePl", "settingPl", "aiRole", "goalsPl"],
          "required": ["scenarioTitlePl", "settingPl", "aiRole", "goalsPl", "openingLineEs", "openingLinePl"]
        }
        """);

    public static JsonElement RoleplayTurnSchema { get; } = ParseSchema(
        """
        {
          "type": "OBJECT",
          "properties": {
            "userTranscript": { "type": "STRING" },
            "assistantReplyEs": { "type": "STRING" },
            "assistantReplyPl": { "type": "STRING" },
            "newlyCompletedGoalIndexes": {
              "type": "ARRAY",
              "description": "ONLY indexes of [TODO] goals that the LEARNER explicitly accomplished in userTranscript in this turn. NEVER include goals only mentioned, offered, or anticipated by assistantReplyEs.",
              "items": { "type": "INTEGER" }
            },
            "conversationShouldWrapUp": { "type": "BOOLEAN" },
            "silentAuditNote": {
              "type": "OBJECT",
              "nullable": true,
              "properties": {
                "hasError": { "type": "BOOLEAN" },
                "category": {
                  "type": "STRING",
                  "enum": ["article", "conjugation", "preposition", "accent", "vocabulary", "word_order"]
                },
                "userMistake": { "type": "STRING" },
                "correctForm": { "type": "STRING" },
                "shortRulePl": { "type": "STRING" }
              },
              "required": ["hasError"]
            }
          },
          "propertyOrdering": ["userTranscript", "assistantReplyEs", "assistantReplyPl", "newlyCompletedGoalIndexes", "conversationShouldWrapUp", "silentAuditNote"],
          "required": ["userTranscript", "assistantReplyEs", "assistantReplyPl", "newlyCompletedGoalIndexes", "conversationShouldWrapUp"]
        }
        """);

    public static JsonElement DrillBatchSchema { get; } = ParseSchema(
        """
        {
          "type": "OBJECT",
          "properties": {
            "items": {
              "type": "ARRAY",
              "minItems": 10,
              "maxItems": 10,
              "items": {
                "type": "OBJECT",
                "properties": {
                  "index": { "type": "INTEGER" },
                  "polishPrompt": { "type": "STRING" },
                  "grammarHintPl": { "type": "STRING" },
                  "referenceSpanish": { "type": "STRING" },
                  "targetWeakSpotId": { "type": "INTEGER", "nullable": true }
                },
                "required": ["index", "polishPrompt", "grammarHintPl", "referenceSpanish"]
              }
            }
          },
          "required": ["items"]
        }
        """);

    public static JsonElement DrillEvaluationSchema { get; } = ParseSchema(
        """
        {
          "type": "OBJECT",
          "properties": {
            "userTranscript": { "type": "STRING" },
            "verdict": { "type": "STRING", "enum": ["perfect", "almost", "incorrect"] },
            "optimalSpanish": { "type": "STRING" },
            "feedbackPl": { "type": "STRING" },
            "grammarCard": {
              "type": "OBJECT",
              "properties": {
                "title": { "type": "STRING" },
                "shortExplanationPl": { "type": "STRING" },
                "conjugationOrPattern": { "type": "STRING" }
              },
              "required": ["title", "shortExplanationPl"]
            },
            "weakSpot": {
              "type": "OBJECT",
              "nullable": true,
              "properties": {
                "category": {
                  "type": "STRING",
                  "enum": ["article", "conjugation", "preposition", "accent", "vocabulary", "word_order"]
                },
                "userMistake": { "type": "STRING" },
                "correctForm": { "type": "STRING" },
                "shortRulePl": { "type": "STRING" }
              },
              "required": ["category", "userMistake", "correctForm", "shortRulePl"]
            }
          },
          "propertyOrdering": ["userTranscript", "verdict", "optimalSpanish", "feedbackPl", "grammarCard", "weakSpot"],
          "required": ["userTranscript", "verdict", "optimalSpanish", "feedbackPl", "grammarCard"]
        }
        """);

    public static JsonElement LanguageCheckSchema { get; } = ParseSchema(
        """
        {
          "type": "OBJECT",
          "properties": {
            "status": { "type": "STRING", "enum": ["perfect", "corrected", "translated", "rejected"] },
            "detectedDirection": { "type": "STRING", "enum": ["es_to_ui", "ui_to_es", "invalid"] },
            "correctedSpanish": { "type": "STRING" },
            "translation": { "type": "STRING" },
            "note": { "type": "STRING" },
            "exampleEs": { "type": "STRING", "nullable": true },
            "exampleTranslation": { "type": "STRING", "nullable": true }
          },
          "propertyOrdering": ["status", "detectedDirection", "correctedSpanish", "translation", "note", "exampleEs", "exampleTranslation"],
          "required": ["status", "detectedDirection", "correctedSpanish", "translation", "note"]
        }
        """);

    private static JsonElement ParseSchema(string json)
    {
        using var document = JsonDocument.Parse(json);
        return document.RootElement.Clone();
    }
}
