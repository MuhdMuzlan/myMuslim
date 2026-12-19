package com.mymuslim.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class ScheduledLockAlarm(
    val id: String,
    val label: String,
    val hour: Int,
    val minute: Int,
    val days: List<Int>,
)

object LockStateStore {
    private const val PREFS = "mymuslim_phone_lock"
    private const val KEY_ALARMS = "alarms_json"
    private const val KEY_EMERGENCY = "emergency_number"
    private const val KEY_LOCKED = "is_locked"
    private const val KEY_REASON = "lock_reason"
    private const val KEY_GRACE_UNTIL = "emergency_grace_until"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun saveSchedules(context: Context, alarmsJson: String, emergencyNumber: String) {
        prefs(context).edit()
            .putString(KEY_ALARMS, alarmsJson)
            .putString(KEY_EMERGENCY, sanitizeEmergencyNumber(emergencyNumber))
            .apply()
    }

    fun getSchedules(context: Context): List<ScheduledLockAlarm> {
        val raw = prefs(context).getString(KEY_ALARMS, null) ?: return emptyList()
        return runCatching {
            val array = JSONArray(raw)
            buildList {
                for (i in 0 until array.length()) {
                    val obj = array.optJSONObject(i) ?: continue
                    val id = obj.optString("id").trim()
                    if (id.isEmpty()) continue
                    val hour = obj.optInt("hour", -1)
                    val minute = obj.optInt("minute", -1)
                    if (hour !in 0..23 || minute !in 0..59) continue
                    val daysArr = obj.optJSONArray("days")
                    val days = buildList {
                        if (daysArr != null) {
                            for (d in 0 until daysArr.length()) {
                                val v = daysArr.optInt(d, -1)
                                if (v in 0..6) add(v)
                            }
                        }
                    }
                    if (days.isEmpty()) continue
                    add(
                        ScheduledLockAlarm(
                            id = id,
                            label = obj.optString("label", "Quran Lock").ifBlank { "Quran Lock" },
                            hour = hour,
                            minute = minute,
                            days = days.distinct().sorted(),
                        )
                    )
                }
            }
        }.getOrDefault(emptyList())
    }

    fun getEmergencyNumber(context: Context): String =
        sanitizeEmergencyNumber(prefs(context).getString(KEY_EMERGENCY, "999") ?: "999")

    fun setLocked(context: Context, locked: Boolean, reason: String = "Scheduled Quran Lock") {
        val editor = prefs(context).edit().putBoolean(KEY_LOCKED, locked)
        if (locked) {
            editor.putString(KEY_REASON, reason.ifBlank { "Scheduled Quran Lock" })
        } else {
            editor.remove(KEY_REASON).putLong(KEY_GRACE_UNTIL, 0L)
        }
        editor.apply()
    }

    fun isLocked(context: Context): Boolean =
        prefs(context).getBoolean(KEY_LOCKED, false)

    fun getLockReason(context: Context): String =
        prefs(context).getString(KEY_REASON, "Scheduled Quran Lock") ?: "Scheduled Quran Lock"

    fun grantEmergencyGrace(context: Context, durationMs: Long = 90_000L) {
        prefs(context).edit()
            .putLong(KEY_GRACE_UNTIL, System.currentTimeMillis() + durationMs)
            .apply()
    }

    fun isInEmergencyGrace(context: Context): Boolean =
        System.currentTimeMillis() < prefs(context).getLong(KEY_GRACE_UNTIL, 0L)

    fun parsePayload(payloadJson: String): Pair<String, String> {
        val obj = JSONObject(payloadJson)
        val alarms = obj.optJSONArray("alarms")?.toString() ?: "[]"
        val emergency = sanitizeEmergencyNumber(obj.optString("emergencyNumber", "999"))
        return alarms to emergency
    }

    fun sanitizeEmergencyNumber(input: String): String {
        val cleaned = input.filter { it.isDigit() || it == '+' || it == '*' || it == '#' }.take(16)
        return cleaned.ifEmpty { "999" }
    }
}
