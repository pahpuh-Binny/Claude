package io.github.pahpuhbinny.multiview.car

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import io.github.pahpuhbinny.multiview.MultiviewApp
import io.github.pahpuhbinny.multiview.R
import io.github.pahpuhbinny.multiview.ui.CarActivity
import io.github.pahpuhbinny.multiview.ui.formatDuration

/**
 * Keeps the car-sharing server running (with a notification) while the screen is off, so the
 * car can keep playing. Sharing stops when you tap Stop, here or in the notification.
 */
class CarShareService : Service() {

    private var server: CarServer? = null
    private var wake: PowerManager.WakeLock? = null
    private var wifi: WifiManager.WifiLock? = null
    private val listener: () -> Unit = { refreshNotification() }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            shutDown()
            stopSelf()
            return START_NOT_STICKY
        }
        if (server == null) {
            val s = CarServer(Car.share, deviceName = { Build.MODEL ?: "Phone" }, allowPeer = CarServerPeers::isLocal)
            try {
                Car.port = s.start()
            } catch (e: Exception) {
                stopSelf()
                return START_NOT_STICKY
            }
            server = s
            if (!Car.share.active) Car.share.start()
            Car.share.addListener(listener)
            holdLocks()
        }
        ServiceCompat.startForeground(
            this, NOTIFICATION_ID, build(),
            if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0
        )
        return START_NOT_STICKY
    }

    private fun build(): Notification {
        val st = Car.share.status
        val text = when {
            Car.share.connected() && st != null -> {
                val title = Car.share.item(st.itemId)?.title ?: "the car"
                "Playing $title · ${formatDuration(st.positionMs / 1000.0).ifEmpty { "0:00" }}"
            }
            else -> "Waiting for the car. Open Multiview to see the PIN."
        }
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, CarActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val stop = PendingIntent.getService(
            this, 1, Intent(this, CarShareService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, MultiviewApp.CHANNEL_CAR)
            .setSmallIcon(R.drawable.ic_cast_screen)
            .setContentTitle("Sharing to the car")
            .setContentText(text)
            .setContentIntent(open)
            .setOngoing(true)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            // The PIN is never shown here, so it can't be read off a locked screen.
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .addAction(R.drawable.ic_close, "Stop", stop)
            .build()
    }

    private var lastNotify = 0L

    private fun refreshNotification() {
        val now = System.currentTimeMillis()
        if (now - lastNotify < 2000) return
        lastNotify = now
        try {
            getSystemService(android.app.NotificationManager::class.java).notify(NOTIFICATION_ID, build())
        } catch (e: SecurityException) {
        }
    }

    @Suppress("WakelockTimeout")
    private fun holdLocks() {
        wake = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Multiview:car").apply {
            setReferenceCounted(false)
            acquire(4 * 60 * 60 * 1000L)
        }
        val wm = applicationContext.getSystemService(WifiManager::class.java)
        @Suppress("DEPRECATION")
        val mode = if (Build.VERSION.SDK_INT >= 29) WifiManager.WIFI_MODE_FULL_LOW_LATENCY else WifiManager.WIFI_MODE_FULL_HIGH_PERF
        wifi = wm?.createWifiLock(mode, "Multiview:car")?.apply {
            setReferenceCounted(false)
            acquire()
        }
    }

    private fun shutDown() {
        Car.share.removeListener(listener)
        server?.stop()
        server = null
        Car.port = 0
        if (Car.share.active) Car.share.stop()
        wake?.let { if (it.isHeld) it.release() }
        wake = null
        wifi?.let { if (it.isHeld) it.release() }
        wifi = null
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    }

    override fun onDestroy() {
        shutDown()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val NOTIFICATION_ID = 43
        private const val ACTION_STOP = "stop"

        fun start(context: Context) {
            ContextCompat.startForegroundService(context.applicationContext, Intent(context.applicationContext, CarShareService::class.java))
        }

        fun stop(context: Context) {
            context.applicationContext.startService(Intent(context.applicationContext, CarShareService::class.java).setAction(ACTION_STOP))
        }
    }
}
