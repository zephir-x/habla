using System.Text.Json;
using Habla.Api.Data.Entities;
using Habla.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Habla.Api.Data;

// Seeds idempotent Public Sandbox demo topics and the singleton LearnerProfile row.
public static class DemoSeeder
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private static readonly string[] DefaultAllowedGrammar =
    [
        "Presente de Indicativo",
        "Artículos definidos e indefinidos",
        "Hay y Estar",
        "Ir a + Infinitivo",
        "Pretérito Perfecto Compuesto",
        "Pretérito Indefinido"
    ];

    private static readonly string[] BarGrammarFocus =
    [
        "Presente de Indicativo",
        "Artículos definidos e indefinidos",
        "Querer y Poder + Infinitivo"
    ];

    private static readonly string[] TravelGrammarFocus =
    [
        "Presente de Indicativo",
        "Ir a + Infinitivo",
        "Preposiciones de lugar y tiempo"
    ];

    private static readonly string[] HotelGrammarFocus =
    [
        "Presente de Indicativo",
        "Hay y Estar",
        "Pretérito Perfecto Compuesto"
    ];

    private static readonly string[] PastGrammarFocus =
    [
        "Pretérito Indefinido",
        "Verbos irregulares en Indefinido",
        "Marcadores temporales del pasado"
    ];

    public static string GetLocalizedDemoTitle(string title, bool isEnglish)
    {
        var normalized = title.Replace('\u2014', '-');
        if (!isEnglish)
        {
            return normalized;
        }

        return EnglishDemoTitles.TryGetValue(normalized, out var translated) ? translated : normalized;
    }

    public static TopicDto LocalizeDemoTopic(TopicDto topic, bool isEnglish)
    {
        if (!isEnglish || !topic.IsDemoSeed)
        {
            return topic;
        }

        var normalizedKey = topic.Title.Replace('\u2014', '-');
        var localizedTitle = GetLocalizedDemoTitle(normalizedKey, isEnglish: true);
        var localizedVocab = EnglishDemoVocabulary.TryGetValue(normalizedKey, out var vocabMap)
            ? [.. topic.Vocabulary.Select(v => vocabMap.TryGetValue(v.Es, out var en) ? v with { Pl = en } : v)]
            : topic.Vocabulary;

        return topic with
        {
            Title = localizedTitle,
            Vocabulary = localizedVocab
        };
    }

    private static readonly Dictionary<string, string> EnglishDemoTitles = new(StringComparer.OrdinalIgnoreCase)
    {
        ["W hiszpańskim barze"] = "At a Spanish Bar",
        ["Podróże i lotnisko"] = "Travel & Airport",
        ["Zakwaterowanie w hotelu"] = "Hotel Check-In",
        ["Przeszłość - Indefinido"] = "Past Tense - Indefinido"
    };

    private static readonly Dictionary<string, Dictionary<string, string>> EnglishDemoVocabulary =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ["W hiszpańskim barze"] = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                ["la cuenta, por favor"] = "the bill, please",
                ["una caña"] = "a small draft beer",
                ["un café con leche"] = "coffee with milk",
                ["una tapa de tortilla"] = "a serving of Spanish omelette",
                ["el agua sin gas"] = "still water",
                ["¿Qué me recomienda?"] = "What do you recommend?",
                ["¿Puedo pagar con tarjeta?"] = "Can I pay by card?",
                ["el camarero / la camarera"] = "waiter / waitress",
                ["la mesa en la terraza"] = "a table on the terrace",
                ["sin hielo"] = "without ice",
                ["para llevar"] = "to go / takeaway",
                ["el menú del día"] = "daily set menu",
                ["el pan con tomate"] = "bread with tomato",
                ["el zumo de naranja"] = "orange juice",
                ["está muy rico"] = "it is delicious"
            },
            ["Podróże i lotnisko"] = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                ["el billete de ida y vuelta"] = "round-trip ticket",
                ["la tarjeta de embarque"] = "boarding pass",
                ["la puerta de embarque"] = "boarding gate",
                ["el equipaje de mano"] = "carry-on luggage",
                ["facturar la maleta"] = "to check in a suitcase",
                ["el vuelo tiene retraso"] = "the flight is delayed",
                ["el control de seguridad"] = "security check",
                ["el pasaporte"] = "passport",
                ["el asiento de ventanilla"] = "window seat",
                ["la estación de tren"] = "train station",
                ["¿A qué hora sale el vuelo?"] = "What time does the flight leave?",
                ["perder el avión"] = "to miss the plane",
                ["el mostrador de facturación"] = "check-in desk",
                ["la llegada / la salida"] = "arrival / departure",
                ["el transporte público"] = "public transport"
            },
            ["Zakwaterowanie w hotelu"] = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                ["la habitación doble"] = "double room",
                ["tengo una reserva"] = "I have a reservation",
                ["el desayuno está incluido"] = "breakfast is included",
                ["el aire acondicionado"] = "air conditioning",
                ["la contraseña del wifi"] = "Wi-Fi password",
                ["la llave de la habitación"] = "room key",
                ["la recepción"] = "reception desk",
                ["el ascensor"] = "elevator / lift",
                ["la toalla limpia"] = "clean towel",
                ["¿A qué hora es la salida?"] = "What time is check-out?",
                ["no funciona la ducha"] = "the shower doesn't work",
                ["la cama de matrimonio"] = "double bed",
                ["dos noches"] = "two nights",
                ["el balcón con vistas"] = "balcony with a view",
                ["dejar las maletas"] = "to leave the suitcases"
            },
            ["Przeszłość - Indefinido"] = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                ["ayer fui al cine"] = "yesterday I went to the cinema",
                ["la semana pasada"] = "last week",
                ["el año pasado"] = "last year",
                ["hace dos días"] = "two days ago",
                ["tuve mucho trabajo"] = "I had a lot of work",
                ["hice un viaje a Madrid"] = "I took a trip to Madrid",
                ["vi a mis amigos"] = "I saw my friends",
                ["estuve en la playa"] = "I was at the beach",
                ["comí paella en Valencia"] = "I ate paella in Valencia",
                ["hablé con mi profesor"] = "I spoke with my teacher",
                ["no pude ir"] = "I couldn't go",
                ["dije la verdad"] = "I told the truth",
                ["volví tarde a casa"] = "I got home late",
                ["aprendí muchas palabras"] = "I learned many words",
                ["lo pasé genial"] = "I had a great time"
            }
        };

    public static async Task SeedAsync(AppDbContext db, CancellationToken ct = default)
    {
        if (!await db.LearnerProfiles.AnyAsync(p => p.Id == 1, ct))
        {
            db.LearnerProfiles.Add(new LearnerProfile
            {
                Id = 1,
                MaxLevel = "A2",
                AllowedGrammarJson = JsonSerializer.Serialize(DefaultAllowedGrammar, JsonOptions),
                UpdatedAt = DateTime.UtcNow
            });
        }

        if (!await db.Topics.AnyAsync(t => t.IsDemoSeed, ct))
        {
            var now = DateTime.UtcNow;
            db.Topics.AddRange(BuildDemoTopics(now));
        }
        else
        {
            var legacyDemoTopics = await db.Topics
                .Where(t => t.IsDemoSeed && EF.Functions.Like(t.Title, "%\u2014%"))
                .ToListAsync(ct);
            foreach (var legacy in legacyDemoTopics)
            {
                legacy.Title = legacy.Title.Replace('\u2014', '-');
            }
        }

        await db.SaveChangesAsync(ct);
    }

    private static List<Topic> BuildDemoTopics(DateTime createdAt)
    {
        return
        [
            new Topic
            {
                SourceName = "Demo Seed",
                Level = "A1",
                Title = "W hiszpańskim barze",
                GrammarFocusJson = JsonSerializer.Serialize(BarGrammarFocus, JsonOptions),
                VocabularyJson = JsonSerializer.Serialize(new VocabularyItemDto[]
                {
                    new("la cuenta, por favor", "rachunek, poproszę"),
                    new("una caña", "małe piwo z nalewaka"),
                    new("un café con leche", "kawa z mlekiem"),
                    new("una tapa de tortilla", "porcja hiszpańskiej tortilli"),
                    new("el agua sin gas", "woda niegazowana"),
                    new("¿Qué me recomienda?", "Co mi pan/pani poleca?"),
                    new("¿Puedo pagar con tarjeta?", "Czy mogę zapłacić kartą?"),
                    new("el camarero / la camarera", "kelner / kelnerka"),
                    new("la mesa en la terraza", "stolik na tarasie"),
                    new("sin hielo", "bez lodu"),
                    new("para llevar", "na wynos"),
                    new("el menú del día", "zestaw dnia"),
                    new("el pan con tomate", "chleb z pomidorem"),
                    new("el zumo de naranja", "sok pomarańczowy"),
                    new("está muy rico", "jest bardzo smaczne")
                }, JsonOptions),
                IsDemoSeed = true,
                CreatedAt = createdAt
            },
            new Topic
            {
                SourceName = "Demo Seed",
                Level = "A2",
                Title = "Podróże i lotnisko",
                GrammarFocusJson = JsonSerializer.Serialize(TravelGrammarFocus, JsonOptions),
                VocabularyJson = JsonSerializer.Serialize(new VocabularyItemDto[]
                {
                    new("el billete de ida y vuelta", "bilet w obie strony"),
                    new("la tarjeta de embarque", "karta pokładowa"),
                    new("la puerta de embarque", "bramka na lotnisku"),
                    new("el equipaje de mano", "bagaż podręczny"),
                    new("facturar la maleta", "nadać walizkę"),
                    new("el vuelo tiene retraso", "lot ma opóźnienie"),
                    new("el control de seguridad", "kontrola bezpieczeństwa"),
                    new("el pasaporte", "paszport"),
                    new("el asiento de ventanilla", "miejsce przy oknie"),
                    new("la estación de tren", "dworzec kolejowy"),
                    new("¿A qué hora sale el vuelo?", "O której godzinie odlatuje samolot?"),
                    new("perder el avión", "spóźnić się na samolot"),
                    new("el mostrador de facturación", "stanowisko odprawy"),
                    new("la llegada / la salida", "przylot / odlot"),
                    new("el transporte público", "transport publiczny")
                }, JsonOptions),
                IsDemoSeed = true,
                CreatedAt = createdAt
            },
            new Topic
            {
                SourceName = "Demo Seed",
                Level = "A2",
                Title = "Zakwaterowanie w hotelu",
                GrammarFocusJson = JsonSerializer.Serialize(HotelGrammarFocus, JsonOptions),
                VocabularyJson = JsonSerializer.Serialize(new VocabularyItemDto[]
                {
                    new("la habitación doble", "pokój dwuosobowy"),
                    new("tengo una reserva", "mam rezerwację"),
                    new("el desayuno está incluido", "śniadanie jest wliczone w cenę"),
                    new("el aire acondicionado", "klimatyzacja"),
                    new("la contraseña del wifi", "hasło do Wi-Fi"),
                    new("la llave de la habitación", "klucz do pokoju"),
                    new("la recepción", "recepcja"),
                    new("el ascensor", "winda"),
                    new("la toalla limpia", "czysty ręcznik"),
                    new("¿A qué hora es la salida?", "O której godzinie jest wymeldowanie?"),
                    new("no funciona la ducha", "nie działa prysznic"),
                    new("la cama de matrimonio", "łóżko małżeńskie"),
                    new("dos noches", "dwie noce"),
                    new("el balcón con vistas", "balkon z widokiem"),
                    new("dejar las maletas", "zostawić walizki")
                }, JsonOptions),
                IsDemoSeed = true,
                CreatedAt = createdAt
            },
            new Topic
            {
                SourceName = "Demo Seed",
                Level = "A2",
                Title = "Przeszłość - Indefinido",
                GrammarFocusJson = JsonSerializer.Serialize(PastGrammarFocus, JsonOptions),
                VocabularyJson = JsonSerializer.Serialize(new VocabularyItemDto[]
                {
                    new("ayer fui al cine", "wczoraj poszedłem/poszłam do kina"),
                    new("la semana pasada", "w zeszłym tygodniu"),
                    new("el año pasado", "w zeszłym roku"),
                    new("hace dos días", "dwa dni temu"),
                    new("tuve mucho trabajo", "miałem/miałam dużo pracy"),
                    new("hice un viaje a Madrid", "odbyłem/odbyłam podróż do Madrytu"),
                    new("vi a mis amigos", "widziałem/widziałam moich przyjaciół"),
                    new("estuve en la playa", "byłem/byłam na plaży"),
                    new("comí paella en Valencia", "zjadłem/zjadłam paellę w Walencji"),
                    new("hablé con mi profesor", "rozmawiałem/rozmawiałam z moim nauczycielem"),
                    new("no pude ir", "nie mogłem/mogłam pójść"),
                    new("dije la verdad", "powiedziałem/powiedziałam prawdę"),
                    new("volví tarde a casa", "wróciłem/wróciłam późno do domu"),
                    new("aprendí muchas palabras", "nauczyłem/nauczyłam się wielu słów"),
                    new("lo pasé genial", "świetnie się bawiłem/bawiłam")
                }, JsonOptions),
                IsDemoSeed = true,
                CreatedAt = createdAt
            }
        ];
    }
}
