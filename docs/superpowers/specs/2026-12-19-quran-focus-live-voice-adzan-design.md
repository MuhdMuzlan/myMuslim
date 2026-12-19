# Design Spec: Al-Quran Focus, Live Voice Tracking, Hafazan, Tadarus Groups & Adzan Reminder

**Date:** 2026-12-19  
**Base Commit:** `173a181` (pulled from `origin/main`)  
**Status:** Draft (pending builder check & user approval)

---

## 1. Intent & Why

Refocus **myMuslim** from a broad general-purpose Muslim lifestyle dashboard (`myIbadah`, `myQuran`, `myCommunity`) into an **Al-Quran-first web application**.

Every screen and navigation entry should directly serve one of five pillars:
1. **Al-Quran reading** (with real-time live voice tracking)
2. **Hafazan** (memorization & revision enhanced with live voice tracking, progressive word reveal, and mistake detection)
3. **Tadarus group creation** (creating/joining groups, inviting members, and coordinating shared 30-juz reading)
4. **Prayer time display** (compact JAKIM e-Solat display as a quiet daily companion)
5. **Adzan reminder** (prayer-time alerts and playable Adzan audio)

Removing unrelated utilities eliminates clutter so the user lands directly on their Quran reading, memorization, and Tadarus circle without scrolling past unrelated widgets.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Make **Al-Quran** the primary landing experience on `/` and the primary focus of top-level navigation.
- Add **Live Voice Tracking** supporting:
  - **Live follow-along** in `/read`: highlights each Arabic word in real time as the user recites and auto-scrolls/advances across ayat.
  - **Mistake detection** in both `/read` and `/hafazan`: detects wrong or skipped words in real time and marks them inline so the reciter sees where they slipped.
  - **Live Hafazan recall** in `/hafazan`: hides the ayah text and progressively reveals matched words as the user recites accurately from memory, surfacing mistakes and feeding into the existing spaced-repetition rating flow.
