# Al-Quran Focus, Live Voice Tracking, Hafazan, Tadarus Groups & Adzan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refocus myMuslim into an Al-Quran-first web app featuring live voice tracking with real-time follow-along & mistake detection in `/read` and `/hafazan`, elevated Tadarus groups, compact JAKIM prayer times, and an in-app + Web Push Adzan reminder system, while cleanly removing out-of-scope lifestyle/community features.

**Architecture:** Build a pure-TypeScript Arabic Uthmani recitation alignment engine (`features/voice/align.ts`) driven by a hybrid speech hook (`features/voice/useLiveRecitation.ts`) defaulting to browser `SpeechRecognition` (`ar-SA`) with an optional signed-in `/api/recitation` cloud ASR upgrade. Pair it with a global audio-focus bus (`features/voice/audioFocus.ts`) and an `AdzanHost` scheduler (`features/adzan/`) that unifies `myMuslim:adzan` preferences across in-app Adzan playback and server-side Web Push (`scripts/worker.mjs`, `scripts/schedule.mjs`, `public/sw.js`). Reshape `/` and `PrimaryHeader` around Quran, Hafazan, Tadarus, and Prayer & Adzan, and delete all out-of-scope routes and feature directories without breaking existing PostgreSQL tables or account sync schemas.

**Tech Stack:** Next.js 16.5.1 (App Router, Turbopack), React 19.2.9, TypeScript 5.7.2, CSS Modules, Zod 4, PostgreSQL (`pg`), Better Auth, Web Push (`web-push`), Node built-in test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-19-quran-focus-live-voice-adzan-design.md`

## Global Constraints

- Base on commit `173a181` (already pulled on `main`); keep Next.js `16.5.1`, React `19.2.9`, TypeScript `5.7.2`, and existing Fontsource fonts (`Amiri Quran`, `Lora`, `Plus Jakarta Sans`) and design tokens (`#f5f7f3` / `#0b1714`).
- Zero required external AI API keys: live voice tracking MUST work out of the box via browser `SpeechRecognition` (`ar-SA`) with graceful messaging on unsupported browsers.
- Zero audio collisions: starting live voice tracking, Adzan audio, or Quran reciter playback must pause/stop the other two.
- Backward-compatible storage & DB: keep all legacy `app/api/account/route.ts` Zod schemas and PostgreSQL tables intact so existing accounts never break on sync/export/migration.
- Verification gate: `npm run typecheck`, `npm run build`, and `node --test` (unit + updated smoke tests) must all pass cleanly.

## Review Focus

1. **Uthmani vs Imlaei Arabic & short particles in speech transcripts:** Browser ASR returns Imlaei spellings (`الرحمان`, `الصلاة`, `السموات`, `هؤلاء`) without tashkeel while `lib/quran.ts` supplies Uthmani (`ٱلرَّحْمَـٰنِ`, `ٱلصَّلَوٰةَ`, `ٱلسَّمَـٰوَٰتِ`); alignment must normalize these without false-positive mistakes, and short 1–3 char words (`في`, `من`, `لا`) must not falsely match unrelated short words.
2. **Duplicate/overlapping transcripts from interim + final or rotating cloud chunks:** Browser `SpeechRecognition` restarts and 3-second cloud chunks can repeat trailing words; alignment must deduplicate boundary overlaps so the cursor does not mark repeated words as mistakes or jump ahead.
3. **Midnight rollover, quiet hours, and Syuruk exclusion in Adzan scheduling:** Syuruk must never trigger Adzan audio or push; quiet hours spanning midnight (e.g. `22:00`–`05:00`) must suppress Adzan and push; a `5`/`10` minute lead time must not crash or miscalculate across hour boundaries (e.g. `06:02` minus `5` min = `05:57`).
4. **Dangling imports after deleting `/studio`, `/family-hafazan`, `/learn`, and `features/reminders`:** `Session.tsx` currently imports `Meaning` from `features/family-hafazan` and `LocalPractice` from `features/studio`; `Notifications.tsx` imports `Review` and `guestReminders` from `features/reminders`; `Prayer.tsx` and `app/prayer-times/page.tsx` import `hijri` from `features/islamic-dates`. All must be relocated or decoupled before deletion.
5. **Browser autoplay policy & offline Adzan playback:** If `audio.play()` throws `NotAllowedError` or the remote Adzan audio fails offline, `AdzanHost` must surface the Adzan banner with a clickable `Play Adzan` button and fall back cleanly to a synthesized Web Audio API chime instead of unhandled promise rejections.

---

### Task 1: Arabic Recitation Normalization & Alignment Engine

**Files:**
- Create: `features/voice/align.ts`
- Test: `tests/voice-align.mjs`

