# Launch Plan & First 30 Days — myMuslim

*Product-focused launch validation, pre-launch gate, rollout run sheet, and 30-day adoption metrics (business/revenue metrics intentionally omitted).*

## 1. Real-World Validation Test (Before Public Launch)

**Test:** A 7-day **Malaysian Family & Hafazan Pilot** with 12–15 real users across 2–3 Tadarus groups (mix of Android Chrome, iPhone Safari PWA, and desktop Chrome/Firefox).
- **What each pilot tester does:**
  1. Opens the live URL cold on mobile data (measures time to first Quran text).
  2. Sets their JAKIM district, tests Adzan audio, downloads 1 offline Adzan + 1 offline Surah, and toggles Airplane Mode to verify offline reading & Adzan.
  3. Recites Al-Fatihah + 5 ayat of Al-Mulk in **Live Recite** (`/read?voice=1`) and **Live Hafazan** (`/hafazan`), including deliberately skipping 1 word.
  4. Creates or joins a **Tadarus Group** using an invite code, reserves 1 Juz, hands off mid-juz, and completes 1 Surah Night turn.
- **Pass bar before public launch:**
  - `>= 80%` complete their first Live Recite session without getting stuck on permissions or browser errors.
  - `>= 80%` receive at least 1 in-app or Web Push Adzan alert on time during the week.
  - `100%` of Tadarus group invitees successfully join and reserve a Juz without asking how the code works.
  - Zero data-loss reports after offline/online transitions.

## 2. Pre-Launch Countdown Checklist

### Week 1 — Fix P0 Product Seams (Critical Path)
- [ ] **Owner: Engineering** — Remove 15s blocking cold-start gate (`Session.tsx:68-79`) and allow local in-app Adzan when offline (`AdzanHost.tsx:307-314`).
- [ ] **Owner: Engineering** — Unify dark mode across `.muslim` routes (`home.css`, `Mushaf.module.css`, `globals.css`).
- [ ] **Owner: Engineering** — Fix first-run `"Adzan · Check setup"` button on Home (`app/(home)/page.tsx`) and remove duplicate `/read?voice=1` links.
- [ ] **Owner: Engineering** — Bundle Malay Al-Fatihah (`ms.basmeih/1`) offline (`lib/quran.ts`) and add `apiquran.mp3quran.net` / `everyayah.com` / `audio.qurancdn.com` to `public/sw.js`.
- [ ] **Owner: Engineering** — Fix Cloud ASR guest gating, continuous auto-advance, Gemini MIME stripping (`app/api/recitation/route.ts`), and `/api/adzan` redirect/size safety.
- [ ] **Owner: Engineering** — Clean up brand metadata drift (`manifest.webmanifest`, `icon.svg`, `Mushaf.tsx`, `Account.tsx`, `AudioLibrary.module.css`).

### Week 2 — Family Pilot & Hardware QA (Critical Path)
- [ ] **Owner: Founder / QA** — Run `npm run db:migrate`, deploy staging over HTTPS with real VAPID keys and Postgres, run `npm test` + `npm run test:accounts`.
- [ ] **Owner: Founder / QA** — Run 7-day Family & Hafazan Pilot on physical Android & iOS devices (including iPhone Home Screen PWA push test, noisy room voice test, and airplane-mode test).
- [ ] **Owner: Engineering** — Fix top friction items surfaced by the pilot; confirm third-party content attribution links.

### Week 3 — Launch Assets & Soft Public Open
- [ ] **Owner: Founder** — Record three 20s vertical demos (Live Hafazan reveal, Live Recite mistake catch, Tadarus Group + JAKIM Adzan).
- [ ] **Owner: Founder** — Add 1-tap *"Copy WhatsApp invite"* message to Tadarus Group invites.
- [ ] **Owner: Engineering** — Verify production logs, worker heartbeat (`scripts/worker.mjs`), and JAKIM API response health.

## 3. Launch-Day Run Sheet (MYT)

- **08:00 MYT:** Run production health check (`/`, `/read`, `/hafazan`, `/prayer-times`, `/api/prayer-times?zone=SGR01`, `/api/recitation`, worker log heartbeat).
- **09:00 MYT:** Soft-launch to pilot families + close circle first; confirm sign-ups, circle creation, and zero 500s in server logs.
- **12:30 MYT (Pre-Zohor):** Post Demo #1 (Live Recite & Hafazan mistake detection) on TikTok / IG Reels / X MY + Malaysian communities.
- **13:15 MYT (Zohor window):** Monitor `/api/prayer-times` cache hit rate and Web Push worker delivery logs during first major prayer spike.
- **20:30 MYT (Post-Isyak / Surah Night window):** Post Demo #2 (Private Family Tadarus Groups replacing WhatsApp checklists). Respond personally to every device/browser bug report within 2 hours.
- **If something breaks:**
  - *JAKIM API down:* Serve cached schedule and surface clear *"Showing saved schedule — verify on e-Solat"* notice.
  - *Adzan CDN down:* Chime fallback kicks in automatically; swap to self-hosted MP3s if prolonged.
  - *Cloud ASR spike:* Toggle off `OPENAI_API_KEY`/`GEMINI_API_KEY` env var — app gracefully stays on zero-cost Browser Speech mode.

## 4. First 30 Days — Product Metrics to Watch

| Weekly Metric | Healthy Target | Action Trigger (Change Something) |
| --- | --- | --- |
| **Live Recite completion rate** (users who start mic and finish `>= 1` ayah) | `>= 65%` | `< 45%` → inspect browser mix (iOS Safari / Firefox / in-app WebView) and alignment strictness |
| **Day-7 returning Quran readers** | `>= 30%` | `< 15%` → simplify Home resume flow & strengthen gentle daily/Adzan habit cues |
| **Tadarus group activation** (% of created groups with `>= 2` members & `>= 1` reserved juz) | `>= 60%` | `< 35%` → simplify invite link (deep-link `?join=CODE` instead of manual paste) |
| **Prayer area setup rate** (% of visitors selecting a JAKIM zone) | `>= 50%` | `< 25%` → add quick state/major-city chips (`KL`, `Shah Alam`, `JB`, `Penang`, `KK`) in picker |
| **Worker / API error rate** (`/api/prayer-times`, `/api/adzan`, `/api/circle`) | `< 1%` | `> 2%` → inspect upstream outages and extend caching (`period=month`) |

- **Day 7 Review:** Which browser/phone caused the most live voice friction? Are Malaysian accents matching cleanly?
- **Day 14 Review:** Did Tadarus groups actually finish a Surah Night or hand off a Juz? Where did invitees drop off?
- **Day 30 Review:** Which of the 5 pillars drives daily return (Reader, Live Voice, Hafazan, Tadarus, or Adzan), and what should be doubled down on or simplified next?
