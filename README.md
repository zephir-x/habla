> 🌐 **Documentation in two languages / Dokumentacja w dwóch językach:**  
> 🇬🇧 **English (Current)** | 🇵🇱 **[Polski (README-pl.md)](./README-pl.md)**

<div align="center">

<img src="./frontend/public/favicon-192.png" alt="Habla - Voice-First Spanish Speaking and Drill Studio Logo" />

# Habla

**Voice-first European Spanish (A1-A2) speaking & drill studio.**  
*Bridge the gap between passive reading notes and active spoken fluency - self-hosted at 0 PLN/month.*

[![Live Demo](https://img.shields.io/badge/Live_Demo-habla.com.pl-EC4899?style=flat-square)](https://habla.com.pl)
[![.NET 11](https://img.shields.io/badge/.NET-11.0-09090B?style=flat-square)](https://dotnet.microsoft.com/)
[![React 19](https://img.shields.io/badge/React-19_%2B_TypeScript-09090B?style=flat-square)](https://react.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-8B5CF6?style=flat-square)](https://tailwindcss.com/)
[![SQLite WAL](https://img.shields.io/badge/SQLite-WAL_Mode-18181B?style=flat-square)](https://sqlite.org/)
[![Docker GHCR](https://img.shields.io/badge/Docker-GHCR_CI%2FCD-FF7A18?style=flat-square)](./.github/workflows/ci-cd.yml)
[![Tests](https://img.shields.io/badge/Tests-17%2F17_Passing-09090B?style=flat-square)](./tests/Habla.Api.Tests)

[Overview](#overview) · [Visual Showcase](#visual-showcase) · [Core Modes](#core-modes) · [Architecture](#architecture) · [Engineering Highlights](#engineering-highlights) · [Local Setup](#local-setup) · [Deployment](#production-deployment) · [Testing](#testing--quality-gates)

</div>

---

## Overview

**Habla** was built to solve a very specific language-learning bottleneck: reading A1-A2 Spanish study notes feels comfortable, yet producing a simple sentence aloud under real-time pressure triggers hesitation. Instead of multiple-choice quizzes or flashcards, Habla turns personal PDF study notes into a focused, voice-first speaking studio hosted live at **[habla.com.pl](https://habla.com.pl)**.

The application runs as a single, ultra-lightweight Docker container (`256 MB` memory limit) on a self-hosted VPS at **0 PLN/month** operating cost, combining Google Gemini multimodal audio streaming, Azure AI Speech neural synthesis (`es-ES-ElviraNeural`), and SQLite in WAL mode under a strict **Owner Vault + Public Demo (PL/EN)** isolation model.

### Owner Vault vs. Public Demo

| Capability | Public Demo (Guests at `habla.com.pl`) | Owner Vault (Authenticated Owner) |
| :--- | :--- | :--- |
| **Interface & AI Language** | Switchable **PL / EN** toggle in the navbar | Strictly locked to **Polish** for consistent notes & audit history |
| **Available Curriculum** | 4 curated A1-A2 demo topics (localized PL/EN) | Full personal syllabus imported from PDF notes (`110` topics / `3,552` sanitized phrases) |
| **Voice Modes & Cheat Sheet** | Full access to Conversation, Practice & Cheat Sheet (`/guide`) | Full access to all 5 tabs including Materials & Weak Spots |
| **Database Persistence** | Ephemeral client state only - **zero writes** to `Sessions`, `Messages`, or `WeakSpots` | Persistent sessions, silent error auditing, and automatic `WeakSpots` mastery loop |
| **Abuse Protection** | Per-IP burst limiter (`4 req/min`), daily turn cap (`10/IP`), daily TTS char cap | Unrestricted personal study pace |

---

## Visual Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/01-conversation-launchpad.png" alt="Conversation launchpad with Lucia mascot, topic selector, and grammar preview" />
      <br />
      <sub><strong>1. Conversation Launchpad (/conversation)</strong> - Topic selector with live grammar and phrase scope preview, Lucia mascot, and ambient audio dock.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/02-conversation-active.png" alt="Active voice conversation with blurred audio-first bubbles, inline translation, and 15-second reflex timer" />
      <br />
      <sub><strong>2. Live Conversation</strong> - Audio-first blurred replies (reveal text or gradient translation on demand), Push-to-Talk Spacebar / click capture, and 15s reflex timer.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/03-practice-evaluation.png" alt="Spoken translation drill evaluation with verdict, Lucia coaching feedback, grammar micro-card, and custom tooltip" />
      <br />
      <sub><strong>3. Spoken Translation Drill (/practice)</strong> - Instant spoken evaluation, natural es-ES reference playback, Lucia coaching note, and contextual grammar micro-card.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/04-guide-timeline.png" alt="Interactive A1-A2 cheat sheet with bidirectional AI phrase checker and 10-form tense timeline" />
      <br />
      <sub><strong>4. Cheat Sheet & Quick Checker (/guide)</strong> - Bidirectional AI phrase corrector/translator with 24h cache and lazy TTS above the interactive 10-form A1-A2 tense timeline.</sub>
    </td>
  </tr>
</table>

<div align="center">
  <img src="./docs/screenshots/05-owner-vault.png" alt="Owner Vault PDF materials catalog grouped by source file" width="780" />
  <br />
  <sub><strong>5. Owner Vault Materials (/materials)</strong> - Asynchronous PDF ingestion grouping sanitized A1/A2 topics by source document (<code>espanol-A1.pdf</code>, <code>espanol-A2.pdf</code>).</sub>
</div>

<br />

<div align="center">
  <img src="./docs/screenshots/06-mobile-showcase.png" alt="Mobile responsive Weak Spots view with mastery streaks" width="300" />
  <br />
  <sub><strong>6. Mobile Responsive UI (/weak-spots)</strong> - Centered touch layout, inline audio toggle, sliding filter pill, and 2-streak mastery tracking.</sub>
</div>

---

## Core Modes

1. **Conversation (`/conversation`)**  
   Improvised situational dialogues constrained strictly to the learner's known A1-A2 grammar and topic vocabulary. Each scene defines **3 learner-initiated mission goals** tracked strictly from the learner's spoken transcript, keeps Lucia's Spanish replies blurred by default (audio-first), offers zero-cost inline translations, and ends with a silent post-session **error audit + goal completion report**.
2. **Practice (`/practice`)**  
   Rapid **10-sentence** spoken translation series generated on the fly from the selected topic and prioritized with active `WeakSpots`. Each spoken attempt receives an immediate verdict (`perfect`, `almost`, `incorrect`), spoken optimal es-ES model answer, concise feedback, and a contextual grammar micro-card.
3. **Cheat Sheet (`/guide`)**  
   Lazy-loaded public A1-A2 visual grammar companion distilled from real study notes: an interactive **10-form tense timeline** with side-by-side 2-tense comparison, decision compasses (`Ser/Estar/Hay`, `Por/Para`, 3-past-tense SVG narrative diagram, interactive `Gustar` builder), syntax blocks, regular conjugation matrices, and a **bidirectional AI phrase checker** (`POST /api/language/check`) backed by a 24-hour normalized cache and lazy Azure TTS replay.
4. **Materials & Weak Spots (`/materials`, `/weak-spots` - Owner Vault)**  
   Upload personal study PDFs (up to `15 MB`) through a Cloudflare-safe background job (`202 Accepted` + live progress polling). Habla extracts text first via `PdfPig` (falling back to `PDFsharp` page chunks for scans), sanitizes typos and wrong articles from raw notes into clean European Spanish (`es-ES`), and feeds recurring speaking mistakes into a spaced-reinforcement loop where **2 consecutive perfect drill answers** mark a weak spot as mastered.
5. **Adaptive Audio & Speaking Pacing**  
   Includes a 6-state reactive Lucia mascot (`idle`, `listening`, `thinking`, `speaking`, `happy`, `waiting`), an optional **15-second reflex nudge** with playful prompts (never interrupting or penalizing), and a custom Web Audio soundscape (`ambient.mp3` seamless crossfade loop with generative fallback) that automatically ducks during speech synthesis and mutes during microphone capture.

---

## Architecture

Habla intentionally avoids over-engineered multi-layer abstractions in favor of a clean, testable monolith: one ASP.NET Core `.NET 11` Minimal API serving both the REST endpoints and the compiled React SPA static bundle, backed by a single SQLite database in WAL mode.

### System Topology

```mermaid
flowchart LR
    Browser["Browser (Desktop / Android / iOS)<br/>React 19 + MediaRecorder + Web Audio"]
    Edge["Cloudflare + Nginx Reverse Proxy<br/>TLS + X-Forwarded-* + 20 MB Upload"]

    subgraph Container["Single Docker Container (256 MB RAM Cap)"]
        Api[".NET 11 Minimal API<br/>Brotli/Gzip + Security Headers + SPA Static Files"]
        Services["Domain Services<br/>Session / Gemini / AzureTts / PdfIngestion / Quota / Retention"]
        Db[("SQLite (WAL Mode)<br/>habla.db + DataProtection Keys")]
    end

    Gemini["Google Gemini API<br/>:streamGenerateContent?alt=sse<br/>gemini-3.5-flash-lite + 3.1 failover"]
    Azure["Azure AI Speech REST<br/>es-ES-ElviraNeural (MP3)<br/>germanywestcentral"]

    Browser -->|HTTPS + 24kbps Audio / JSON| Edge
    Edge -->|HTTP/1.1 Proxy| Api
    Api --> Services
    Services --> Db
    Services -->|HTTP/2 Pooled SSE| Gemini
    Services -->|HTTP/2 Parallel Speculative TTS| Azure
```

### Sub-2s Voice Turn Pipeline (SSE + Parallel Speculative TTS)

Instead of waiting for the entire LLM JSON payload before requesting audio synthesis, `SessionService` streams Gemini tokens over Server-Sent Events with deterministic `propertyOrdering` (`userTranscript` first, `assistantReplyEs` / `optimalSpanish` second) and launches Azure TTS the millisecond the Spanish reply string closes in the stream:

```mermaid
sequenceDiagram
    participant U as Learner Browser
    participant API as .NET 11 SessionService
    participant G as Gemini SSE (flash-lite)
    participant T as Azure Speech REST

    U->>API: POST /api/roleplay/turn (24kbps mono audio)
    API->>G: streamGenerateContent?alt=sse (propertyOrdering)
    G-->>API: SSE chunk -> userTranscript + assistantReplyEs complete
    par Parallel Speculative Execution
        API->>T: SynthesizeMp3Async(assistantReplyEs)
        G-->>API: Remaining SSE chunks (translation, goals, silentAuditNote)
    end
    T-->>API: MP3 bytes ready (0-165 ms extra wait)
    API-->>U: JSON + Base64 MP3 (~1.1-2.0 s total)
```

### Deliberate Engineering Constraints

| Decision | Chosen Approach | Why (Avoided Complexity) |
| :--- | :--- | :--- |
| **Application Structure** | Clean monolith (`.NET 11` Minimal API + focused interfaces) | No Clean Architecture, CQRS, or MediatR ceremony for a single-owner app |
| **Speech Synthesis** | Direct Azure AI Speech REST + SSML via `HttpClient` | Zero `Microsoft.CognitiveServices.Speech` native C++ bindings that break on minimal Linux containers |
| **Speech Recognition** | Native multimodal audio (`inlineData`) straight into Gemini | Zero external STT provider, zero client-side WebAssembly/DSP silence trimming |
| **Curriculum Retrieval** | Structured SQLite tables + compact per-turn grammar guardrails | Zero vector database or RAG pipeline needed for an A1-A2 syllabus |
| **Frontend Routing & i18n** | History API + zero-dependency typed PL/EN dictionary | Lightweight initial shell (`~41 kB` gzipped), zero router/i18n bloat |

---

## Engineering Highlights

Every major optimization was driven by real production testing against Free Tier quotas and mobile browsers:

| Bottleneck Encountered | Implemented Solution | Measured Outcome |
| :--- | :--- | :--- |
| **8-15 s voice turn latency** on sequential LLM -> TTS calls and Google Free Tier `503` spikes | Switched to `:streamGenerateContent?alt=sse` + `propertyOrdering`, parallel speculative Azure TTS, HTTP/2 connection pooling, `24 kbps` mono audio capture, `350 ms` fast retry, and automatic `gemini-3.1-flash-lite` failover with 90s primary cooldown | Voice turns dropped to **`1.1-2.0 s`** end-to-end with **`0-165 ms`** TTS wait time |
| **Cloudflare 100s timeout (HTTP 524)** & model overload during 80-page PDF imports | Background `202 Accepted` job queue + status polling, `PdfPig` text-first extraction (`PDFsharp` scan fallback), `6.5 s` RPM-safe pacing, incremental per-batch SQLite commits, and normalized title idempotent resume | `160` real study pages (`espanol-A1/A2.pdf`) imported into **`106` topics / `3,552` clean phrases**; re-upload resumes in `< 2 s` with 0 duplicates |
| **Silent / accidental mic clicks** polluting transcripts, TTS quota, and `WeakSpots` | Two-layer silence guard: client-side peak-RMS check (`0.03` threshold) + backend `no_speech` short-circuit skipping TTS and DB writes | Zero false error records and zero wasted TTS characters on empty clips |
| **Prompt-injection & uncached spam** on public `/guide` checker & TTS replay | Zero-cost length/gibberish pre-filter + `IMemoryCache` (24h absolute / 6h sliding) on both `/api/language/check` and `/api/tts/replay` + shared per-IP Demo quota | Repeated checks & audio replays respond in **`6-12 ms`** at zero API cost |
| **Unbounded SQLite growth** from public demo IP logs and old sessions | Background `DatabaseRetentionService` running every 24h to prune rows older than `14 days` while preserving `Topics` and `LearnerProfile` | Predictable disk footprint with zero manual maintenance |
| **Code & bundle hygiene** | Permanent `<AnalysisLevel>latest-recommended</AnalysisLevel>`, `[LoggerMessage]` source-generated logging, Tailwind v4 `@theme` single-source palette, `React.lazy` Owner/Guide splits, Brotli+Gzip, 5 HTTP security headers | **0 compiler/Rider/ESLint warnings**, **0 hardcoded hexes** in components, `100%` custom portaled tooltips |

---

## Tech Stack & Repository Layout

| Layer | Technologies |
| :--- | :--- |
| **Backend** | `.NET 11`, ASP.NET Core Minimal API, EF Core 11, SQLite (WAL), Polly v8, `PdfPig`, `PDFsharp` v6 Core |
| **Frontend** | React 19, TypeScript 5, Vite 8, Tailwind CSS v4, Lucide Icons, Web Audio API, MediaRecorder API |
| **AI & Speech** | Google Gemini API (`gemini-3.5-flash-lite` + `gemini-3.1-flash-lite` failover), Azure AI Speech REST (`es-ES-ElviraNeural`) |
| **Testing & CI/CD** | xUnit, `Microsoft.AspNetCore.Mvc.Testing`, GitHub Actions, multi-stage Docker, GHCR, Watchtower, Nginx + Cloudflare |

```text
habla/
├── backend/
│   ├── Configuration/      # Strongly-typed options (Gemini, AzureSpeech, Auth, Sandbox, DataProtection)
│   ├── Data/               # AppDbContext, EF Core Migrations, DemoSeeder (PL/EN), Entities
│   ├── Endpoints/          # Minimal API route groups (Auth, Topics, Roleplay, Drill, WeakSpots, Tts, Language)
│   ├── Models/             # Request/Response DTOs and deterministic Gemini JSON Schemas
│   ├── Services/           # GeminiService (SSE), AzureTtsService, SessionService, PdfIngestionService, QuotaService, DatabaseRetentionService
│   └── Program.cs          # DI, WAL pragmas, security headers, Brotli/Gzip, SPA fallback, CLI helpers
├── frontend/
│   ├── public/             # Mascot WebPs (6 states), audio/ambient.mp3, og-image.jpg, robots.txt, manifest
│   └── src/
│       ├── api/            # Typed fetch client, shared AudioPlayback, crossfade Web Audio SoundEngine
│       ├── components/     # MascotAvatar, VoiceRecorder, MissionCard, SmartCheckCard, StudioTooltip, StudioFooter, ...
│       ├── data/           # Curated bilingual A1-A2 visual grammar dataset (guideData.ts)
│       ├── hooks/          # useHasFinePointer, useResponseNudge (15s timer), useVoiceSessionAudio
│       ├── i18n/           # Zero-dependency PL/EN translation dictionary and context
│       └── pages/          # RoleplayPage, DrillPage, GuidePage (lazy), TopicsPage (lazy), WeakSpotsPage (lazy)
├── tests/
│   └── Habla.Api.Tests/    # 17 targeted integration & domain tests with isolated per-test SQLite + AI/TTS fakes
├── docs/screenshots/       # Visual showcase assets
├── .github/workflows/      # CI/CD: Release build + 17 tests + TS/ESLint/Vite build -> GHCR image push
├── Dockerfile              # 3-stage build (Node 22 -> .NET 11 SDK -> non-root ASP.NET 11 runtime + healthcheck)
├── docker-compose.yml      # Production single-container VPS definition (256 MB cap, Watchtower, web-proxy)
└── .env.example            # Complete environment variable reference
```

---

## Local Setup

### Prerequisites
- [.NET 11 SDK](https://dotnet.microsoft.com/)
- [Node.js 22+](https://nodejs.org/)
- Free API keys for [Google AI Studio (Gemini)](https://aistudio.google.com/) and [Azure AI Speech (F0 Free Tier)](https://portal.azure.com/)

### 1. Configure Environment

Copy `.env.example` to `.env` in the repository root:

```bash
cp .env.example .env
```

Generate a PBKDF2 password hash for your Owner Vault password using the built-in CLI helper:

```bash
dotnet run --project backend/Habla.Api.csproj -- --hash-password "your-strong-password"
```

Fill in `GEMINI__APIKEY`, `AZURESPEECH__KEY`, `AZURESPEECH__REGION` (default `germanywestcentral`), and `AUTH__OWNERPASSWORDHASH` inside `.env`.

> In `Development` outside Docker, `Program.cs` loads the root `.env` automatically while preserving local paths (`../data/habla.db` and `../data/keys`) from `appsettings.Development.json`.

### 2. Run Backend & Frontend

Terminal 1 - Backend API (`http://localhost:5000`):

```bash
dotnet run --project backend/Habla.Api.csproj
```

Terminal 2 - Frontend Vite dev server (`http://localhost:5173`, proxying `/api` to `:5000`):

```bash
cd frontend
npm ci
npm run dev
```

*(Optional)* Drop a custom background loop at `frontend/public/audio/ambient.mp3` to replace the built-in generative Web Audio ambient pad automatically.

---

## Production Deployment

Habla deploys as a single non-root container (`USER 1654`) built automatically by [`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml) on every push to `main` (plus a weekly Sunday rebuild to refresh base OS/runtime layers) and published to **`ghcr.io/zephir-x/habla:latest`**.

### VPS Quickstart (Docker Compose + Watchtower + Nginx)

```bash
# 1. Create external proxy network (once)
docker network create web-proxy

# 2. Prepare persistent SQLite & DataProtection volume for container user 1654
mkdir -p ./data/keys && sudo chown -R 1654:1654 ./data

# 3. Copy docker-compose.yml and your production .env, then start
docker compose pull && docker compose up -d
```

Example Nginx reverse-proxy block (behind Cloudflare):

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

The container runs a lightweight native `curl` HTTP health probe (`curl -fsS --max-time 4 -o /dev/null http://127.0.0.1:8080/health`, 60s interval) to avoid spawning a second `.NET` runtime during health checks, and uses `DOTNET_gcServer=0` to stay comfortably within its `256 MB` RAM budget.

---

## Testing & Quality Gates

Every push and pull request runs through the full validation pipeline before any Docker image is built:

```bash
# Backend Release build with strict latest-recommended analyzers (0 warnings)
dotnet build Habla.slnx -c Release

# 17 targeted integration & domain tests (isolated per-test SQLite + deterministic AI/TTS fakes)
dotnet test tests/Habla.Api.Tests/Habla.Api.Tests.csproj -c Release --no-build --verbosity normal

# Frontend type-check, ESLint, and production bundle verification
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

### Critical Test Suite Coverage (`tests/Habla.Api.Tests`)

- **Security & Routing (`SecurityAndRoutingTests`)** - `/health` + 5 HTTP security headers, `/sitemap.xml` public routes, structured `404 JSON` API barrier (preventing SPA HTML fallback on `/api/*`), malformed JSON `400` mapping without stack traces, and audio MIME parameter sanitization.
- **Auth & Vault Isolation (`AuthAndIsolationTests`)** - `401` rejection across all Owner endpoints, PBKDF2 login/cookie/logout lifecycle, private topic hiding + PL/EN Demo localization (with Polish-locked Owner Vault), and zero Sandbox writes to `Sessions`, `Messages`, and `WeakSpots`.
- **Quotas & 24h Caches (`QuotaAndLanguageCheckTests`)** - Zero-cost `/api/auth/me` inspection, per-IP daily turn cap (`429`) with IP isolation, zero-cost spam/length pre-filter, 24h normalized cache on `/api/language/check`, and 24h cache + daily character cap on `/api/tts/replay`.
- **Domain Rules & Retention (`DomainAndRetentionTests`)** - 2-consecutive-perfect `WeakSpot` mastery streak + mistake reset, `no_speech` short-circuit (zero TTS/WeakSpot impact), and 14-day automated SQLite pruning preserving fresh records and curriculum topics.

---

<div align="center">
  <sub>Built by <a href="https://github.com/zephir-x">zephir-x</a> · Live at <a href="https://habla.com.pl">habla.com.pl</a></sub>
</div>