**Interfaces:**
- Consumes: `Verse["words"]` (`{ position: number; text: string }[]`) from `lib/quran.ts`
- Produces in `features/voice/align.ts`:
  - `export type WordStatus = "pending" | "active" | "matched" | "corrected" | "skipped" | "mistake";`
  - `export type AlignedWord = { position: number; text: string; status: WordStatus; spoken?: string };`
  - `export type AlignmentState = { cursor: number; words: AlignedWord[]; mistakes: number; matched: number; completed: boolean; lastMistake?: { position: number; expected: string; spoken: string } };`
  - `export function normalizeArabic(input: string): string`
  - `export function tokenizeArabic(input: string): string[]`
  - `export function wordSimilarity(a: string, b: string): number`
  - `export function dedupeOverlap(previous: string[], incoming: string[], maxWindow?: number): string[]`
  - `export function createAlignment(words: { position: number; text: string }[]): AlignmentState`
  - `export function applySpokenWords(state: AlignmentState, finalWords: string[], interimWords?: string[]): AlignmentState`

- [ ] **Step 1: Write the failing test in `tests/voice-align.mjs`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeArabic,
  tokenizeArabic,
  wordSimilarity,
  dedupeOverlap,
  createAlignment,
  applySpokenWords,
} from "../features/voice/align.ts";

const fatihah1 = [
  { position: 1, text: "بِسْمِ" },
  { position: 2, text: "ٱللَّهِ" },
  { position: 3, text: "ٱلرَّحْمَـٰنِ" },
  { position: 4, text: "ٱلرَّحِيمِ" },
];

test("normalizeArabic strips tashkeel and maps Uthmani variants to Imlaei", () => {
  assert.equal(normalizeArabic("ٱلرَّحْمَـٰنِ"), normalizeArabic("الرحمان"));
  assert.equal(normalizeArabic("ٱلصَّلَوٰةَ"), normalizeArabic("الصلاة"));
  assert.equal(normalizeArabic("ٱلسَّمَـٰوَٰتِ"), normalizeArabic("السماوات"));
  assert.equal(normalizeArabic("مَـٰلِكِ"), normalizeArabic("مالك"));
  assert.equal(normalizeArabic("بِسْمِ"), "بسم");
});

test("short words do not falsely match unrelated short words", () => {
  assert.ok(wordSimilarity("في", "من") < 0.5);
  assert.ok(wordSimilarity("لا", "ما") < 0.6);
  assert.equal(wordSimilarity("الله", "الله"), 1);
});

test("applySpokenWords tracks exact follow-along and marks completed", () => {
  const s0 = createAlignment(fatihah1);
  assert.equal(s0.words[0].status, "active");
  const s1 = applySpokenWords(s0, ["بسم", "الله"]);
  assert.equal(s1.cursor, 2);
  assert.equal(s1.words[0].status, "matched");
  assert.equal(s1.words[1].status, "matched");
  assert.equal(s1.words[2].status, "active");
  const s2 = applySpokenWords(s1, ["الرحمان", "الرحيم"]);
  assert.equal(s2.completed, true);
  assert.equal(s2.mistakes, 0);
  assert.equal(s2.matched, 4);
});

test("applySpokenWords flags skipped words and mistakes, and allows recovery", () => {
  const s0 = createAlignment(fatihah1);
  const s1 = applySpokenWords(s0, ["بسم", "الرحمن"]);
  assert.equal(s1.words[1].status, "skipped");
  assert.equal(s1.words[2].status, "matched");
  assert.equal(s1.mistakes, 1);

  const m0 = createAlignment(fatihah1);
  const m1 = applySpokenWords(m0, ["بسم", "العالمين"]);
  assert.equal(m1.words[1].status, "mistake");
  assert.equal(m1.lastMistake?.spoken, "العالمين");
  const m2 = applySpokenWords(m1, ["الله"]);
  assert.equal(m2.words[1].status, "corrected");
  assert.equal(m2.cursor, 2);
});

