# myMuslim Android Wrapper (Recitation Phone Lock)

Native Kotlin Android shell that wraps the `myMuslim` Next.js web app and provides OS-level whole-phone locking at user-scheduled times until the user recites their target Quran passage aloud — with a persistent one-tap **Emergency Call** dialer button.

## How It Works
- **Exact lock schedules:** When you enable or edit schedules on `/lock`, the web app syncs them into `LockStateStore` and `LockAlarmScheduler` (`AlarmManager.setAlarmClock`), surviving device reboots via `BootReceiver`.
- **Whole-phone recitation lock:** When a scheduled time fires, `LockAlarmReceiver` starts `LockMonitorService` (foreground guardian) and launches `LockActivity` full-screen over other apps (`showWhenLocked`, Back-button disabled, re-surfaced if you press Home before finishing).
- **Native Arabic voice verification:** `NativeSpeechController` runs Android's `SpeechRecognizer` (`ar-SA`) and streams live partial + final transcripts into the web app's `useLiveRecitation` word alignment engine.
- **Emergency Call safety:** Tapping **Emergency Call** opens Android's native dialer (`ACTION_DIAL`) and pauses lock re-surfacing for 90 seconds so emergency calls are never blocked or covered.
- **Unlock:** Completing the final required ayah calls `MyMuslimAndroid.unlockPhone()`, which clears the lock state, stops `LockMonitorService`, and dismisses `LockActivity`.

## Build & Install

### 1. Open in Android Studio (easiest)
1. Install [Android Studio](https://developer.android.com/studio) (includes JDK 17, Android SDK 35, and Gradle).
2. Open the `android/` directory in Android Studio.
3. Point `APP_URL` to your deployed `myMuslim` URL or local machine IP (for a real phone on the same Wi-Fi, pass `-PAPP_URL=http://<your-pc-ip>:3000`; for Android Emulator, default `http://10.0.2.2:3000` works automatically).
4. Click **Run** or **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

### 2. Command line (with JDK 17 + Android SDK installed)
```bash
cd android
gradle assembleDebug -PAPP_URL=https://your-mymuslim-domain.com
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

### 3. First-launch setup on the Android phone
Open **myMuslim → Phone Lock** (`/lock`) and grant the 4 permissions shown in the **Android Phone Lock** card:
1. **Display over other apps** (`SYSTEM_ALERT_WINDOW`) — required to show and re-surface the recitation lock screen over other apps.
2. **Exact lock alarms** (`SCHEDULE_EXACT_ALARM`) — required to lock at the exact minute you scheduled.
3. **Microphone** (`RECORD_AUDIO`) — required for live Arabic voice verification.
4. **Background battery access** — prevents Android battery savers from delaying scheduled locks.
