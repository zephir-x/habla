> 🌐 **Documentation in two languages / Dokumentacja w dwóch językach:**  
> 🇬🇧 **[English (README.md)](./README.md)** | 🇵🇱 **Polski (Aktualny)**

<div align="center">

<img src="./frontend/public/favicon-192.png" alt="Habla - Logo głosowego studia nauki mówienia po hiszpańsku" />

# Habla

**Głosowe studio konwersacji i treningu mówienia po hiszpańsku (es-ES, A1-A2).**  
*Most między biernym rozumieniem notatek a aktywnym mówieniem na czas - utrzymywany samodzielnie za 0 PLN/miesiąc.*

[![Wersja Live](https://img.shields.io/badge/Wersja_Live-habla.com.pl-EC4899?style=flat-square)](https://habla.com.pl)
[![.NET 11](https://img.shields.io/badge/.NET-11.0-09090B?style=flat-square)](https://dotnet.microsoft.com/)
[![React 19](https://img.shields.io/badge/React-19_%2B_TypeScript-09090B?style=flat-square)](https://react.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-8B5CF6?style=flat-square)](https://tailwindcss.com/)
[![SQLite WAL](https://img.shields.io/badge/SQLite-WAL_Mode-18181B?style=flat-square)](https://sqlite.org/)
[![Docker GHCR](https://img.shields.io/badge/Docker-GHCR_CI%2FCD-FF7A18?style=flat-square)](./.github/workflows/ci-cd.yml)
[![Testy](https://img.shields.io/badge/Testy-17%2F17_Zaliczonych-09090B?style=flat-square)](./tests/Habla.Api.Tests)

[O projekcie](#o-projekcie) · [Galeria interfejsu](#galeria-interfejsu) · [Główne moduły](#główne-moduły) · [Architektura](#architektura) · [Kluczowe optymalizacje](#kluczowe-optymalizacje-inżynierskie) · [Uruchomienie lokalne](#uruchomienie-lokalne) · [Wdrożenie produkcyjne](#wdrożenie-produkcyjne) · [Testy i jakość](#testy-i-bramki-jakości)

</div>

---

## O projekcie

**Habla** powstała jako prywatne narzędzie rozwiązujące bardzo konkretny problem w nauce języka: na poziomie A1-A2 łatwo rozumieć tekst z notatek PDF i ćwiczeń pasywnych, ale w momencie gdy trzeba samemu złożyć zdanie na głos, pojawia się blokada. Zamiast testów wyboru i klikania kafelków, Habla zamienia prywatne materiały PDF w lekkie, głosowe studio ćwiczeń dostępne publicznie pod adresem **[habla.com.pl](https://habla.com.pl)**.

Cała aplikacja działa w pojedynczym, lekkim kontenerze Docker (limit **`256 MB` RAM**) na własnym serwerze VPS przy koszcie operacyjnym **0 PLN/miesiąc**. Łączy strumieniowanie multimodalne Google Gemini, syntezę mowy Azure AI Speech (`es-ES-ElviraNeural`) oraz bazę SQLite w trybie WAL, przy zachowaniu twardej izolacji **Trybu Właściciela (Owner Vault)** od **Publicznego Demo (PL/EN)**.

### Tryb Właściciela vs. Publiczne Demo

| Obszar | Publiczne Demo (Goście na `habla.com.pl`) | Tryb Właściciela (Zalogowany Owner) |
| :--- | :--- | :--- |
| **Język interfejsu i AI** | Przełącznik **PL / EN** w pasku nawigacji | Na stałe **polski** dla pełnej spójności notatek i historii błędów |
| **Zakres materiałów** | 4 gotowe tematy demonstracyjne A1-A2 (lokalizowane PL/EN) | Pełny prywatny program zaimportowany z PDF (`110` tematów / `3 552` oczyszczone zwroty) |
| **Dostępne moduły** | Rozmowa, Trening oraz Ściągawka (`/guide`) | Wszystkie 5 zakładek, w tym Materiały i Słabe punkty |
| **Zapis do bazy danych** | Wyłącznie stan efemeryczny w przeglądarce - **zero zapisów** do `Sessions`, `Messages` i `WeakSpots` | Trwałe sesje, cichy audyt błędów i pętla utrwalania `WeakSpots` |
| **Bezpieczniki limitów** | Limit burstowy per IP (`4 req/min`), dzienny limit tur (`10/IP`), dzienny limit znaków TTS | Swobodna codzienna nauka bez blokady Sandboxa |

---

## Galeria interfejsu

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/01-conversation-launchpad.png" alt="Ekran startowy Rozmowy z maskotką Lucią, wyborem tematu i podglądem zakresu" />
      <br />
      <sub><strong>1. Ekran startowy Rozmowy (/conversation)</strong> - Wybór tematu z podglądem gramatyki i liczby zwrotów, maskotka Lucia oraz pływający przycisk audio.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/02-conversation-active.png" alt="Aktywna rozmowa głosowa z rozmytymi dymkami audio-first, tłumaczeniem i 15-sekundowym timerem refleksu" />
      <br />
      <sub><strong>2. Rozmowa na żywo</strong> - Odpowiedzi Lucii domyślnie rozmyte (najpierw słuchanie), odsłanianie tekstu lub gradientowego tłumaczenia na żądanie oraz timer refleksu 15 s.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/03-practice-evaluation.png" alt="Ocena wypowiedzi w Treningu z werdyktem, komentarzem Lucii, mikro-kartą gramatyczną i niestandardowym tooltipem" />
      <br />
      <sub><strong>3. Trening tłumaczenia głosem (/practice)</strong> - Natychmiastowy werdykt, naturalna wersja es-ES z odsłuchem, komentarz Lucii oraz kontekstowa mikro-karta gramatyczna.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/04-guide-timeline.png" alt="Interaktywna Ściągawka A1-A2 z dwukierunkowym sprawdzaczem AI i osią 10 czasów" />
      <br />
      <sub><strong>4. Ściągawka i Szybki sprawdzacz (/guide)</strong> - Dwukierunkowy korektor i tłumacz AI z 24-godzinnym cache'em oraz leniwym TTS nad interaktywną osią 10 czasów A1-A2.</sub>
    </td>
  </tr>
</table>

<div align="center">
  <img src="./docs/screenshots/05-owner-vault.png" alt="Katalog zaimportowanych materiałów PDF w Trybie Właściciela" width="780" />
  <br />
  <sub><strong>5. Materiały w Trybie Właściciela (/materials)</strong> - Asynchroniczny import notatek PDF pogrupowanych per plik źródłowy (<code>espanol-A1.pdf</code>, <code>espanol-A2.pdf</code>).</sub>
</div>

<br />

<div align="center">
  <img src="./docs/screenshots/06-mobile-showcase.png" alt="Responsywny widok mobilny zakładki Słabe punkty z paskiem serii opanowania" width="300" />
  <br />
  <sub><strong>6. Widok mobilny (/weak-spots)</strong> - Centrowany układ dotykowy, kompaktowy przełącznik audio w navbarze, płynny filtr i licznik serii opanowania <code>0/2</code>.</sub>
</div>

---

## Główne moduły

1. **Rozmowa (`/conversation`)**  
   Improwizowane scenki sytuacyjne zamknięte ściśle w znanym zakresie gramatyki i słownictwa A1-A2. Każda rozmowa ma **3 konkretne cele inicjowane przez ucznia** (zaliczane wyłącznie na podstawie jego własnej wypowiedzi w `userTranscript`), domyślnie rozmyte odpowiedzi Lucii (*audio-first*), bezkosztowe tłumaczenia na żądanie oraz spokojny **raport błędów i realizacji celów** po zakończeniu dialogu.
2. **Trening (`/practice`)**  
   Szybkie serie dokładnie **10 zdań** do przetłumaczenia na głos, generowane z wybranego tematu z priorytetem dla aktywnych `WeakSpots`. Każda próba daje natychmiastowy werdykt (`Świetnie`, `Blisko`, `Do poprawy`), wzorcową wymowę `es-ES`, krótki komentarz Lucii i kontekstową mikro-kartę gramatyczną.
3. **Ściągawka (`/guide`)**  
   Publiczna, leniwie ładowana ściągawka wizualna A1-A2 opracowana na bazie realnych notatek: interaktywna **oś 10 czasów i trybów** z trybem porównania dwóch czasów obok siebie, kompasy decyzyjne (`Ser/Estar/Hay`, `Por/Para`, diagram SVG trzech czasów przeszłych, interaktywny budowniczy `Gustar`), schematy szyku zdania, tabele końcówek regularnych oraz **dwukierunkowy szybki sprawdzacz AI** (`POST /api/language/check`) z 24-godzinnym cache'em i leniwym odsłuchem TTS.
4. **Materiały i Słabe punkty (`/materials`, `/weak-spots` - Tryb Właściciela)**  
   Asynchroniczny import notatek PDF (do `15 MB`) odporny na timeouty Cloudflare (`202 Accepted` + polling postępu). Pipeline wyciąga tekst najpierw przez `PdfPig` (z automatycznym fallbackiem skanów przez `PDFsharp`), oczyszcza literówki i błędne rodzajniki z surowych notatek do poprawnego `es-ES` i przekazuje powtarzające się pomyłki do pętli utrwalania, gdzie **2 bezbłędne odpowiedzi z rzędu** w Treningu oznaczają zagadnienie jako opanowane.
5. **Adaptacyjna oprawa audio i tempo mówienia**  
   Sześciostanowa maskotka Lucia (`idle`, `listening`, `thinking`, `speaking`, `happy`, `waiting`), opcjonalny **15-sekundowy timer refleksu** z humorystycznymi zaczepkami (bez przerywania ani kar punktowych) oraz autorski silnik Web Audio (`ambient.mp3` w płynnej pętli crossfade z generatywnym fallbackiem), który automatycznie ścisza tło podczas wypowiedzi Lucii i wycisza je podczas nagrywania mikrofonem.

---

## Architektura

Habla świadomie rezygnuje z nadmiarowych warstw na rzecz czystego, dobrze przetestowanego monolitu: pojedyncze ASP.NET Core `.NET 11` Minimal API obsługuje zarówno endpointy REST, jak i statyczny bundle React SPA, korzystając z bazy SQLite w trybie WAL.

### Topologia systemu

```mermaid
flowchart LR
    Browser["Przeglądarka (Desktop / Android / iOS)<br/>React 19 + MediaRecorder + Web Audio"]
    Edge["Cloudflare + Nginx Reverse Proxy<br/>TLS + X-Forwarded-* + limit 20 MB"]

    subgraph Container["Pojedynczy kontener Docker (limit 256 MB RAM)"]
        Api[".NET 11 Minimal API<br/>Brotli/Gzip + nagłówki bezpieczeństwa + SPA"]
        Services["Serwisy domenowe<br/>Session / Gemini / AzureTts / PdfIngestion / Quota / Retention"]
        Db[("SQLite (tryb WAL)<br/>habla.db + klucze DataProtection")]
    end

    Gemini["Google Gemini API<br/>:streamGenerateContent?alt=sse<br/>gemini-3.5-flash-lite + failover 3.1"]
    Azure["Azure AI Speech REST<br/>es-ES-ElviraNeural (MP3)<br/>germanywestcentral"]

    Browser -->|HTTPS + audio 24 kbps / JSON| Edge
    Edge -->|HTTP/1.1 Proxy| Api
    Api --> Services
    Services --> Db
    Services -->|HTTP/2 Pooled SSE| Gemini
    Services -->|HTTP/2 równoległy spekulatywny TTS| Azure
```

### Ścieżka odpowiedzi poniżej 2 sekund (SSE + równoległy spekulatywny TTS)

Zamiast czekać na pełny dokument JSON z modelu językowego przed zleceniem syntezy mowy, `SessionService` odbiera odpowiedź Gemini strumieniowo przez Server-Sent Events z deterministyczną kolejnością pól (`propertyOrdering`: najpierw `userTranscript`, od razu po nim `assistantReplyEs` / `optimalSpanish`) i odpala Azure TTS w milisekundzie domknięcia tekstu hiszpańskiego:

```mermaid
sequenceDiagram
    participant U as Przeglądarka ucznia
    participant API as .NET 11 SessionService
    participant G as Gemini SSE (flash-lite)
    participant T as Azure Speech REST

    U->>API: POST /api/roleplay/turn (audio mono 24 kbps)
    API->>G: streamGenerateContent?alt=sse (propertyOrdering)
    G-->>API: Fragment SSE -> domknięte userTranscript + assistantReplyEs
    par Równoległe wykonanie spekulatywne
        API->>T: SynthesizeMp3Async(assistantReplyEs)
        G-->>API: Pozostałe pola SSE (tłumaczenie, cele, silentAuditNote)
    end
    T-->>API: Bajty MP3 gotowe (0-165 ms dodatkowego czekania)
    API-->>U: JSON + Base64 MP3 (~1.1-2.0 s łącznie)
```

### Świadome założenia architektoniczne

| Decyzja | Wybrane rozwiązanie | Dlaczego (uniknięta złożoność) |
| :--- | :--- | :--- |
| **Struktura aplikacji** | Czysty monolit (`.NET 11` Minimal API + skupione interfejsy) | Brak narzutu Clean Architecture, CQRS i MediatR dla jednowłaścicielskiej aplikacji |
| **Synteza mowy (TTS)** | Czyste REST API Azure AI Speech + SSML przez `HttpClient` | Brak natywnych bibliotek C++ (`Microsoft.CognitiveServices.Speech`), które psują się w minimalnych obrazach Linux |
| **Rozpoznawanie mowy** | Surowe audio (`inlineData`) wysyłane bezpośrednio do Gemini | Brak zewnętrznego STT i brak ciężkiego wycinania ciszy DSP po stronie przeglądarki |
| **Zakres programu** | Ustrukturyzowane tabele SQLite + kompaktowe reguły gramatyczne w prompcie | Brak bazy wektorowej i pipeline'u RAG zbędnego przy programie A1-A2 |
| **Routing i i18n na froncie** | History API + bezpaczekowy słownik PL/EN z pełnym typowaniem | Lekki pakiet startowy (`~41 kB` gzip), zero ciężkich zależności |

---

## Kluczowe optymalizacje inżynierskie

Każda istotna zmiana wynikała z rzeczywistych pomiarów na produkcji, limitów darmowych planów i testów mobilnych:

| Napotkany problem | Wdrożone rozwiązanie | Zmierzony rezultat |
| :--- | :--- | :--- |
| **Opóźnienia 8-15 s** przy sekwencyjnym LLM -> TTS oraz pikach `503` na Free Tierze | Strumieniowanie `:streamGenerateContent?alt=sse` + `propertyOrdering`, równoległy spekulatywny Azure TTS, pula połączeń HTTP/2, nagrywanie mono `24 kbps`, szybkie ponowienie `350 ms` oraz failover na `gemini-3.1-flash-lite` z 90 s cooldownu | Czas odpowiedzi głosowej spadł do **`1.1-2.0 s`** end-to-end (oczekiwanie na TTS **`0-165 ms`**) |
| **Timeout Cloudflare 100 s (HTTP 524)** przy imporcie 80-stronicowych PDF-ów | Asynchroniczne zadanie w tle (`202 Accepted` + polling statusu), ekstrakcja tekstu najpierw przez `PdfPig` (fallback skanów `PDFsharp`), taktowanie `6.5 s` pod limit RPM, zapis przyrostowy per paczka i idempotentne wznawianie | `160` stron notatek (`espanol-A1/A2.pdf`) przetworzone do **`106` tematów / `3 552` czystych zwrotów**; ponowny upload wznawia się w `< 2 s` bez duplikatów |
| **Przypadkowe lub puste nagrania** zaśmiecające transkrypcję, limit TTS i `WeakSpots` | Dwustopniowa bramka ciszy: pomiar szczytowego RMS po stronie klienta (`0.03`) + krótka ścieżka `no_speech` na backendzie pomijająca TTS i zapis do bazy | Zero fałszywych błędów i zero zmarnowanych znaków TTS przy pustych kliknięciach |
| **Prompt-injection i powtarzalne zapytania** na publicznej Ściągawce i odsłuchu TTS | Bezkosztowy pre-filtr długości/spamu + `IMemoryCache` (24 h absolutnie / 6 h sliding) na `/api/language/check` oraz `/api/tts/replay` + wspólna pula limitów Demo | Powtórzone zapytania i odsłuchy odpowiadają w **`6-12 ms`** przy zerowym koszcie API |
| **Nieograniczony rozrost bazy SQLite** przez logi IP z Demo i stare sesje | Cykliczny serwis `DatabaseRetentionService` (co 24 h) usuwający rekordy starsze niż `14 dni` przy zachowaniu `Topics` i `LearnerProfile` | Przewidywalny rozmiar bazy bez ręcznego czyszczenia |
| **Higiena kodu i rozmiar paczki** | Stałe `<AnalysisLevel>latest-recommended</AnalysisLevel>`, źródłowe `[LoggerMessage]`, centralna paleta `@theme` Tailwind v4, leniwe ładowanie `React.lazy` dla stron Ownera i Ściągawki, kompresja Brotli+Gzip, 5 nagłówków bezpieczeństwa | **0 ostrzeżeń** kompilatora, Ridera i ESLint, **0 zahardkodowanych hexów** w komponentach, `100%` własnych tooltipów |

---

## Stack technologiczny i struktura repozytorium

| Warstwa | Technologie |
| :--- | :--- |
| **Backend** | `.NET 11`, ASP.NET Core Minimal API, EF Core 11, SQLite (WAL), Polly v8, `PdfPig`, `PDFsharp` v6 Core |
| **Frontend** | React 19, TypeScript 5, Vite 8, Tailwind CSS v4, Lucide Icons, Web Audio API, MediaRecorder API |
| **AI i mowa** | Google Gemini API (`gemini-3.5-flash-lite` + failover `gemini-3.1-flash-lite`), Azure AI Speech REST (`es-ES-ElviraNeural`) |
| **Testy i CI/CD** | xUnit, `Microsoft.AspNetCore.Mvc.Testing`, GitHub Actions, wieloetapowy Docker, GHCR, Watchtower, Nginx + Cloudflare |

```text
habla/
├── backend/
│   ├── Configuration/      # Silnie typowane opcje (Gemini, AzureSpeech, Auth, Sandbox, DataProtection)
│   ├── Data/               # AppDbContext, migracje EF Core, DemoSeeder (PL/EN), encje
│   ├── Endpoints/          # Grupy Minimal API (Auth, Topics, Roleplay, Drill, WeakSpots, Tts, Language)
│   ├── Models/             # Kontrakty DTO oraz deterministyczne schematy JSON dla Gemini
│   ├── Services/           # GeminiService (SSE), AzureTtsService, SessionService, PdfIngestionService, QuotaService, DatabaseRetentionService
│   └── Program.cs          # DI, pragmy WAL, nagłówki bezpieczeństwa, Brotli/Gzip, SPA fallback, narzędzia CLI
├── frontend/
│   ├── public/             # Maskotka WebP (6 stanów), audio/ambient.mp3, og-image.jpg, robots.txt, manifest
│   └── src/
│       ├── api/            # Klient HTTP, współdzielony AudioPlayback, silnik Web Audio SoundEngine (crossfade)
│       ├── components/     # MascotAvatar, VoiceRecorder, MissionCard, SmartCheckCard, StudioTooltip, StudioFooter, ...
│       ├── data/           # Dwujęzyczne dane wizualnej gramatyki A1-A2 (guideData.ts)
│       ├── hooks/          # useHasFinePointer, useResponseNudge (timer 15 s), useVoiceSessionAudio
│       ├── i18n/           # Bezpaczekowy słownik PL/EN i kontekst językowy
│       └── pages/          # RoleplayPage, DrillPage, GuidePage (lazy), TopicsPage (lazy), WeakSpotsPage (lazy)
├── tests/
│   └── Habla.Api.Tests/    # 17 celowanych testów integracyjnych i domenowych (izolowane SQLite + atrapy AI/TTS)
├── docs/screenshots/       # Zrzuty ekranu do dokumentacji
├── .github/workflows/      # CI/CD: build Release + 17 testów + TS/ESLint/Vite -> publikacja obrazu na GHCR
├── Dockerfile              # 3-etapowy obraz (Node 22 -> .NET 11 SDK -> nie-rootowy runtime ASP.NET 11 + healthcheck)
├── docker-compose.yml      # Produkcyjna definicja kontenera na VPS (limit 256 MB, Watchtower, web-proxy)
└── .env.example            # Kompletny szablon zmiennych środowiskowych
```

---

## Uruchomienie lokalne

### Wymagania wstępne
- [.NET 11 SDK](https://dotnet.microsoft.com/)
- [Node.js 22+](https://nodejs.org/)
- Darmowe klucze API z [Google AI Studio (Gemini)](https://aistudio.google.com/) oraz [Azure AI Speech (plan F0 Free)](https://portal.azure.com/)

### 1. Konfiguracja środowiska

Skopiuj `.env.example` do pliku `.env` w głównym katalogu repozytorium:

```bash
cp .env.example .env
```

Wygeneruj hash PBKDF2 hasła do Trybu Właściciela wbudowanym narzędziem CLI:

```bash
dotnet run --project backend/Habla.Api.csproj -- --hash-password "twoje-silne-haslo"
```

Uzupełnij w `.env` wartości `GEMINI__APIKEY`, `AZURESPEECH__KEY`, `AZURESPEECH__REGION` (domyślnie `germanywestcentral`) oraz `AUTH__OWNERPASSWORDHASH`.

> W trybie `Development` poza Dockerem `Program.cs` automatycznie wczytuje główny plik `.env`, zachowując lokalne ścieżki (`../data/habla.db` i `../data/keys`) z `appsettings.Development.json`.

### 2. Uruchomienie backendu i frontendu

Terminal 1 - Backend API (`http://localhost:5000`):

```bash
dotnet run --project backend/Habla.Api.csproj
```

Terminal 2 - Frontend Vite (`http://localhost:5173`, proxy `/api` -> `:5000`):

```bash
cd frontend
npm ci
npm run dev
```

*(Opcjonalnie)* Umieść własny utwór tła w `frontend/public/audio/ambient.mp3`, aby zastąpić wbudowany generatywny ambient Web Audio.

---

## Wdrożenie produkcyjne

Aplikacja wdraża się jako pojedynczy nie-rootowy kontener (`USER 1654`) budowany automatycznie przez [`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml) przy każdym wypchnięciu na `main` (oraz cotygodniowym niedzielnym rebuildzie odświeżającym warstwy bazowe) i publikowany pod adresem **`ghcr.io/zephir-x/habla:latest`**.

### Szybki start na VPS (Docker Compose + Watchtower + Nginx)

```bash
# 1. Utwórz zewnętrzną sieć proxy (jednorazowo)
docker network create web-proxy

# 2. Przygotuj katalog trwałych danych SQLite i kluczy DataProtection dla użytkownika 1654
mkdir -p ./data/keys && sudo chown -R 1654:1654 ./data

# 3. Umieść docker-compose.yml oraz produkcyjny .env i uruchom
docker compose pull && docker compose up -d
```

Przykładowa konfiguracja reverse proxy Nginx (za Cloudflare):

```nginx
server {
    listen 80;
    server_name habla.com.pl www.habla.com.pl;

    resolver 127.0.0.11 valid=30s;
    set $upstream_habla http://habla_app:8080;
    client_max_body_size 20M;

    location ~ /\. {
        deny all;
        return 404;
    }

    location / {
        proxy_pass $upstream_habla;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }
}
```

Kontener wykorzystuje lekką, natywną sondę HTTP `curl` (`curl -fsS --max-time 4 -o /dev/null http://127.0.0.1:8080/health`, interwał 60 s), unikając uruchamiania drugiego procesu `.NET` podczas healthchecku, oraz korzysta z `DOTNET_gcServer=0`, mieszcząc się swobodnie w limicie `256 MB` RAM.

---

## Testy i bramki jakości

Każdy commit i Pull Request przechodzi pełną walidację przed zbudowaniem i publikacją obrazu Docker:

```bash
# Build backendu Release z rygorystycznymi analizatorami latest-recommended (0 ostrzeżeń)
dotnet build Habla.slnx -c Release

# 17 celowanych testów integracyjnych i domenowych (izolowane SQLite + deterministyczne atrapy AI/TTS)
dotnet test tests/Habla.Api.Tests/Habla.Api.Tests.csproj -c Release --no-build --verbosity normal

# Kontrola typów, ESLint i produkcyjny build frontendu
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

### Pokrycie zestawu testów krytycznych (`tests/Habla.Api.Tests`)

- **Bezpieczeństwo i routing (`SecurityAndRoutingTests`)** - `/health` + 5 nagłówków HTTP, publiczne ścieżki `/sitemap.xml`, bariera `404 JSON` dla `/api/*` (ochrona przed zwracaniem HTML SPA), mapowanie błędnego JSON-a na `400` bez wycieku stack trace'u oraz sanitizacja MIME audio.
- **Autoryzacja i izolacja (`AuthAndIsolationTests`)** - odrzucanie gościa (`401`) ze wszystkich endpointów Ownera, pełny przepływ PBKDF2 login/cookie/logout, ukrywanie prywatnych tematów + lokalizacja PL/EN w Demo (z twardą blokadą PL u Ownera) oraz dowód braku zapisów Sandboxa w `Sessions`, `Messages` i `WeakSpots`.
- **Limity i 24-godzinny cache (`QuotaAndLanguageCheckTests`)** - bezkosztowy odczyt `/api/auth/me`, dzienny limit tur per IP (`429`) z izolacją między adresami IP, bezkosztowy pre-filtr spamu/długości, 24 h cache na `/api/language/check` oraz 24 h cache + dzienny bezpiecznik znaków na `/api/tts/replay`.
- **Logika domenowa i retencja (`DomainAndRetentionTests`)** - opanowanie `WeakSpot` po 2 idealnych trafieniach z rzędu i reset serii po błędzie, krótka ścieżka `no_speech` (bez TTS i bez `WeakSpot`) oraz 14-dniowe czyszczenie SQLite z zachowaniem świeżych rekordów i tematów.

---

<div align="center">
  <sub>Autor: <a href="https://github.com/zephir-x">zephir-x</a> · Wersja live: <a href="https://habla.com.pl">habla.com.pl</a></sub>
</div>