test("dedupeOverlap removes repeated boundary tokens from chunk restarts", () => {
  assert.deepEqual(
    dedupeOverlap(["بسم", "الله", "الرحمن"], ["الله", "الرحمن", "الرحيم"]),
    ["الرحيم"],
  );
  assert.deepEqual(dedupeOverlap(["بسم"], ["الله"]), ["الله"]);
  assert.deepEqual(tokenizeArabic("123 hello بِسْمِ ٱللَّهِ!"), ["بسم", "الله"]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/voice-align.mjs`
Expected: FAIL with module not found for `features/voice/align.ts`.

- [ ] **Step 3: Implement `features/voice/align.ts`**

Implement `normalizeArabic` (strip `\u064B-\u065F`, `\u06D6-\u06ED`, `\u0640`, map `أ إ آ ٱ` → `ا`, `ى` → `ي`, `ة` → `ه`, `ؤ` → `و`, `ئ` → `ي`, normalize dagger alif `\u0670` and canonical Uthmani stems such as `الرحمن`/`الرحمان`, `الصلوه`/`الصلاه`, `السموت`/`السماوات`, `مالك`/`ملك`, `هولاء`/`هاولاء`), `tokenizeArabic`, Levenshtein `wordSimilarity` (strict exact/near-exact threshold `>= 0.85` for lengths `<= 3`, `>= 0.72` for lengths `>= 4`), `dedupeOverlap` (suffix-prefix overlap up to `maxWindow = 5`), `createAlignment`, and pure immutable `applySpokenWords` (lookahead up to 3 words to classify `skipped`, mark finalized mismatch as `mistake` with `lastMistake`, allow retry to upgrade `mistake`/`skipped` → `corrected`, and advance interim preview without permanently locking mistakes until finalized).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/voice-align.mjs`
Expected: PASS (all 5 tests pass).

- [ ] **Step 5: Commit**

```bash
git add features/voice/align.ts tests/voice-align.mjs
git commit -m "feat(voice): add Arabic recitation normalization and alignment engine"
```

---

### Task 2: Audio Focus Bus, Hybrid Live Voice Hook & Optional Cloud ASR Endpoint

**Files:**
- Create: `features/voice/audioFocus.ts`
- Create: `features/voice/useLiveRecitation.ts`
- Create: `app/api/recitation/route.ts`
- Modify: `features/audio/AudioHost.tsx`
- Modify: `.env.example`
- Test: `tests/voice-api.mjs`

**Interfaces:**
- Consumes: `AlignmentState`, `createAlignment`, `applySpokenWords`, `tokenizeArabic`, `dedupeOverlap` from `features/voice/align.ts`; `session`, `json`, `error` from `server/http.ts`
- Produces:
  - `features/voice/audioFocus.ts`:
    - `export type AudioOwner = "voice" | "adzan" | "reciter";`
    - `export function claimAudioFocus(owner: AudioOwner): void` (pauses all `<audio>` elements when `owner !== "reciter"` and dispatches `mymuslim:audio-focus`)
    - `export function onAudioFocus(owner: AudioOwner, onYield: () => void): () => void`
  - `features/voice/useLiveRecitation.ts`:
    - `export type VoiceStatus = "idle" | "listening" | "unsupported" | "denied" | "error";`
    - `export type VoiceEngineMode = "browser" | "cloud";`
    - `export function useLiveRecitation(opts: { words: { position: number; text: string }[]; ayahKey: string; onComplete?: (summary: { matched: number; mistakes: number; total: number }) => void }): { status: VoiceStatus; mode: VoiceEngineMode; cloudAvailable: boolean; setMode: (m: VoiceEngineMode) => void; state: AlignmentState; notice: string; start: () => void; stop: () => void; reset: () => void; skipCurrent: () => void; }`
  - `app/api/recitation/route.ts`:
    - `export const maxBytes = 2 * 1024 * 1024;`
    - `export function detectCloudProvider(env?: Record<string, string | undefined>): "openai" | "gemini" | null`
    - `export function allowRecitationRequest(userId: string, now?: number, limit?: number): boolean`
    - `export async function GET(): Promise<Response>`
    - `export async function POST(request: Request): Promise<Response>`

- [ ] **Step 1: Write the failing test in `tests/voice-api.mjs`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import {
  detectCloudProvider,
  allowRecitationRequest,
} from "../features/voice/cloud.ts";

test("detectCloudProvider prefers OPENAI_API_KEY, then GEMINI_API_KEY, else null", () => {
  assert.equal(detectCloudProvider({}), null);
  assert.equal(detectCloudProvider({ GEMINI_API_KEY: "gem" }), "gemini");
  assert.equal(
    detectCloudProvider({ OPENAI_API_KEY: "oa", GEMINI_API_KEY: "gem" }),
    "openai",
  );
});

test("allowRecitationRequest enforces per-user rolling 60s window limit", () => {
  const uid = "user-rate-test";
  const t0 = 1_700_000_000_000;
  for (let i = 0; i < 30; i++) {
    assert.equal(allowRecitationRequest(uid, t0 + i * 100, 30), true);
  }
  assert.equal(allowRecitationRequest(uid, t0 + 5000, 30), false);
  assert.equal(allowRecitationRequest(uid, t0 + 61_000, 30), true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/voice-api.mjs`
Expected: FAIL with module not found for `features/voice/cloud.ts`.

- [ ] **Step 3: Implement `features/voice/cloud.ts`, `features/voice/audioFocus.ts`, `app/api/recitation/route.ts`, `features/voice/useLiveRecitation.ts`, update `features/audio/AudioHost.tsx` and `.env.example`**

- `features/voice/cloud.ts`: pure helper with `detectCloudProvider`, `allowRecitationRequest` (in-memory sliding 60s Map per userId, limit 30/min), and `MAX_AUDIO_BYTES = 2 * 1024 * 1024`.
- `app/api/recitation/route.ts`:
  - `GET` returns `{ cloudAvailable: Boolean(provider), provider }`.
  - `POST` verifies `provider` (returns `501` if none), verifies origin against `BETTER_AUTH_URL` when set, requires signed-in Better Auth `session(request)` (`401` if guest), enforces `allowRecitationRequest(user.id)` (`429` if exceeded), parses `multipart/form-data` with `audio` Blob `<= MAX_AUDIO_BYTES` (`413` if larger) and optional `prompt` (expected Arabic ayah text to bias Whisper/Gemini), and calls OpenAI `/v1/audio/transcriptions` (`whisper-1`, `language: "ar"`) or Gemini `generateContent` (`gemini-2.5-flash` inline audio asking for verbatim Arabic transcript only), returning `{ text }`.
- `features/voice/audioFocus.ts`: dispatches `mymuslim:audio-focus` and pauses `<audio>` elements when `voice` or `adzan` claims focus. Update `features/audio/AudioHost.tsx` so `<audio>` play events also notify `mymuslim:audio-focus` with `{ owner: "reciter" }`.
- `features/voice/useLiveRecitation.ts`:
  - Queries `GET /api/recitation` once on mount to know `cloudAvailable`.
  - In `"browser"` mode: starts `SpeechRecognition` (`lang = "ar-SA"`, `continuous = true`, `interimResults = true`), auto-restarts on `onend` while active (with max 3 rapid restarts guard), maps `not-allowed` → `denied`, missing API → `unsupported` with clear message (`"Live voice tracking needs Chrome, Edge, or Safari (or sign in with cloud transcription enabled)."`).
  - In `"cloud"` mode: captures audio via `getUserMedia` + rotating 3-second standalone `MediaRecorder` segments (and flushes on `stop`), posts each chunk to `POST /api/recitation`, deduplicates boundary overlap via `dedupeOverlap`, and feeds `applySpokenWords`.
  - Resets cleanly when `ayahKey` changes, fires `onComplete` once when `state.completed` flips true, and yields immediately on `onAudioFocus("voice", stop)`.
- `.env.example`: document optional `OPENAI_API_KEY=` and `GEMINI_API_KEY=` comments.

- [ ] **Step 4: Run test and typecheck**

Run: `node --test tests/voice-api.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add features/voice/cloud.ts features/voice/audioFocus.ts features/voice/useLiveRecitation.ts app/api/recitation/route.ts features/audio/AudioHost.tsx .env.example tests/voice-api.mjs
git commit -m "feat(voice): add audio focus bus, live recitation hook and optional cloud ASR endpoint"
```

---

### Task 3: Adzan Reminder Model, Audio Player, Host, Settings & Unified Web Push

**Files:**
- Create: `features/adzan/model.ts`
- Create: `features/adzan/player.ts`
- Create: `features/adzan/AdzanHost.tsx`
- Create: `features/adzan/AdzanPanel.tsx`
- Create: `features/adzan/Adzan.module.css`
- Modify: `app/api/account/route.ts` (register `"myMuslim:adzan"` schema)
- Modify: `scripts/schedule.mjs` (respect `record.adzan` prayer toggles & lead time; return structured prayer metadata)
- Modify: `scripts/worker.mjs` (include `'myMuslim:adzan'` in `personal` query; send `{ kind, prayer, time, lead, tag }`)
- Modify: `public/sw.js` (update `SHELL`, bump `CACHE` to `myMuslim-v23`, display prayer name/time and open `/?adzan=1&prayer=...&time=...#prayer`)
- Test: `tests/adzan.mjs`
- Modify: `tests/schedule.mjs`

**Interfaces:**
- Consumes: `usePrayer`, `Day`, `names` from `features/prayer-times/`; `useAlerts` from `features/notifications/Notifications.tsx`; `useSaved` from `features/useSaved.ts`; `claimAudioFocus`, `onAudioFocus` from `features/voice/audioFocus.ts`
- Produces:
  - `features/adzan/model.ts`:
    - `export type PrayerKey = "subuh" | "zohor" | "asar" | "maghrib" | "isyak";`
    - `export type AdzanSound = "makkah" | "madinah" | "chime";`
    - `export type AdzanSettings = { enabled: boolean; prayers: Record<PrayerKey, boolean>; leadMinutes: 0 | 5 | 10; sound: AdzanSound; volume: number };`
    - `export const DEFAULT_ADZAN: AdzanSettings;`
    - `export const ADZAN_PRAYER_INDEX: Record<PrayerKey, number>;` (maps `subuh:0, zohor:2, asar:3, maghrib:4, isyak:5` — Syuruk `1` excluded)
    - `export function subtractMinutes(hhmm: string, minutes: number): string`
    - `export function normalizeAdzan(raw: unknown): AdzanSettings`
    - `export function matchAdzanTrigger(settings: AdzanSettings, days: { date: string; times: string[] }[], date: string, time: string, quiet?: (t: string) => boolean): { key: string; prayer: string; prayerKey: PrayerKey; prayerTime: string; leadMinutes: number } | null`
  - `features/adzan/AdzanHost.tsx`:
    - `export function AdzanHost({ children }: { children: React.ReactNode })`
    - `export function useAdzan(): { settings: AdzanSettings; save: (next: AdzanSettings) => void; active: ActiveAdzan | null; playing: boolean; autoplayBlocked: boolean; testPlay: () => void; playActive: () => void; stop: () => void; muteToday: () => void }`
  - `features/adzan/AdzanPanel.tsx`:
    - `export function AdzanPanel()`

- [ ] **Step 1: Write the failing tests in `tests/adzan.mjs`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ADZAN,
  subtractMinutes,
  matchAdzanTrigger,
} from "../features/adzan/model.ts";

const sampleDays = [
  {
    date: "2026-12-19",
    times: ["05:55", "07:08", "13:12", "16:33", "19:08", "20:22"],
  },
];

test("subtractMinutes crosses hour and midnight boundaries safely", () => {
  assert.equal(subtractMinutes("06:02", 5), "05:57");
  assert.equal(subtractMinutes("13:00", 10), "12:50");
  assert.equal(subtractMinutes("00:03", 5), "23:58");
});

test("matchAdzanTrigger excludes Syuruk and respects per-prayer toggles, lead time and quiet hours", () => {
  assert.equal(
    matchAdzanTrigger(DEFAULT_ADZAN, sampleDays, "2026-12-19", "07:08"),
    null,
  );
  const exact = matchAdzanTrigger(
    DEFAULT_ADZAN,
    sampleDays,
    "2026-12-19",
    "16:33",
  );
  assert.equal(exact?.prayer, "Asar");
  assert.equal(exact?.prayerTime, "16:33");

  const lead = matchAdzanTrigger(
    { ...DEFAULT_ADZAN, leadMinutes: 5 },
    sampleDays,
    "2026-12-19",
    "16:28",
  );
  assert.equal(lead?.prayer, "Asar");
  assert.equal(lead?.leadMinutes, 5);

  const disabled = matchAdzanTrigger(
    { ...DEFAULT_ADZAN, prayers: { ...DEFAULT_ADZAN.prayers, asar: false } },
    sampleDays,
    "2026-12-19",
    "16:33",
  );
  assert.equal(disabled, null);

  const quieted = matchAdzanTrigger(
    DEFAULT_ADZAN,
    sampleDays,
    "2026-12-19",
    "05:55",
    (t) => t >= "22:00" || t < "06:00",
  );
  assert.equal(quieted, null);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/adzan.mjs`
Expected: FAIL with module not found for `features/adzan/model.ts`.

- [ ] **Step 3: Implement `features/adzan/` and update account schema, worker, schedule & service worker**

- `features/adzan/model.ts`: implement `DEFAULT_ADZAN`, `ADZAN_PRAYER_INDEX`, `subtractMinutes`, `normalizeAdzan`, and `matchAdzanTrigger`.
- `features/adzan/player.ts`: plays selected Adzan HTTPS audio (`makkah` / `madinah`) at `volume` with automatic fallback to a pleasant synthesized Web Audio API chime (`playChime(volume)`) when `sound === "chime"` or when remote audio fails/offline; cleanly distinguishes `NotAllowedError` (returns `"blocked"`) so UI shows a `Play Adzan` button.
- `features/adzan/AdzanHost.tsx`: provides `useAdzan()`, monitors `usePrayer()` every tick, respects `quiet(time)` and per-day mute/deduplication (`adzan-fired:<date>:<key>`), reads `/?adzan=1&prayer=...&time=...` on arrival from Web Push, claims `audioFocus("adzan")`, and renders a clean, dismissible top Adzan banner with `Play Adzan` (if autoplay blocked), `Stop Adzan`, and `Mute today`.
- `features/adzan/AdzanPanel.tsx` + `Adzan.module.css`: clean UI card for enabling/disabling Adzan reminder, toggling each of the 5 prayers (`Subuh`, `Zohor`, `Asar`, `Maghrib`, `Isyak`), choosing sound (`Makkah`, `Madinah`, `Soft chime`), lead time (`At prayer time`, `5 min before`, `10 min before`), volume slider, `Test Adzan` / `Stop` button, and a shortcut button to open Web Push background alerts (`AlertCenter`).
- `app/api/account/route.ts`: add `"myMuslim:adzan"` Zod schema (`enabled`, `prayers`, `leadMinutes`, `sound`, `volume`).
- `scripts/schedule.mjs` & `scripts/worker.mjs` & `tests/schedule.mjs`: remove `goal`/`event` dispatching; query `'myMuslim:adzan'` alongside `'myMuslim:location'`; respect `record.adzan` toggles and `leadMinutes` (defaulting to all 5 fard prayers at `0` lead when unset); emit `{ kind: "prayer", prayer, time, lead, tag }` in `worker.mjs`.
- `public/sw.js`: bump `CACHE = "myMuslim-v23"`, update `SHELL` to `["/", "/read", "/mushaf", "/audio", "/hafazan", "/prayer-times", "/sky.svg", "/quran.svg", "/manifest.webmanifest", "/icon.svg"]`, and handle `prayer` push notification display & click-through to `/?adzan=1&prayer=<prayer>&time=<time>#prayer`.

- [ ] **Step 4: Run Adzan & schedule tests**

Run: `node --test tests/adzan.mjs tests/schedule.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add features/adzan app/api/account/route.ts scripts/schedule.mjs scripts/worker.mjs public/sw.js tests/adzan.mjs tests/schedule.mjs
git commit -m "feat(adzan): add Adzan reminder engine, audio player, settings and unified Web Push"
```

---

### Task 4: Live Voice Tracking & Mistake Detection in Al-Quran Reader (`/read`)

**Files:**
- Create: `features/voice/LiveAyahLine.tsx`
- Create: `features/voice/VoiceBar.tsx`
- Create: `features/voice/Voice.module.css`
- Modify: `features/reader/ReaderView.tsx`
- Modify: `features/reader/ReaderView.module.css`

**Interfaces:**
- Consumes: `AlignedWord`, `AlignmentState` from `features/voice/align.ts`; `useLiveRecitation` from `features/voice/useLiveRecitation.ts`
- Produces:
  - `features/voice/LiveAyahLine.tsx`:
    - `export function LiveAyahLine({ words, hidden, peekCount }: { words: AlignedWord[]; hidden?: boolean; peekCount?: number })` (renders word spans with RTL spacing and clear accessible states: `matched`, `corrected`, `active`, `mistake`, `skipped`, `pending`; when `hidden` is true, conceals `pending`/`active` words beyond `peekCount` as clean blank slots while revealing `matched`/`corrected` words in real time)
  - `features/voice/VoiceBar.tsx`:
    - `export function VoiceBar({ label, status, mode, cloudAvailable, onModeChange, state, notice, onStart, onStop, onReset, onSkip }: ...)`

- [ ] **Step 1: Implement `features/voice/LiveAyahLine.tsx`, `features/voice/VoiceBar.tsx`, and `features/voice/Voice.module.css`**

- Style states cleanly for both light (`#f5f7f3`) and dark (`#0b1714`) reader themes (high contrast emerald for matched/corrected, soft gold underline for active expected word, warm coral/amber underline for mistake/skipped, dashed blank pill for hidden Hafazan slots).
- `VoiceBar` shows live status badge (`Listening`, `Stopped`, or error/unsupported notice), word progress (`12/14 words · 1 mistake`), inline last-mistake feedback (`Check "<expected>" — heard "<spoken>"`), optional Browser/Cloud engine switcher when `cloudAvailable`, and `Reset` / `Skip word` / `Stop` controls.

- [ ] **Step 2: Integrate Live Voice Tracking into `features/reader/ReaderView.tsx`**

- Add a `Live Recite` button (Mic icon) in the reader top toolbar (and support `?voice=1` URL param so Home's "Live recite" shortcut launches straight into tracking mode).
- Wire `useLiveRecitation` to the active `verse.words` (with `ayahKey = "${chapter.id}:${verse.number}"`).
- When voice tracking is active (or has feedback on the current ayah), render `<VoiceBar />` cleanly pinned beneath the reader controls and render `<LiveAyahLine words={voice.state.words} />` inside the active ayah's Arabic `<p>` element.
- On `onComplete`: automatically mark the ayah as read (`markRead`), and if a next ayah exists in the surah (or active Tadarus juz range), smoothly advance `onPositionChange` to the next ayah and scroll it into view so continuous recitation flows hands-free.
- Remove any `/studio` links inside `ReaderView.tsx` (redirecting the ayah Hafazan link unconditionally to `/hafazan?chapter=...&verse=...`).

- [ ] **Step 3: Run typecheck to verify ReaderView compiles cleanly**

Run: `npm run typecheck`
Expected: PASS (0 TypeScript errors).

- [ ] **Step 4: Commit**

```bash
git add features/voice/LiveAyahLine.tsx features/voice/VoiceBar.tsx features/voice/Voice.module.css features/reader/ReaderView.tsx features/reader/ReaderView.module.css
git commit -m "feat(reader): integrate live voice follow-along and mistake detection"
```

---

### Task 5: Live Hafazan Mode (Hidden-Text Reveal + Mistake Detection) & Decouple `/hafazan`

**Files:**
- Create: `features/hafazan/Meaning.tsx` (moved from `features/family-hafazan/activities/Support.tsx`)
- Create: `features/hafazan/LocalAudioNote.tsx` (lean recording fallback moved from `features/studio/LocalPractice.tsx` so `/studio` can be deleted cleanly)
- Modify: `features/hafazan/revision/Session.tsx`
- Modify: `features/hafazan/Hafazan.module.css`
- Modify: `features/hafazan/Hafazan.tsx` (remove any `/studio` links if present)

**Interfaces:**
- Consumes: `LiveAyahLine`, `VoiceBar`, `useLiveRecitation` from `features/voice/`; `useAyah` from `features/hafazan/ayah.ts`
- Produces: Self-contained `features/hafazan/` with zero imports from `features/studio/` or `features/family-hafazan/`.

- [ ] **Step 1: Relocate `Meaning.tsx` and `LocalAudioNote.tsx` into `features/hafazan/`**

Copy `Meaning` into `features/hafazan/Meaning.tsx` and the self-contained local audio recording fallback into `features/hafazan/LocalAudioNote.tsx` (styled with `Hafazan.module.css`, claiming `audioFocus("voice")` when recording), then update imports in `features/hafazan/revision/Session.tsx`.

- [ ] **Step 2: Upgrade `features/hafazan/revision/Session.tsx` Stage 2 (Recall) and Stage 3 (Review) with Live Hafazan Mode**

- Wire `useLiveRecitation` to `verse.words` inside `Prompt`.
- In Stage 2 (**Recall**):
  - Display `<LiveAyahLine words={voice.state.words} hidden peekCount={hint} />` inside `.prompt` so all unrecited words stay hidden as blank slots and **reveal live in emerald as the user recites accurately from memory**.
  - Place a primary **Start live recall** (Mic) button alongside **First word / Next word** (peek) and **Reveal ayah**, plus `<VoiceBar />` when active or after a live attempt.
  - When `onComplete` fires (user finishes reciting the ayah), save a snapshot of the alignment result (`summary`) and advance to Stage 3 (**Review**).
- In Stage 3 (**Review**):
  - If a live voice attempt occurred, display the full ayah via `<LiveAyahLine words={snapshot.words} />` (color-coded by matched/corrected/mistake/skipped) alongside an accuracy summary and a clear suggested rating badge:
    - `0` mistakes & `0` hints → highlights **Remembered**
    - Hints used or mistakes recovered (`corrected` only) → highlights **With help**
    - Unresolved mistakes/skips → highlights **Try again**
  - User confirms their rating to update the existing spaced-repetition `grade()` schedule.

- [ ] **Step 3: Run typecheck & Hafazan unit tests**

Run: `npm run typecheck; node --test tests/hafazan.mjs`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add features/hafazan
git commit -m "feat(hafazan): add live voice hidden-text recall and mistake detection"
```

---

### Task 6: Refocus Home, Primary Navigation, Tadarus Groups & Prayer Companion; Remove Out-of-Scope Code

**Files:**
- Create: `features/prayer-times/hijri.ts` (relocate `hijri()` helper from `features/islamic-dates/Dates.tsx`)
- Modify: `app/(home)/page.tsx`
- Modify: `app/(home)/home.css`
- Modify: `app/layout.tsx`
- Modify: `app/prayer-times/page.tsx`
- Modify: `components/PrimaryHeader.tsx`
- Modify: `components/QuranApp.tsx`
- Modify: `features/prayer-times/Prayer.tsx`
- Modify: `features/reader/Continue.tsx`
- Modify: `features/goals/DailyPlan.tsx`
- Modify: `features/audio/AudioLibrary.tsx` (remove `/studio` link)
- Modify: `features/family-circle/Circle.tsx` (elevate Tadarus Group heading, copy, and clear sign-in CTA for group creation)
- Modify: `features/notifications/Notifications.tsx` (remove `features/reminders/` imports & guest-reminder review modal; focus on Adzan/Prayer + Tadarus group alerts)
- Delete: `app/learn/`, `app/studio/`, `app/family-hafazan/`, `app/api/events/`, `features/learn/`, `features/studio/`, `features/family-hafazan/`, `features/reminders/`, `features/qibla/`, `features/tasbih/`, `features/fasting/`, `features/zakat/`, `features/islamic-dates/`, `features/events/`, `features/infak/`, `features/today/`

**Interfaces:**
- Consumes: `AdzanHost`, `AdzanPanel`, `useAdzan` from `features/adzan/`; `Prayer`, `PrayerBanner`, `usePrayer` from `features/prayer-times/Prayer.tsx`; `Continue` from `features/reader/Continue.tsx`; `DailyPlan` from `features/goals/DailyPlan.tsx`; `Tadarus` from `features/tadarus/Tadarus.tsx`; `Circle` from `features/family-circle/Circle.tsx`
- Produces: Focused 4-item `PrimaryHeader` (`Quran`, `Hafazan`, `Tadarus`, `Prayer`), `QuranApp` wrapped with `AdzanHost` and 4 Quran tabs (`Read`, `Mushaf`, `Audio`, `Hafazan`), and focused Home (`/`) layout.

- [ ] **Step 1: Relocate `hijri()` to `features/prayer-times/hijri.ts` and decouple `Notifications.tsx`, `DailyPlan.tsx`, `Continue.tsx`, `AudioLibrary.tsx`, `Circle.tsx`**

- Move `hijri()` formatter to `features/prayer-times/hijri.ts` and update imports in `app/prayer-times/page.tsx` and `app/(home)/page.tsx`.
- In `features/notifications/Notifications.tsx`: remove `Review`, `guestReminders`, and `missing` imports from `../reminders/*`; keep device Web Push subscription, Prayer/Adzan alert toggle, Tadarus group alert toggle, quiet hours, and test push.
- In `features/goals/DailyPlan.tsx`: remove `lessons` target input & progress meter from the UI (preserve `lessons` field silently in saved state so `/api/account` validation remains intact).
- In `features/reader/Continue.tsx`: replace `Practise ayah` (`/studio`) and `Lessons` (`/learn`) shortcuts with **Live recite** (`/read?voice=1`), **Mushaf** (`/mushaf`), **Audio** (`/audio`), and **Hafazan** (`/hafazan`).
- In `features/audio/AudioLibrary.tsx`: remove `"Follow in Studio"` link.
- In `features/family-circle/Circle.tsx`: update visible copy to **Tadarus Groups** (creating a group, inviting members, shared 30-juz completion) and ensure signed-out guests see a direct **Sign in to create a Tadarus group** button that opens the Account dialog; update `#community` return links in `QuranApp.tsx` to `#tadarus`.

- [ ] **Step 2: Redesign `components/PrimaryHeader.tsx`, `components/QuranApp.tsx`, `app/(home)/page.tsx`, `app/(home)/home.css`, `app/prayer-times/page.tsx`, and `app/layout.tsx`**

- `components/PrimaryHeader.tsx`: 4 ordered primary destinations:
  1. `["quran", "Quran", BookOpen]` (`/#quran`)
  2. `["hafazan", "Hafazan", Brain]` (`/hafazan` direct route link)
  3. `["tadarus", "Tadarus", Users]` (`/#tadarus`)
  4. `["prayer", "Prayer", Clock]` (`/#prayer`)
  Keep pending Tadarus handoff badge on `Tadarus`, plus `AlertButton` and `Account`.
- `components/QuranApp.tsx`: wrap with `<AdzanHost>` inside `<AlertCenter>`; update `modes` to `["/read", "Read", BookOpen]`, `["/mushaf", "Mushaf", BookMarked]`, `["/audio", "Audio", Headphones]`, `["/hafazan", "Hafazan", Brain]`; update family back link to `/?familyJuz=${juz}#tadarus`.
- `app/(home)/page.tsx`:
  - Compact top **Prayer & Adzan strip** (chosen area or "Choose prayer area", next prayer name + time + live countdown, Adzan active/muted pill, link to `#prayer`).
  - Section 1 (`#quran`): **Al-Quran** — `Continue` (with Live Recite CTA), `DailyPlan`, `Tadarus` (private 30-juz tracker), and direct **Hafazan** CTA.
  - Section 2 (`#tadarus`): **Tadarus Groups** — `Circle` (create/join group, invites, 30-juz board, Surah Night).
  - Section 3 (`#prayer`): **Prayer Times & Adzan** — `PrayerBanner` + `Prayer` card alongside `<AdzanPanel />` and link to `/prayer-times` weekly timetable.
- `app/prayer-times/page.tsx`: include `<AdzanPanel />` alongside the weekly JAKIM timetable and daily prayer times.
- `app/layout.tsx`: update `metadata.description` to `"Al-Quran reading with live voice tracking, Hafazan, Tadarus groups, prayer times and Adzan reminders."`

- [ ] **Step 3: Delete removed routes and feature directories**

Delete:
- `app/learn`, `app/studio`, `app/family-hafazan`, `app/api/events`
- `features/learn`, `features/studio`, `features/family-hafazan`, `features/reminders`, `features/qibla`, `features/tasbih`, `features/fasting`, `features/zakat`, `features/islamic-dates`, `features/events`, `features/infak`, `features/today`
Check for any remaining references via grep (`Select-String`) across `app/`, `components/`, `features/`, `lib/`, `scripts/`.

- [ ] **Step 4: Verify TypeScript compilation and production build**

Run: `npm run typecheck; npm run build`
Expected: Both exit `0` with zero errors.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: refocus app on Al-Quran, Hafazan, Tadarus groups, prayer times and Adzan"
```

---

### Task 7: Update Test Suite & Run Full Verification Gate

**Files:**
- Delete: `tests/reminders.mjs`, `tests/family-hafazan.mjs`
- Modify: `tests/smoke.mjs`, `tests/quran-plan.mjs`, `tests/founder-4de.mjs`, `tests/community.mjs` (update expectations for removed routes/sections and new 4-item primary navigation)

- [ ] **Step 1: Audit and update tests in `tests/`**

- Delete `tests/reminders.mjs` and `tests/family-hafazan.mjs` (deleted features).
- Update `tests/smoke.mjs` to check kept routes (`["/", "/read", "/mushaf", "/audio", "/hafazan", "/prayer-times", "/sw.js", "/manifest.webmanifest"]`), verify removed routes return `404` (`/learn`, `/studio`, `/family-hafazan`), verify `/` renders Al-Quran, Tadarus Groups, and Prayer & Adzan sections, and verify primary navigation contains `Quran`, `Hafazan`, `Tadarus`, `Prayer`.
- Check `tests/quran-plan.mjs`, `tests/founder-4de.mjs`, `tests/community.mjs`, `tests/phase5.mjs`, `tests/phase9c.mjs`, `tests/prayer.mjs`, `tests/mushaf.mjs`, `tests/audio.mjs`, `tests/study.mjs`, `tests/hafazan.mjs` for any stale imports/assertions against deleted routes and update accordingly.

- [ ] **Step 2: Run all offline unit tests**

Run: `node --test tests/voice-align.mjs tests/voice-api.mjs tests/adzan.mjs tests/schedule.mjs tests/prayer.mjs tests/quran-plan.mjs tests/hafazan.mjs tests/mushaf.mjs tests/audio.mjs tests/study.mjs tests/community.mjs tests/phase5.mjs tests/founder-4de.mjs tests/phase9c.mjs`
Expected: Every test passes (`0` failures).

- [ ] **Step 3: Run final `typecheck`, `build`, and live local preview smoke test**

Run `npm run typecheck; npm run build`, then start `npm run preview` and run `node --test tests/smoke.mjs` against `http://127.0.0.1:3217` in the same command, then stop the preview server cleanly.
Expected: All smoke tests pass (`0` failures).

- [ ] **Step 4: Commit updated tests**

```bash
git add -A
git commit -m "test: update and verify suite for refocused Al-Quran app"
```
