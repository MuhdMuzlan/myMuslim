package com.mymuslim.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import androidx.core.app.NotificationCompat

class LockMonitorService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var currentReason = "Scheduled Quran Lock"

    private val watchdog = object : Runnable {
        override fun run() {
            if (!LockStateStore.isLocked(this@LockMonitorService)) {
                stopSelf()
                return
            }
            val inGrace = LockStateStore.isInEmergencyGrace(this@LockMonitorService)
            if (!inGrace && !LockActivity.isForeground && Settings.canDrawOverlays(this@LockMonitorService)) {
                LockActivity.launch(this@LockMonitorService, currentReason)
            }
            handler.postDelayed(this, CHECK_INTERVAL_MS)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        currentReason = intent?.getStringExtra(LockAlarmReceiver.EXTRA_REASON)
            ?: LockStateStore.getLockReason(this)

        ensureChannel()
        val notification = buildNotification(currentReason)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        handler.removeCallbacks(watchdog)
        handler.postDelayed(watchdog, CHECK_INTERVAL_MS)
        return START_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacks(watchdog)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun ensureChannel() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Recitation Phone Lock",
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = "Keeps the Quran recitation screen active until you finish reciting."
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(reason: String): Notification {
        val fullScreenIntent = LockActivity.createIntent(this, reason)
        val pending = PendingIntent.getActivity(
            this,
            9001,
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setContentTitle("myMuslim Phone Lock Active")
            .setContentText("$reason — recite to unlock")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setFullScreenIntent(pending, true)
            .setContentIntent(pending)
            .build()
    }

    companion object {
        private const val CHANNEL_ID = "mymuslim_recitation_lock"
        private const val NOTIFICATION_ID = 9042
        private const val CHECK_INTERVAL_MS = 1_500L

        fun stop(context: Context) {
            context.stopService(Intent(context, LockMonitorService::class.java))
        }
    }
}
