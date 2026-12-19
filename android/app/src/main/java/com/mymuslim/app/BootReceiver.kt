package com.mymuslim.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        LockAlarmScheduler.rescheduleAll(context)
        if (LockStateStore.isLocked(context)) {
            LockAlarmReceiver.engageLock(context, LockStateStore.getLockReason(context))
        }
    }
}
