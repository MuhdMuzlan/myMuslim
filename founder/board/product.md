# Product Lens Audit — myMuslim (Commit `0581663`)

*Applied the Product lens (focus, first-5-minutes experience, seams between systems, unseen craft, one-sentence clarity). Business feasibility and monetization intentionally excluded.*

**Product Craft Score:** 6 / 10 (strong core engineering; rough product seams on cold-start, dark mode, offline signed-in state, and first-run Adzan UX)
**Automated Health (`0581663`):** `tsc --noEmit` 0 errors · `next build` clean · `npm test` **81 / 81 passing**

---

## 1. What Is Genuinely Strong

- **Honest, disciplined Quran voice engine:** `features/voice/align.ts` normalizes Uthmani script cleanly, handles split tokens (`يا أيها`), blocks interim false credit, keeps lookahead bounded, and explicitly states *"Word matching only. Tajwid is not assessed."* (`features/voice/VoiceBar.tsx:181`).
- **Real offline craftsmanship:** Audio downloads verify playable duration via `new Audio()` before committing (`features/audio/downloads/download.ts:42-67`), Adzan deduplicates across tabs with `navigator.locks` + `localStorage` (`features/adzan/AdzanHost.tsx:89-100`) and falls back to a synthesized Web Audio chime (`features/adzan/player.ts:36-97`), and `audioFocus.ts` prevents mic/reciter/Adzan collisions.
- **Privacy & Malaysian authenticity:** Guest-first local persistence, lock-screen-private push copy (no names or ayat), official JAKIM e-Solat zones, Bahasa Melayu (`ms.basmeih`) + English (`en.sahih`) translations, and dignified private Tadarus circles without leaderboard shaming.

---

## 2. First 5 Minutes Walkthrough (Where Friction Hits)

### Brand-new guest
1. **Cold-start blank gate (`features/account/Session.tsx:68-79`):** Whole app renders `visibility: hidden` + `inert` showing `"Opening myMuslim…"` until `GET /api/account` responds (up to **15s** timeout in `storage.ts:36`), then remounts the entire React tree (`key={state ? "ready" : "starting"}`).
2. **Home first screen (`app/(home)/page.tsx:86, 108-141`):**
   - `DEFAULT_ADZAN.enabled` defaults to `true`, so a brand-new user with no prayer area sees a filled-green **`Adzan · Check setup`** button — clicking it turns Adzan *off* instead of opening area setup.
   - **Three** separate links above/near the fold all point to `/read?voice=1` (welcome `"Live recite"`, Continue `"Live recite"`, and `"Voice check"`).
3. **Opening Reader (`/read?voice=1`):** Opens `VoiceBar` idle (requires a second tap to start listening). Defaults to Malay (`ms.basmeih` in `features/reader/study/useStudy.ts:61`), which is **not bundled offline** (only `en.sahih/1` is bundled in `lib/quran.ts:64`), so an offline guest sees Arabic without its default translation on Al-Fatihah.
4. **Unsupported browser / Cloud mode:** On Firefox, Browser voice shows `unsupported`; if Cloud AI is configured on the server, a guest can select Cloud AI, grant mic permission, record 3 seconds, upload audio, and only *then* hit `401 Sign in required` (`features/voice/useLiveRecitation.ts:408-415`).

### Returning signed-in user
1. **Dark-mode visual split (`app/globals.css:361-392` vs `app/(home)/home.css:10`):** Home stays bright light, `/prayer-times` renders a white card in dark chrome, and `/audio` + `/hafazan` pair a **bright white header** with a **dark-green body**.
2. **Offline signed-in fragility:**
   - `AlertCenter` fails `/api/notifications` offline → `alerts.failed === true` → **`AdzanHost.tsx:307-314` stops firing all in-app Adzan reminders** even when the timetable and Makkah/Madinah MP3s are cached locally.
   - A single failed `POST /api/account` sets module-level `failed = true` (`features/account/storage.ts:48-80`) with no localStorage fallback and no retry, so reloading discards offline edits.

