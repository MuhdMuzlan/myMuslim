package com.mymuslim.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import java.util.Calendar

object LockAlarmScheduler {
    private const val MAX_SLOTS = 12
    private const val REQUEST_BASE = 41_000

    fun rescheduleAll(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancelAll(context, alarmManager)

        val schedules = LockStateStore.getSchedules(context).take(MAX_SLOTS)
        val now = System.currentTimeMillis()

        schedules.forEachIndexed { index, item ->
            val triggerAt = nextTriggerMillis(item, now) ?: return@forEachIndexed
            val pending = buildPendingIntent(context, REQUEST_BASE + index, item)
            val showIntent = PendingIntent.getActivity(
                context,
                REQUEST_BASE + 100 + index,
                Intent(context, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

            try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setAlarmClock(
                        AlarmManager.AlarmClockInfo(triggerAt, showIntent),
                        pending,
                    )
                } else {
                    alarmManager.setAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        triggerAt,
                        pending,
                    )
                }
            } catch (_: SecurityException) {
                alarmManager.setAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    triggerAt,
                    pending,
                )
            }
        }
    }

    private fun cancelAll(context: Context, alarmManager: AlarmManager) {
        for (i in 0 until MAX_SLOTS) {
            val intent = Intent(context, LockAlarmReceiver::class.java)
            val existing = PendingIntent.getBroadcast(
                context,
                REQUEST_BASE + i,
                intent,
                PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
            )
            if (existing != null) {
                alarmManager.cancel(existing)
                existing.cancel()
            }
        }
    }

    private fun buildPendingIntent(
        context: Context,
        requestCode: Int,
        item: ScheduledLockAlarm,
    ): PendingIntent {
        val intent = Intent(context, LockAlarmReceiver::class.java).apply {
            putExtra(LockAlarmReceiver.EXTRA_REASON, item.label)
            putExtra(LockAlarmReceiver.EXTRA_SCHEDULE_ID, item.id)
        }
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    /**
     * Web days use JS getDay() convention (0=Sun..6=Sat);
     * Calendar.DAY_OF_WEEK uses 1=Sun..7=Sat.
     */
    private fun nextTriggerMillis(item: ScheduledLockAlarm, nowMs: Long): Long? {
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMs
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            set(Calendar.HOUR_OF_DAY, item.hour)
            set(Calendar.MINUTE, item.minute)
        }
        for (offset in 0..7) {
            val candidate = (cal.clone() as Calendar).apply {
                add(Calendar.DAY_OF_YEAR, offset)
            }
            val jsDay = candidate.get(Calendar.DAY_OF_WEEK) - 1
            if (jsDay in item.days && candidate.timeInMillis > nowMs + 1_000L) {
                return candidate.timeInMillis
            }
        }
        return null
    }
}
