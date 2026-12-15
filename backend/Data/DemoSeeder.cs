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
                Title = "Przeszłość — Indefinido",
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
