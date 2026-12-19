# myMuslim (Al-Quran Focus)

- **What it is:** An ad-free, Malaysian-ready Al-Quran web app (PWA) combining Uthmani/Mushaf reading, live voice recitation tracking with mistake detection, guided Hafazan recall, private Tadarus group coordination, and a compact JAKIM prayer-times & Adzan reminder companion.
- **Who it is for:** Everyday Malaysian Muslims, Hafazan learners, and family/friend Tadarus groups who want a calm, zero-ad Al-Quran reading and memorization tool with accurate JAKIM prayer times — without paywalls or cluttered lifestyle super-apps.
- **What it delivers:** Free web app & installable PWA (`/`, `/read`, `/mushaf`, `/audio`, `/hafazan`, `/prayer-times`) with local guest storage, optional Better Auth account sync, zero-key browser Arabic speech tracking (plus optional cloud ASR upgrade), offline audio/Adzan packs, and private 30-juz Tadarus circles + Surah Night. *(Business feasibility / monetization intentionally excluded per founder request.)*
- **Where and how:** Online web app / PWA focused on Malaysia (`Asia/Kuala_Lumpur`, JAKIM e-Solat zones, Bahasa Melayu `ms.basmeih` + English `en.sahih` translations).
- **Constraints:** Runs on Next.js 16 + PostgreSQL + Web Push; relies on public third-party endpoints (JAKIM e-Solat, MP3Quran, Al Quran Cloud, EveryAyah, Aladhan Adzan proxy) and browser `SpeechRecognition` (`ar-SA`) for zero-cost live voice tracking.
