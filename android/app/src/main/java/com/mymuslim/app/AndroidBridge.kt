package com.mymuslim.app

import android.Manifest
import android.app.Activity
import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.webkit.JavascriptInterface
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject

class AndroidBridge(
    private val activity: Activity,
    private val speech: NativeSpeechController,
    private val onUnlockComplete: (() -> Unit)? = null,
) {
    @JavascriptInterface
    fun isAndroidApp(): Boolean = true

    @JavascriptInterface
    fun getPermissions(): String {
        val overlay = Settings.canDrawOverlays(activity)
        val alarmManager = activity.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val exactAlarm = Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
            alarmManager.canScheduleExactAlarms()
        val mic = ContextCompat.checkSelfPermission(
            activity,
            Manifest.permission.RECORD_AUDIO,
        ) == PackageManager.PERMISSION_GRANTED
        val power = activity.getSystemService(Context.POWER_SERVICE) as PowerManager
        val batteryIgnored = power.isIgnoringBatteryOptimizations(activity.packageName)

        return JSONObject()
            .put("overlay", overlay)
            .put("exactAlarm", exactAlarm)
            .put("mic", mic)
            .put("batteryIgnored", batteryIgnored)
            .toString()
    }

    @JavascriptInterface
    fun requestOverlayPermission() {
        activity.runOnUiThread {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${activity.packageName}"),
            )
            activity.startActivity(intent)
        }
    }

    @JavascriptInterface
    fun requestExactAlarmPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
        activity.runOnUiThread {
            val intent = Intent(
                Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                Uri.parse("package:${activity.packageName}"),
            )
            activity.startActivity(intent)
        }
    }

    @JavascriptInterface
    fun requestMicPermission() {
        activity.runOnUiThread {
            ActivityCompat.requestPermissions(
                activity,
                arrayOf(Manifest.permission.RECORD_AUDIO),
                REQ_MIC,
            )
        }
    }

    @JavascriptInterface
    fun requestBatteryOptimizationExemption() {
        activity.runOnUiThread {
            val intent = Intent(
                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:${activity.packageName}"),
            )
            activity.startActivity(intent)
        }
    }

    @JavascriptInterface
    fun syncSchedules(payloadJson: String) {
        runCatching {
            val (alarmsJson, emergency) = LockStateStore.parsePayload(payloadJson)
            LockStateStore.saveSchedules(activity, alarmsJson, emergency)
            LockAlarmScheduler.rescheduleAll(activity)
        }
    }

    @JavascriptInterface
    fun startLockNow(reason: String) {
        val label = reason.ifBlank { "Quran Focus Lock" }
        LockStateStore.setLocked(activity, true, label)
        activity.runOnUiThread {
            LockAlarmReceiver.engageLock(activity, label)
        }
    }

    @JavascriptInterface
    fun unlockPhone() {
        speech.stop()
        LockStateStore.setLocked(activity, false)
        LockMonitorService.stop(activity)
        activity.runOnUiThread {
            onUnlockComplete?.invoke()
        }
    }

    @JavascriptInterface
    fun openEmergencyDialer(number: String) {
        speech.stop()
        val clean = LockStateStore.sanitizeEmergencyNumber(
            number.ifBlank { LockStateStore.getEmergencyNumber(activity) }
        )
        // Pause lock re-surfacing so the Android dialer / emergency call UI is never covered
        LockStateStore.grantEmergencyGrace(activity, 90_000L)
        activity.runOnUiThread {
            val dialIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$clean")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(dialIntent)
        }
    }

    @JavascriptInterface
    fun startNativeSpeech(lang: String) {
        speech.start(lang.ifBlank { "ar-SA" })
    }

    @JavascriptInterface
    fun stopNativeSpeech() {
        speech.stop()
    }

    companion object {
        const val REQ_MIC = 2001
    }
}
