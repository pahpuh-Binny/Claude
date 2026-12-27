package io.github.pahpuhbinny.cablelab.device

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import io.github.pahpuhbinny.cablelab.MainActivity
import io.github.pahpuhbinny.cablelab.LabApp
import io.github.pahpuhbinny.cablelab.R
import io.github.pahpuhbinny.cablelab.core.Alert
import io.github.pahpuhbinny.cablelab.core.Plug
import io.github.pahpuhbinny.cablelab.core.Sample
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/** Keeps watching temperature and charging while the app is closed. */
class GuardianService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val monitor get() = (application as LabApp).monitor
    private lateinit var nm: NotificationManager

    override fun onBind(i: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(LIVE, "Live charging status", NotificationManager.IMPORTANCE_LOW))
        nm.createNotificationChannel(NotificationChannel(NOTICE, "Charging notices", NotificationManager.IMPORTANCE_DEFAULT))
        nm.createNotificationChannel(NotificationChannel(ALARM, "Danger alarms", NotificationManager.IMPORTANCE_HIGH).apply {
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
            enableVibration(true); vibrationPattern = longArrayOf(0, 600, 300, 600, 300, 600)
        })
        ServiceCompat.startForeground(this, 1, live(monitor.sample.value),
            if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0)
        monitor.serviceRunning(true)
        scope.launch {
            monitor.sample.map(::line).distinctUntilChanged().collect { nm.notify(1, live(monitor.sample.value)) }
        }
        scope.launch { monitor.alerts.collect(::raise) }
    }

    override fun onStartCommand(i: Intent?, flags: Int, id: Int) = START_STICKY

    override fun onDestroy() {
        monitor.serviceRunning(false)
        scope.cancel()
        super.onDestroy()
    }

    private fun open() = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)

    private fun line(s: Sample): Pair<String, String> {
        val temp = "%.0f°C".format(s.tempC)
        return if (s.plug == Plug.NONE) "Watching, not plugged in" to "${s.level}%, $temp"
        else (s.watts?.let { "%.1f W".format(it) } ?: s.plug.label) + " into the battery" to
            "${s.plug.label}, ${s.level}%, $temp" + (s.minutesToFull?.let { ", full in ${duration(it)}" } ?: "")
    }

    private fun live(s: Sample): Notification = line(s).let { (a, b) ->
        NotificationCompat.Builder(this, LIVE).setSmallIcon(R.drawable.ic_shield).setContentTitle(a).setContentText(b)
            .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setContentIntent(open()).build()
    }

    private fun raise(a: Alert) {
        val loud = a.kind.severe && monitor.store.guard.soundAlarm
        val n = NotificationCompat.Builder(this, if (loud) ALARM else NOTICE).setSmallIcon(R.drawable.ic_shield)
            .setContentTitle(a.title).setContentText(a.detail).setStyle(NotificationCompat.BigTextStyle().bigText(a.detail))
            .setCategory(if (loud) NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_STATUS)
            .setAutoCancel(true).setContentIntent(open()).build()
        // Keep sounding until the user looks at it.
        if (loud) n.flags = n.flags or Notification.FLAG_INSISTENT
        nm.notify(100 + a.kind.ordinal, n)
    }

    companion object {
        private const val LIVE = "live"
        private const val NOTICE = "notice"
        private const val ALARM = "alarm"

        fun set(ctx: Context, on: Boolean) {
            val i = Intent(ctx, GuardianService::class.java)
            if (on) ContextCompat.startForegroundService(ctx, i) else ctx.stopService(i)
        }
    }
}

fun duration(min: Int) = if (min < 60) "$min min" else "${min / 60} h" + if (min % 60 > 0) " ${min % 60} min" else ""

/** Restarts the guardian after a reboot or app update if it was on. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action != Intent.ACTION_BOOT_COMPLETED && i.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        if (Store(c).guardOn) runCatching { GuardianService.set(c, true) }
    }
}
