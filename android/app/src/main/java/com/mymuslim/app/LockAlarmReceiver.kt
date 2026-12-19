package com.mymuslim.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

class LockAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val reason = intent.getStringExtra(EXTRA_REASON) ?: "Scheduled Quran Lock"
        LockStateStore.setLocked(context, true, reason)
        // Queue the next occurrence immediately
        LockAlarmScheduler.rescheduleAll(context)
        engageLock(context, reason)
    }

    companion object {
        const val EXTRA_REASON = "extra_lock_reason"
        const val EXTRA_SCHEDULE_ID = "extra_schedule_id"

        fun engageLock(context: Context, reason: String) {
            val serviceIntent = Intent(context, LockMonitorService::class.java).apply {
                putExtra(EXTRA_REASON, reason)
            }
            ContextCompat.startForegroundService(context, serviceIntent)
            LockActivity.launch(context, reason)
        }
    }
}