- Keep and elevate **Tadarus group creation** (existing `features/family-circle` 30-juz circle + Surah Night).
- Keep a compact **Prayer time display** (JAKIM e-Solat zone picker, today's 6 times, next prayer countdown, and `/prayer-times` weekly table).
- Add **Adzan reminder** (per-prayer Adzan alert toggles, in-app automatic Adzan playback when a prayer time arrives while the app is open, playable Adzan preview/stop controls, and Web Push notification click-through to the Adzan banner).
- Cleanly remove all out-of-scope features, UI controls, routes, and dead imports without breaking existing account sync, offline Quran caching, or database compatibility.

### Non-Goals
- Phonetic / tajwid-rule acoustic grading (e.g., measuring exact ghunnah duration, qalqalah bounce, or madd length in milliseconds). Word-level recitation alignment and mismatch detection is the target for v1.
- Mandatory paid cloud AI credentials to run or test the app.
- Native iOS/Android background audio execution when the browser/PWA is completely closed (browsers restrict background audio; Web Push handles closed-app alerts).
- Rewriting Better Auth, PostgreSQL schema, or the JAKIM e-Solat API integration.

### Anti-Goals
- **Broken zero-config experience:** Voice tracking must work out of the box in supported browsers without forcing the user to create an API key first.
- **Audio collisions:** Reciter audio (`AudioHost`), Hafazan ayah playback (`Recite`), Adzan playback, and live microphone tracking must never play/record simultaneously over each other.
- **Data loss or DB crashes:** Removing UI features (Reminders, Fasting, Zakat, Events, etc.) must not crash existing users who still have legacy `localStorage` or PostgreSQL `personal` rows, nor break `db:migrate`.
- **Silent failure on unsupported browsers:** Browsers without `SpeechRecognition` (e.g. Firefox) must show a clear, actionable message rather than failing silently or hiding the feature unexpectedly.

---

## 3. Approaches Considered

| Approach | Summary | Tradeoffs |
|---|---|---|
| **Approach 1: Hybrid Voice Engine — Browser Speech First + Optional Cloud AI Upgrade *(Selected)*** | Build a shared Arabic Recitation Alignment engine (Uthmani normalization + sequential fuzzy word matching + mistake detection) fed by browser `SpeechRecognition` (`ar-SA`) by default, with a pluggable server route (`/api/recitation`) for optional cloud ASR upgrade when an API key is configured. | Works immediately with zero API keys or recurring cost in Chrome/Edge/Safari; upgrades cleanly to cross-browser / higher-accuracy cloud ASR later. Browser-only mode is word-level (not harakat/tajwid acoustic scoring) and needs a fallback on Firefox. |
| **Approach 2: Cloud AI-First Real-Time Voice** | Stream mic audio exclusively to a cloud real-time speech/multimodal model (Gemini Live / OpenAI Realtime) via ephemeral server tokens. | Highest accuracy across all browsers, but blocks usage until a paid API key & billing are set up, incurs per-minute streaming cost, and fails offline. |
| **Approach 3: On-Device Arabic Whisper (Browser WASM)** | Run a quantized Whisper Arabic model locally in the browser via WebAssembly/WebGPU. | Private and offline-capable with zero API cost, but requires a 100–300 MB download, runs in 2–3s chunks (poor live word-by-word feel), and strains mobile devices. |

**Decision:** User selected **Approach 1 (Hybrid)**.

---

## 4. Product Scope & Information Architecture

### 4.1 What Stays (User-Decided Core + Builder Calls Marked)
- **Home (`/`)** — redesigned around 3 focused sections (replacing `myIbadah` / `myQuran` / `myCommunity`):
  1. **Al-Quran (`#quran`)** *(top section — primary focus)*:
     - Compact **Prayer & Adzan bar** at the top of the page (current zone, next prayer + countdown, Adzan status/toggle button, quick expand or link to `#prayer` / `/prayer-times`) so prayer times are always glanceable without pushing Al-Quran below the fold. *(Our call: compact strip above Al-Quran + full prayer/Adzan card in `#prayer` so Al-Quran dominates above the fold.)*
     - **Continue reading** card (resume surah/ayah, jump directly to **Read**, **Live Recite**, **Mushaf**, **Audio**, or **Hafazan**).
     - **Hafazan & Daily Quran plan** card (reading + Hafazan recall daily targets — lesson target removed since `/learn` is removed; direct "Start Hafazan" CTA).
     - **Private 30-Juz Tadarus progress** (`features/tadarus/Tadarus.tsx`). *(Our call: kept alongside Quran reading since it is a core Quran completion tracker.)*
  2. **Tadarus Groups (`#tadarus`)**:
     - Elevated **Tadarus Group Creation & 30-Juz Circle** (`features/family-circle/Circle.tsx`), supporting group creation, single-use invite codes, member list, 30-juz reservation/handoff/completion, and Surah Night scheduling.
     - Relabeled copy from "myCommunity" / "Family circle" to **Tadarus Groups** (while keeping existing API routes `/api/circle` and `/api/surah-night` untouched for compatibility). *(Our call: keep existing API paths to avoid breaking account sync and database migrations.)*
  3. **Prayer Times & Adzan (`#prayer`)**:
     - Compact JAKIM e-Solat daily prayer times card (zone selector, Subuh/Syuruk/Zohor/Asar/Maghrib/Isyak, next prayer highlight, link to `/prayer-times` weekly timetable). *(Our call: keep prayer logging toggleable or lightweight inside the prayer card without cluttering it; remove Ramadan mode banner.)*
     - **Adzan Reminder panel** right alongside prayer times (enable/disable Adzan reminder, choose which of the 5 fard prayers trigger Adzan, Adzan audio source/volume, "Test Adzan" button, and browser Web Push reminder status).

- **Primary Navigation (`components/PrimaryHeader.tsx`)** *(Our call: 4 clean top-level links)*:
  1. **Quran** (`/#quran` / `/read`)
  2. **Hafazan** (`/hafazan`)
  3. **Tadarus** (`/#tadarus`)
  4. **Prayer** (`/#prayer` or `/prayer-times`)
  - Plus existing header utility controls: **Alert/Adzan bell** (`AlertButton`) and **Account** (`Account`).

- **Kept Quran Sub-Routes (`components/QuranApp.tsx`)**:
  - `/read` — Surah reader + **Live Voice Tracking (Follow-along + Mistake Detection)**
  - `/mushaf` — Mushaf page view *(Our call: kept as proposed; user did not ask to remove)*
  - `/audio` — Reciter audio library & offline surah packs *(Our call: kept as proposed)*
  - `/hafazan` — Guided Hafazan revision, Mutasyabihat compare, Progress map + **Live Voice Tracking (Hidden-text reveal + Mistake Detection)**
  - `/prayer-times` — Weekly JAKIM e-Solat timetable + Adzan reminder settings

### 4.2 What Gets Removed
- **Removed Home sections / widgets:**
  - `Reminders` (`features/reminders/`)
  - `Qibla` (`features/qibla/`)
  - `Tasbih` (`features/tasbih/`)
  - `Fasting` & Ramadan mode toggle (`features/fasting/`)
  - `Zakat` (`features/zakat/`)
  - `Islamic dates` popup (`features/islamic-dates/` — note: keep lightweight `hijri()` date formatter helper for the prayer/home date line, or inline it in `features/prayer-times/`!)
  - `Masjid Events` (`features/events/`, `app/api/events/`)
  - `Infak` (`features/infak/`)
  - `Today` mixed ibadah shortcut card (`features/today/` — Tadarus handoff alerts stay visible directly inside the Tadarus section and header badge)
- **Removed routes:**
  - `/learn` (`app/learn/`, `features/learn/`)
  - `/studio` (`app/studio/`, `features/studio/` — note: `features/hafazan/revision/Session.tsx` currently imports `LocalPractice` from `features/studio/LocalPractice` and `Meaning` from `features/family-hafazan/activities/Support`; move `Meaning` into `features/hafazan/` and keep a lean local recording fallback inside `features/hafazan/` so `/hafazan` has zero dangling imports! **Reciter word-by-word karaoke** previously on `/studio` is dropped in favor of Live Voice Tracking in `/read`, while keeping per-ayah reciter `Listen` in `/read` and full-surah playback in `/audio` *(Our call)*; remove studio links from `/read`, `/audio`, and `Continue`.)
  - `/family-hafazan` (`app/family-hafazan/`, `features/family-hafazan/`)
- **Cleanup of shared wiring:**
  - `features/notifications/Notifications.tsx`: remove guest-reminder review modal and `features/reminders/` imports; focus `AlertCenter` purely on **Adzan / Prayer reminders** and **Tadarus group reminders**.
  - `features/goals/DailyPlan.tsx` & `features/goals/model.ts`: remove `lessons` daily target from UI (keep backward-compatible parsing so existing saved goal objects don't crash).
  - `scripts/worker.mjs` & `scripts/schedule.mjs`: stop dispatching `event` and generic `goal`/reminder notifications if removed, while keeping `prayer` (Adzan) and `handoff`/`night` (Tadarus group) notifications active.
  - `public/sw.js`: update `SHELL` to `["/", "/read", "/mushaf", "/audio", "/hafazan", "/prayer-times", ...]` (removing `/studio` and `/family-hafazan`), bump `CACHE` version to `myMuslim-v23`, and update `prayer` notification click target to open `/?adzan=1#prayer`.

---

## 5. Detailed Design of New Features

### 5.1 Live Voice Tracking, Mistake Detection & Hafazan Integration (`features/voice/`)

#### A. Arabic Recitation Normalization & Alignment Engine (`features/voice/align.ts`) — Pure TypeScript, Fully Unit-Tested
- **Input:**
  - Target word list from the loaded `Chapter`/`Verse` (`Verse.words: { position: number; text: string }[]` from `lib/quran.ts`).
  - Rolling transcript stream (`finalText` + `interimText`) from the active speech provider.
- **Arabic Normalization (`normalizeArabic`):**
  - Strip all Uthmani diacritics/tashkeel (`\u064B-\u065F`, `\u0670` superscript alef handled carefully, `\u06D6-\u06ED` Quranic pause/tajwid marks, tatweel `\u0640`).
  - Normalize letter variants: `أ إ آ ٱ` → `ا`, `ى` → `ي`, `ة` → `ه`, `ؤ` → `و`, `ئ` → `ي`.
  - Strip non-Arabic punctuation and collapse whitespace.
  - Handle common Uthmani-vs-Imlaei spelling differences (e.g. `الصلوة` / `الصلاة`, `الرحمن` / `الرحمان`, `السموات` / `السماوات`, `هؤلاء` / `هاؤلاء`) via a small normalization map + fuzzy edit distance.
- **Word Similarity & Sequential Alignment (`alignRecitation`):**
  - Maintain a sliding cursor `cursor` over target words (lookahead window of up to 4 words to recover smoothly if the user skips a word or ASR drops a short particle like `و` or `في`).
  - Each target word has a state:
    - `pending` — not yet recited
    - `active` — current word expected/being spoken
    - `matched` — spoken accurately (exact normalized match or normalized Levenshtein similarity ≥ threshold, e.g. ≥ 0.72 for words ≥ 4 chars, stricter for short 1–3 char words)
    - `skipped` — user clearly matched a word 1–3 positions ahead, leaving intermediate word(s) skipped
    - `mistake` — user spoke an Arabic word at the current position that does not match the expected word (nor lookahead words) once finalized or after holding past an interim mismatch window; stores the spoken word for subtle tooltip/feedback
  - **Mistake recovery:** If the user pauses and re-recites a skipped/mistake word correctly, the engine upgrades that word to `corrected` (or `matched`) so the user can fix mistakes naturally without restarting the whole ayah!
  - **Auto-advance:** When the final word of an ayah is matched (or matched within 1 word of end and user begins the next ayah), emit an `ayahCompleted` event so `/read` smoothly scrolls and advances to the next ayah, and `/hafazan` triggers ayah completion review.

#### B. Pluggable Speech Provider Layer (`features/voice/provider.ts`, `features/voice/useLiveRecitation.ts`)
- **Provider interface:**
  ```ts
  export type VoiceProviderMode = "browser" | "cloud";
  export type TranscriptEvent = {
    finalWords: string[];
    interimWords: string[];
  };
  ```
- **Default Provider: Browser `SpeechRecognition` (`ar-SA`)**
  - Uses `window.SpeechRecognition || window.webkitSpeechRecognition`.
  - Configured with `lang = "ar-SA"`, `continuous = true`, `interimResults = true`.
  - Auto-restarts transparently on browser silence timeouts while the user's tracking session is active (with backoff/guard against infinite error loops on permission denial).
  - Handles mic permission errors (`not-allowed`), network errors, and unsupported browser states cleanly with human-readable UI notices.
- **Optional Cloud ASR Provider (`app/api/recitation/route.ts`)** *(Our call for Approach 1 hybrid architecture)*:
  - Exposes `GET /api/recitation` returning `{ cloudAvailable: boolean, provider?: "openai" | "gemini" }` so the client knows whether a cloud key (`OPENAI_API_KEY` or `GEMINI_API_KEY`) is configured in `.env.local`.
  - Exposes `POST /api/recitation` accepting short standalone recorded audio chunks (`multipart/form-data` audio blob, max 2 MB / 30s, plus expected surah/ayah context) when `mode === "cloud"` and returning normalized Arabic transcription JSON `{ text: string }`.
  - **Auth & abuse protection** *(Our call)*: `POST /api/recitation` requires a signed-in Better Auth session (origin-checked via `server/http.ts` patterns) plus a per-user rate limit (e.g. max 30 chunk requests per minute) so a configured paid API key cannot be abused by unauthenticated traffic. Guests still get full zero-cost live voice tracking via Browser Speech Recognition.
  - **Cloud capture cadence** *(Our call)*: In cloud mode, the client captures standalone rotating 3-second audio segments (and a final flush on stop) and feeds each returned transcript into `alignRecitation` with overlap deduplication — giving near-real-time follow-along & mistake checking over plain HTTP without requiring WebSocket infrastructure.
  - When no cloud key is set, `POST /api/recitation` returns `501` cleanly and the UI runs seamlessly on Browser Speech without showing broken controls.
  - Add optional `OPENAI_API_KEY=` and `GEMINI_API_KEY=` comments to `.env.example`.
- **Audio Coordination:**
  - Starting live voice tracking automatically pauses `AudioHost` (reciter playback) and stops any active Adzan audio via a shared custom window event / callback so mic capture never hears app playback.

#### C. Integration in Al-Quran Reader (`/read` — `features/reader/ReaderView.tsx`)
- Add a dedicated **Live Recite** toggle button in the reader toolbar (mic icon + live status pill: *Listening · Surah X:Y*).
- When active:
  - Renders each Arabic word inside the active ayah (and following ayat in continuous mode) with live visual states:
    - **Matched**: calm emerald highlight / filled text
    - **Active / Next expected**: subtle golden underline / pulse
    - **Mistake / Skipped**: warm amber/coral underline with a compact live feedback strip showing what was heard vs expected, plus a "Reset ayah" or "Ignore & continue" button
  - Auto-scrolls smoothly as the user moves from ayah to ayah and updates the saved reading position.
  - Marks completed ayat as read in `DailyPlan` automatically (matching existing `markRead` behavior).
  - Displays a live accuracy summary chip (e.g. `12/14 words · 1 mistake`) while active and a concise summary when stopped.

#### D. Integration in Hafazan (`/hafazan` — `features/hafazan/revision/Session.tsx`)
- Upgrade the **Recall** stage (Stage 2: *Hide and recall*) with **Live Hafazan Mode**:
  - The ayah text starts **hidden** (blank word slots / placeholders showing word count, matching the ayah's RTL flow).
  - User taps **Start live recall** (mic icon) and recites from memory:
    - **Correctly recited words reveal themselves immediately in real time** (emerald tint).
    - **Skipped words** appear as subtle flagged blanks (or hint-revealable gaps).
    - **Wrong words** trigger a gentle inline amber indicator ("Check word N — heard: …") without spoiling the rest of the ayah; user can retry that word or tap **Peek word** for a single-word hint.
  - When the user finishes the ayah (or stops mic), transitions cleanly to Stage 3 (**Review**) showing the full ayah color-coded by matched / corrected / mistake / skipped words and suggesting the matching spaced-repetition rating (`Remembered` if 0 mistakes & 0 hints, `With help` if hints or corrected mistakes were used, `Try again` if significant mistakes remain — user still confirms the rating).
  - Keeps existing **Manual recall** (First word / Next word / Reveal ayah) and **Local recording** fallback intact for browsers without speech recognition or users who prefer silent self-check.

---

### 5.2 Prayer Time Display & Adzan Reminder (`features/prayer-times/` & `features/adzan/`)

#### A. Prayer Time Display
- Keep existing JAKIM e-Solat zone selector (`features/prayer-times/places.ts`, `zones.json`, `/api/prayer-times`) and Malaysia time (`Asia/Kuala_Lumpur`) schedule engine (`features/prayer-times/schedule.ts`).
- **Home top compact strip**: Shows current area/zone, next prayer name & time, live countdown (e.g. *Asar in 42m*), and a 1-tap Adzan bell/mute indicator. If no zone is selected yet, shows a concise "Choose prayer area" trigger.
- **Home `#prayer` card & `/prayer-times` page**: Shows all 6 daily times (Subuh, Syuruk, Zohor, Asar, Maghrib, Isyak), highlights the current/next prayer, links to weekly timetable (`/prayer-times`), and houses the Adzan reminder settings.

#### B. Adzan Reminder & Audio (`features/adzan/`)
- **Preferences** (persisted via `useSaved("adzan", ...)` so it syncs with user accounts and stays in `localStorage` for guests):
  - `enabled: boolean` (master Adzan audio reminder toggle)
  - `prayers: { subuh: boolean; zohor: boolean; asar: boolean; maghrib: boolean; isyak: boolean }` (defaults to all 5 fard prayers `true`; Syuruk excluded from Adzan)
  - `leadMinutes: 0 | 5 | 10` (0 = exact prayer time, or optional pre-Adzan chime reminder) *(Our call: default `0` for exact Adzan time, with optional 5/10 min pre-reminder)*
  - `sound: "makkah" | "madinah" | "chime"` *(Our call: include a curated online/cacheable Adzan audio stream + a guaranteed offline Web Audio API gentle harmonic chime fallback so Test Adzan and offline triggers NEVER silently fail!)*
  - `volume: number` (0.2 to 1.0, default 0.8)
- **In-App Adzan Scheduler (`AdzanHost.tsx`, mounted inside `QuranApp.tsx` / `layout.tsx`)**:
  - Checks Malaysia time every 10 seconds against the active zone's prayer schedule.
  - Deduplicates per `date + prayerName` in `sessionStorage`/`localStorage` so each prayer triggers Adzan at most once.
  - Respects user quiet hours if configured in `AlertCenter`.
  - When a prayer time hits (or when opened via `/?adzan=1` from a Web Push notification):
    - Pauses any playing Quran audio (`AudioHost`) and live mic session.
    - Displays a prominent, dismissible **Adzan Banner / Modal** ("Waktu Asar · 4:32 PM · Shah Alam") with **Stop Adzan** and **Mute today** controls.
    - Attempts to play the chosen Adzan audio; if browser autoplay policy blocks sound before user interaction, displays a clear **"Play Adzan"** button right on the banner.
- **Background Web Push Integration** *(Our call: unify `myMuslim:adzan` preferences with server-side Web Push)*:
  - Reuses the existing `AlertCenter` + `/api/notifications` + `scripts/worker.mjs` prayer notification pipeline so signed-in users with notifications enabled still receive OS-level Adzan reminders even when the tab is closed.
  - **Single source of truth for prayer selection & lead time:** `AlertCenter`'s `prayers` checkbox remains the **per-device Web Push opt-in** (whether this device receives background push notifications), while `myMuslim:adzan` (`prayers.subuh..isyak` and `leadMinutes: 0 | 5 | 10`) governs **which prayers fire and when** for both in-app Adzan audio and server-side Web Push. `scripts/worker.mjs` adds `'myMuslim:adzan'` to its `personal` SQL query and `scripts/schedule.mjs` respects per-prayer toggles and lead time (falling back to all 5 fard prayers at `0` lead if unset).
  - **Push payload & click-through:** `worker.mjs` sends `{ kind: "prayer", prayer, time, tag }` in the Web Push payload. `public/sw.js` displays `"Waktu <Prayer> (<time>) — tap to open Adzan."` (or `"<Prayer> in <lead> min"` for lead alerts) and opens `/?adzan=1&prayer=<Prayer>&time=<time>#prayer` on notification click so the Adzan banner always shows the exact prayer that triggered it.

---

### 5.3 Tadarus Group Creation (`features/family-circle/`)
- Keep the full proven backend and UI of `features/family-circle/` (`Circle.tsx`, `/api/circle`, `/api/surah-night`, `server/db.ts`):
  - Create a named Tadarus group
  - Generate labelled, single-use 24-hour invite codes (with copy button & revoke control)
  - Join an existing group via invite code
  - Reserve, read (`/read?juz=N`), hand off (with optional next-ayah checkpoint), and mark complete across all 30 Juz, plus cycle resets and Surah Night scheduling
- Update section heading, empty-state copy, and navigation links so it reads naturally as **Tadarus Groups** (not buried under "myCommunity").
- Keep guest experience clear: if not signed in, explain that Tadarus group creation & live sync uses a free account and provide a direct **Sign in / Create account to start a Tadarus group** button opening the existing `Account` dialog.

---

## 6. Technical Constraints & Compatibility

- **Framework:** Next.js `16.5.1` (App Router, Turbopack), React `19.2.9`, TypeScript `5.7.2`. Follow `node_modules/next/dist/docs/` conventions per `AGENTS.md`.
- **Fonts & Styling:** Keep existing Fontsource fonts (`Amiri Quran`, `Lora`, `Plus Jakarta Sans`) and existing design token palette (`#f5f7f3` / `#0b1714` light & dark themes, CSS Modules + `home.css`).
- **Database & Auth:** No breaking PostgreSQL schema drops required — existing `personal`, `subscriptions`, `circles`, `members`, `juz_reservations`, `surah_nights` tables remain intact so existing deployments migrate cleanly without data loss.
- **Verification:** Must pass `npm run typecheck`, `npm run build`, and `npm test` (with updated tests covering Arabic alignment, mistake detection, Adzan scheduling, and the refocused routes/UI).

---

## 7. What's Left to the Builder

- Exact CSS styling, responsive breakpoints, and animation polish for the live word-tracking states (matched / active / mistake / skipped / hidden-slot reveal) and compact Home prayer/Adzan strip.
- Exact fuzzy-matching thresholds and Uthmani-to-Imlaei word equivalence table inside `features/voice/align.ts` (backed by unit tests covering Al-Fatihah, Al-Ikhlas, Al-Mulk, and common Uthmani spellings).
- Exact audio asset hosting/source selection for Makkah/Madinah Adzan clips (must use reliable CORS-safe HTTPS audio with automatic fallback to synthesized Web Audio chime if offline or blocked).
- Exact file deletion vs archiving order when removing out-of-scope features, ensuring zero broken imports, clean `sw.js` cache bump, and passing test suite.
