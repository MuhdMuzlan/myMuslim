# Operations & Technical Reliability Audit — myMuslim (Commit `0581663`)

*Day-1 runtime readiness, external dependency audit, browser/device compatibility matrix, and technical risk register.*

## 1. Runtime Stack & Daily Operational Cycle

- **Web App:** Next.js 16.5.1 (App Router, Turbopack), React 19, TypeScript, PWA Service Worker (`public/sw.js` `myMuslim-v24`).
- **Database & Auth:** PostgreSQL (`pg`) + Better Auth (`server/auth.ts`, `scripts/migrate.mjs`).
- **Background Worker:** `scripts/worker.mjs` (30s poll loop dispatching Web Push Adzan & Tadarus alerts via `web-push` VAPID + weekly Surah Night rollover via `scripts/weekly.mjs`).
- **Daily runtime cycle (automated):**
  1. `00:00 MYT` — Client & server rollover daily Quran reading/Hafazan goals, `solat-YYYY-MM-DD`, and `adzanMutedDay`.
  2. Every 4 hours — `/api/prayer-times` revalidates JAKIM e-Solat 7-day zone schedules.
  3. Every 30s — `scripts/worker.mjs` checks due prayer/Adzan alerts (`myMuslim:location` + `myMuslim:adzan`) and Tadarus handoffs/Surah Nights, deduplicating in `deliveries` and pruning rows >3 days old.

## 2. External Dependency & Failure-Mode Matrix (All 14 Integrations)

| Dependency | Used For | Current Fallback | Operational Gap / Action |
| --- | --- | --- | --- |
| `www.e-solat.gov.my` | JAKIM prayer zones (`period=week`) | SW cache + 4h revalidation | **Gap:** 7-day window breaks if offline >7 days (`Prayer.tsx:73`); consider `period=month` (`takwimsolat?period=month`) so offline cache survives 30 days. |
| `cdn.aladhan.com/audio/adhans/a1.mp3, a2.mp3` | Makkah & Madinah Adzan audio + `/api/adzan` offline download | Offline Web Audio chime (`player.ts`) | **Gap:** `/api/adzan` uses `redirect: "error"` (`route.ts:10`) — any CDN redirect breaks downloads with `502`. Also cap streaming body reads before buffering full response when `Content-Length` is omitted. |
| `api.mp3quran.net/v4` | Uthmani surah text & word timings | Local Al-Fatihah snapshot + SW + IDB packs | Healthy; verify redistribution/attribution terms before public rollout (`DEVELOPMENT.md`). |
| `server7/8/11.mp3quran.net` | Full-surah reciter audio | IndexedDB verified downloads | Healthy; `new Audio()` metadata verification prevents corrupt offline caches. |
| `apiquran.mp3quran.net` | 604 Mushaf SVG pages | Link to Reader text on failure | **Gap:** Host missing from `public/sw.js:82`, so visited Mushaf pages aren't cached offline. |
| `api.alquran.cloud/v1` | Malay (`ms.basmeih`) & English (`en.sahih`) translations | Only `en.sahih/1` bundled locally + SW + IDB | **Gap:** Default Malay translation fails offline on cold start for Al-Fatihah; bundle `ms.basmeih/1`. |
| `everyayah.com/data/` | Per-ayah audio clips | Uses IDB full-surah pack if downloaded | **Gap:** Host missing from `public/sw.js:82`. |
| `api.quran.com/api/v4` & `audio.qurancdn.com` | Colour Tajwid & word-by-word meanings/audio | SW cache for API; graceful degrade | **Gap:** `audio.qurancdn.com` missing from `public/sw.js:82`. |
| `api.openai.com` / `generativelanguage.googleapis.com` | Optional Cloud ASR (`POST /api/recitation`) | Browser `SpeechRecognition` works without keys | **Gap:** Strip codec params (`;codecs=opus`) from MIME type for Gemini; rate-limit Map in `cloud.ts` resets per serverless instance (move to Postgres/Redis if deployed on multi-instance serverless). |
| Browser `SpeechRecognition` (`ar-SA`) | Default zero-cost live voice tracking | Manual Hafazan peek/reveal + local mic note | Unsupported on Firefox & some in-app WebViews (Instagram/WhatsApp built-in browsers). |
| Web Push (FCM / APNs / Mozilla) | Background Adzan & Tadarus notifications | In-app Adzan banner when tab open | Requires iOS Home Screen PWA install; offline sign-out in `Notifications.tsx:19-28` should unsubscribe locally before server call. |
| `scripts/worker.mjs` → `BETTER_AUTH_URL/api/prayer-times` | Worker fetches prayer schedules via web app | Retries next 30s tick | **Gap:** Couples background cron worker to web server availability; calling JAKIM helper directly inside worker removes a failure hop. |

