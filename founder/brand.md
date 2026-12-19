# Brand & UX Identity Audit — myMuslim

*Audit of current brand consistency, voice, visual touchpoints, and WCAG contrast across commit `0581663`.*

## 1. Current Name & Identity Drift Audit

The product name **myMuslim** is clear and locally resonant in Malaysia (`my` = Malaysia + personal), **but 5 legacy names still leak across the codebase and installed PWA metadata:**

| Where | Current string | Fix |
| --- | --- | --- |
| `public/manifest.webmanifest:4` | `"Prayer times, daily ibadah, community and Quran learning."` | Update to `"Ad-free Al-Quran reading, live voice recitation, Hafazan, Tadarus groups & Malaysia Adzan reminders."` |
| `public/icon.svg:1` | `aria-label="Quran Companion"` | Change to `aria-label="myMuslim"` |
| `features/mushaf/Mushaf.tsx:428` | `"myQuran home"` | Change to `"myMuslim home"` |
| `features/account/Account.tsx:226` | Mentions deleted `"Family Hafazan"` | Update to `"Hafazan"` / `"Tadarus Groups"` |
| `features/family-circle/Circle.tsx`, `Night.tsx`, `QuranApp.tsx` | Mixes `"Tadarus Groups"`, `"Family Tadarus"`, `"family circle"`, `"Family Surah Night"`, `"relative"` | Standardize on **Tadarus Groups** (and **Surah Night** / **group members** — works equally for family, friends, and surau circles) |

### Naming check (if keeping `myMuslim` vs narrowing)
- **Keep `myMuslim`** if you value existing recognition and the Malaysia (`my`) cue while subtitle/tagline carries the Al-Quran focus: **`myMuslim — Al-Quran, Hafazan & Waktu Solat`**.
- **Public checks to complete before public launch (not legal advice):**
  - Malaysia trademark register: [MyIPO IP Online](https://iponline2u.myipo.gov.my/) (Class 9 downloadable software/apps & Class 42 SaaS/web apps)
  - Domain & handle availability: check `mymuslim.my`, `mymuslim.app`, and `@mymuslim.my` on Instagram, TikTok, X, and YouTube; confirm zero visual/name confusion with `Muslim Pro` or `mySolat (JAKIM)`.

---

## 2. Promise, Taglines & Brand Voice

- **One-line promise:** *Read, recite live, and memorize Al-Quran without ads or paywalls — with private Tadarus groups and accurate Malaysia Adzan times.*
- **Tagline options:**
  1. *Calm Al-Quran reading, live voice recall, and Malaysia waktu solat — zero ads.* *(Recommended — directly answers top competitor complaints)*
  2. *Your quiet Al-Quran companion for daily reading, Hafazan, and Tadarus.*
  3. *Al-Quran first. Waktu solat always ready.*

- **Voice in three adjectives:**
  - **Calm** — Do: short, unhurried sentences (*"Continue Al-Mulk · Ayah 6"*). Don't: hype, streaks guilt-tripping, or exclamation marks (*"DON'T BREAK YOUR STREAK!"*).
  - **Honest** — Do: state technical limits plainly (*"Word matching only. Tajwid is not assessed."* — already great in `VoiceBar.tsx:181`). Don't: overclaim AI ustaz/tajwid grading or hide browser limits.
  - **Dignified** — Do: protect privacy by default (*"No names or ayat on the lock screen"*). Don't: expose private ibadah logs, push noisy badges, or show technical jargon (*"Push subscribed · WLY01"* → change to *"Background alerts on · WLY01"*).

---

## 3. Visual & Accessibility Brief (Actual App Audit)

- **Core palette (already strong in light mode):**
  - Deep Mosque Emerald `#0d503c` (primary action & Adzan active) — **>9:1 contrast** with `#ffffff` (passes WCAG AAA)
  - Warm Parchment Surface `#f5f7f3` / `#edf5ef` with Deep Ink `#184b3a` — **>9:1 contrast** (passes WCAG AAA)
  - Mistake / Stop Accent `#c84b31` with `#ffffff` — **4.66:1 contrast** (passes WCAG AA)
  - Focus & Active Word Gold `#c98d28` / `#d69822`
- **Critical visual bug to fix:** **Light/Dark Theme Split.** `app/globals.css:361-392` applies dark mode (`#0b1714`) to `:root`, while `app/(home)/home.css:10` forces `.muslim` to light. On dark-mode phones, `/audio` and `/hafazan` show a jarring white top bar over a dark green canvas. **Fix:** add a `@media (prefers-color-scheme: dark)` token block for `.muslim` so every route feels like one cohesive app.
- **Typography (verified self-hosted & licensed via Fontsource):**
  - Arabic Quran text: `Amiri Quran` (`@fontsource/amiri-quran`)
  - Display / headings: `Lora` (`@fontsource-variable/lora`)
  - UI body: `Plus Jakarta Sans` (`@fontsource-variable/plus-jakarta-sans`)
- **Tap targets:** Verified `>= 44px` across new Adzan and Voice controls.

---

## 4. First Five Touchpoints to Polish

1. **First load (`/`):** Remove the 15s blocking `"Opening myMuslim…"` gate; show the Al-Quran hero immediately with one clear `"Open Quran"` + `"Live recite"` pair and a clear `"Set prayer area"` pill.
2. **First Live Recite (`/read?voice=1`):** Make `"Live recite"` start or clearly prompt mic permission in 1 tap with a friendly live audio cue, and keep Tajwid/word meanings visible until listening actually begins.
3. **First Hafazan Recall (`/hafazan`):** Clearly show hidden word slots + 1-tap `"Start live recall"` and never lock `"Remembered"` unfairly when the user only tested voice briefly.
4. **First Tadarus Group Invite:** Replace raw code copy friction with a 1-tap **Copy WhatsApp invite message** (*"Join our Tadarus group on myMuslim — open <url> and enter code XXXX, valid 24h"*).
5. **First Adzan Reminder:** Make Test Adzan switch cleanly between Makkah, Madinah, and Offline Chime, and show a plain-English note on iPhone about *"Add to Home Screen for background push alerts"*.
