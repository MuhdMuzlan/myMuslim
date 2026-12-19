# Recitation Phone Lock (Approach 1: Shared Web Lock + Native Android Wrapper)

## Intent
Help Muslims interrupt phone distraction at moments they choose by locking their Android phone until they recite a configured Quran passage aloud (a set number of ayat or a full Madani Mushaf page, continuing from their current reading progress or a chosen surah), while always preserving one-tap Emergency Call access.

## Goals
- Let users configure **when** the phone locks: multiple clock-time schedules (with weekday repeats) and optional **after-prayer** triggers (Subuh, Zohor, Asar, Maghrib, Isyak + offset minutes from local JAKIM prayer times).
- Let users configure **what** unlocks the phone:
  - **By Ayat count** (`1–20` ayat) or **By Mushaf Page** (`1–2` Madani pages using the 604-page map in `features/mushaf/pages.ts`).
  - **From current Quran progress** (continuing from `quran-companion:position` and advancing it upon unlock) or **From a specific Surah**.
- Verify recitation word-by-word using the existing `features/voice` alignment engine (`useLiveRecitation.ts`), seamlessly advancing across ayat in the passage and logging completed ayat into `myMuslim:quranJournal`.
- Provide a persistent, unmistakable **Emergency Call** button on the lock screen (editable number, defaulting to `999`) that immediately opens the native Android dialer without completing recitation, pausing overlay re-launch so the call is never blocked.
- Ship a complete native Android Kotlin wrapper (`android/`) providing exact-time alarms (`AlarmManager.setAlarmClock`), reboot persistence (`BOOT_COMPLETED`), full-screen lock overlay (`LockActivity` + `LockMonitorService`), native Arabic `SpeechRecognizer` bridge into WebView, and native Emergency Call dialing.

## Non-Goals & Safety Invariants
- No per-app blocklist / AccessibilityService app monitoring (whole-phone scheduled lock only).
- Never permanently trap the user:
  - Emergency Call is always reachable in one tap.
  - If the scheduled surah text cannot be fetched offline, automatically fall back to the bundled offline `Al-Fatihah` (`defaultChapter`) so unlocking never depends on network connectivity.
  - In web-only preview (non-Android browser) where SpeechRecognition is unsupported, surface an explicit fallback dismiss action rather than trapping the browser tab.
- Deduplicate triggers per schedule + date + minute so a lock never re-fires immediately after unlock.

## Approaches Considered
1. **Shared Web Lock Screen + Native Android Wrapper (Picked):** Build `/lock`, settings, schedules, passage resolver, and full-screen voice unlock in Next.js, plus a thin Kotlin `android/` wrapper for OS-level Android locking, exact alarms, native speech bridge, and emergency dialing. Zero duplication of Quran data or alignment logic, immediately testable in the browser.
2. **Pure Native Kotlin/Compose App:** Re-implements Quran text, 604-page map, prayer times, and Arabic alignment from scratch in Kotlin — rejected due to full codebase duplication.
3. **Web-Only PWA Lock:** Cannot force-lock Android or prevent leaving the browser — rejected because the user requires real Android phone locking.

## Architecture
- `features/phone-lock/model.ts`: Pure schedule, trigger matching, Mushaf-page / ayat passage resolution, reading-position advancement, and Android alarm payload serialization.
- `features/phone-lock/bridge.ts`: Typed JS ↔ Kotlin Android bridge (`window.MyMuslimAndroid` and `mymuslim:native-speech` event).
- `features/voice/useLiveRecitation.ts`: Extended to consume Android native `SpeechRecognizer` transcripts when running inside the Android wrapper while keeping Web Speech and Cloud modes unchanged.
- `features/phone-lock/LockHost.tsx`: App-wide provider mounted inside `QuranApp.tsx` that persists settings (`myMuslim:phoneLock`), syncs alarms to Android, checks foreground schedules, handles `/lock?active=1`, and renders `<LockScreen />`.
- `features/phone-lock/LockScreen.tsx`: Full-screen recitation-to-unlock overlay with live Arabic word tracking, passage progress, and Emergency Call button.
- `features/phone-lock/LockSettings.tsx` & `app/lock/page.tsx`: Dedicated Phone Lock configuration & test page.
- `android/`: Complete Android Gradle Kotlin wrapper (`MainActivity`, `LockActivity`, `LockMonitorService`, `LockAlarmScheduler`, `LockAlarmReceiver`, `BootReceiver`, `AndroidBridge`, `NativeSpeechController`, `AndroidManifest.xml`, `README.md`).