## 3. Browser & Device Compatibility Matrix (What Must Be Tested on Real Hardware)

| Platform / Browser | Quran & Mushaf | Live Voice (Browser) | Adzan In-App | Adzan Background Push |
| --- | --- | --- | --- | --- |
| Android Chrome (installed PWA) | Full | Best (`ar-SA` streaming) | Works while open; chime fallback | Works (subject to OEM battery saver) |
| Desktop Chrome / Edge | Full | Best (`ar-SA` streaming) | Works while open | Works |
| iOS Safari (installed to Home Screen) | Full | Supported (`webkitSpeechRecognition`), may pause more often | Requires user gesture first (handled by `"Tap to play Adzan"`) | **Only works when installed to Home Screen** (iOS 16.4+) |
| Firefox (Desktop / Mobile) | Full | **Unsupported** (needs Cloud ASR or manual recall) | Works while open | Works |
| In-app browsers (WhatsApp / TikTok / IG) | Partial | Usually blocked / flaky | Limited | Unsupported — prompt *"Open in Chrome/Safari"* |

## 4. Day-1 Operational SOPs

1. **Deployment & Migration SOP:** Run `npm run db:migrate` → `npm run typecheck` → `npm run build` → start web app + `npm run worker` → verify `GET /api/prayer-times?zone=SGR01`, `GET /api/recitation`, and a real device Test Push.
2. **JAKIM Zone Update SOP:** Periodically diff `features/prayer-times/zones.json` against `https://api.waktusolat.app/zones` before Ramadan/year rollover (states like Selangor occasionally split zones).
3. **Upstream Outage SOP:** Monitor 502/503 logs on `/api/prayer-times`, `/api/adzan`, and `/api/recitation`. If `cdn.aladhan.com` breaks, host self-served licensed Adzan MP3s in `public/` or object storage so offline downloads never break.
4. **Incident Recovery (Stale SW Cache):** Bump `CACHE = "myMuslim-vXX"` in `public/sw.js` and redeploy; `activate` automatically purges older caches.

## 5. Top 10 Technical & Operational Risk Register

| # | Risk | Likelihood | Impact | Mitigation / Plan |
| --- | --- | --- | --- | --- |
| 1 | **Offline signed-in Adzan silently stops** (`AdzanHost.tsx:307-314` when `alerts.failed`) | High | High | Fix P0: fall back to local `myMuslim:adzan` quiet hours when `alerts.failed` is true offline. |
| 2 | **15s cold-start white screen on slow/offline mobile** (`Session.tsx:68-79`) | High | High | Fix P0: render guest/cached shell immediately and hydrate account asynchronously without remounting the tree. |
| 3 | **WhatsApp/TikTok in-app browser breaks mic & PWA install** | High | Medium | Detect in-app WebViews or unsupported SpeechRecognition and show a crisp *"Open in Chrome or Safari for live voice tracking"* banner. |
| 4 | **Signed-in offline edits lost on reload** (`storage.ts:48-80`) | Medium | High | Queue unsynced writes in `localStorage` and retry on `online` event instead of locking `failed = true`. |
| 5 | **JAKIM e-Solat downtime or 7-day offline expiry** | Medium | High | Switch `/api/prayer-times` to `period=month` (30-day cache) + serve stale-while-revalidate when JAKIM returns 5xx. |
| 6 | **Cloud ASR bill spike or Gemini MIME rejection** (`route.ts:39`, `cloud.ts:5`) | Medium | Medium | Strip codec params (`;codecs=opus`), allowlist audio MIME types, hide Cloud button for guests, move rate limit to DB if multi-instance. |
| 7 | **`cdn.aladhan.com` redirect breaks `/api/adzan` downloads** | Medium | Medium | Handle safe HTTPS redirect or self-host verified Adzan audio files. |
| 8 | **Shared-device sign-out blocks next user's Web Push (`409`)** | Low | Medium | Unsubscribe browser `PushSubscription` locally even if server call fails offline. |
| 9 | **SW install aborts on one blipped static chunk** (`sw.js:37`) | Medium | Medium | Cache secondary route chunks with `Promise.allSettled` so core shell still installs cleanly. |
| 10 | **Third-party Quran content licensing/redistribution** | Low | High | Confirm public distribution terms for MP3Quran, Al Quran Cloud (`ms.basmeih`), EveryAyah, and Aladhan audio before wide public launch. |