---

## 3. Prioritized Product & Technical Seams to Fix

### P0 — Fix before public launch
1. **Unblock offline & cold-start paint:** Render the app immediately from guest/cached state instead of hiding behind a 15s `/api/account` gate (`Session.tsx:68-79`), and never let offline `alerts.failed` silence local cached in-app Adzan reminders (`AdzanHost.tsx:307-314`).
2. **Fix first-run Adzan UX:** When `!prayer.place`, clicking the prayer strip CTA should jump/open area selection (`Set prayer area`) rather than toggling an unconfigured green `Adzan · Check setup` pill off (`app/(home)/page.tsx:113-141`).
3. **Unify Dark Mode across all routes:** Align `.muslim` tokens in `app/(home)/home.css:10` and `Mushaf.module.css` with `app/globals.css:361-392` so dark-mode phones never see a bright white header over a dark body.
4. **Fix Cloud voice rough edges:** Hide/disable Cloud AI for guests before mic capture (`useLiveRecitation.ts:408-415`), carry auto-advance across ayat in Cloud mode (`useLiveRecitation.ts:189-191`), strip codec params from `mimeType` for Gemini (`app/api/recitation/route.ts:39`), and harden `/api/adzan` (`app/api/adzan/route.ts:9-26`: allow safe redirect or verify origin + guard streaming size when `Content-Length` is missing).
5. **Bundle Malay Al-Fatihah (`ms.basmeih/1`) offline:** Since `ms.basmeih` is the default translation, bundle Al-Fatihah's Malay verses in `lib/quran.ts` alongside `en.sahih/1` so offline cold starts always render completely.

### P1 — High-leverage craft improvements
6. **Fix Adzan preview & push-lead bugs:** Switching `Test` to another prayer in `AdzanPanel.tsx:374-379` should switch audio instead of stopping; preserve `lead` query param in `AdzanHost.tsx:285` so push click-through displays `"Asar in 5 min"`; fix `new Date(next.date)` UTC parsing in `AdzanPanel.tsx:224`.
7. **Fix Voice UX seams:** Make `"Retry from word X"` (`VoiceBar.tsx:113`) resume listening without a second tap; avoid swapping `StudyLine` (Tajwid/word meanings) out while `VoiceBar` is idle (`ReaderView.tsx:1111`); guard `Jump.tsx:19,44` against `verseCount === 0` during load.
8. **Expand SW offline resilience (`public/sw.js`):** Add `apiquran.mp3quran.net`, `everyayah.com`, and `audio.qurancdn.com` to cache allowlist; use cache-first for immutable `/_next/static/*` & `.woff2`; tolerate single-file failures during install instead of aborting the whole precache.
9. **Fix shared-browser push sign-out (`Notifications.tsx:19-28`):** Call `sub.unsubscribe()` locally even when offline so another user on the same device isn't blocked by `409`.
10. **Clean up brand/copy drift & native dialogs:** Update `public/manifest.webmanifest`, `public/icon.svg`, `features/mushaf/Mushaf.tsx:428`, `features/account/Account.tsx:226`, `features/audio/AudioLibrary.module.css:389`; remove dead `today={null}` portals in `Circle.tsx` & `Night.tsx`; replace native `confirm()`/`alert()` with styled dialogs.

---

## 4. What to Cut or Tighten

- **Cut 2 of the 3 duplicate `/read?voice=1` CTAs on Home** (keep one clear primary `"Live recite"` button).
- **Consolidate the two quiet-hours controls** (push quiet hours vs Adzan quiet hours) into one clear Malaysia-time quiet-hours setting.
- **Clarify solo vs group Tadarus:** Rename or tuck solo 30-juz checkboxes cleanly under `"Personal Khatam"` so `"Tadarus Groups"` has unmistakable ownership of group reading.
