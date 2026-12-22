package com.tzilumdaf.camera

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.content.ContextCompat
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import kotlin.concurrent.thread

/**
 * מוסר תמונה אחת לתוסף דרך 127.0.0.1, ונסגר. רץ לכל היותר שתי דקות אחרי צילום;
 * בלי שירות חזית אנדרואיד היה מקפיא את האפליקציה ברגע שאוצריא חוזרת למסך.
 */
class PhotoService : Service() {
    private var server: ServerSocket? = null
    private val main = Handler(Looper.getMainLooper())
    private val giveUp = Runnable { stopSelf() }

    @Volatile private var photo: File? = null
    @Volatile private var nonce: String? = null
    @Volatile private var ready = false

    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        showNotification()
        val f = i?.getStringExtra("file")?.let(::File)
        if (f == null || !f.exists()) {
            stopSelf()
            return START_NOT_STICKY
        }
        ready = false
        photo = f
        nonce = i.getStringExtra("nonce")
        main.removeCallbacks(giveUp)
        main.postDelayed(giveUp, LIFE_MS)
        if (server == null) listen()
        thread {
            Photos.shrink(f)
            if (photo == f) ready = true
        }
        return START_NOT_STICKY
    }

    private fun listen() {
        thread {
            try {
                val s = ServerSocket(PORT, 8, InetAddress.getByName("127.0.0.1"))
                server = s
                while (!s.isClosed) {
                    val c = s.accept()
                    thread { runCatching { c.use(::serve) } }
                }
            } catch (_: Exception) {
                main.post { stopSelf() }
            }
        }
    }

    private fun serve(c: Socket) {
        c.soTimeout = 5000
        val r = c.getInputStream().bufferedReader(Charsets.ISO_8859_1)
        val line = r.readLine() ?: return
        while (true) if (r.readLine().isNullOrEmpty()) break
        val f = photo
        when (HttpReply.decide(line, nonce, ready && f != null && f.exists())) {
            HttpReply.Kind.HELLO -> text(c, "200 OK", "{\"app\":\"daf-camera\",\"version\":1,\"ready\":$ready}")
            HttpReply.Kind.WAIT -> text(c, "503 Service Unavailable", "{\"wait\":true}")
            HttpReply.Kind.DENIED -> text(c, "403 Forbidden", "{}")
            HttpReply.Kind.UNKNOWN -> text(c, "404 Not Found", "{}")
            HttpReply.Kind.PHOTO -> {
                val out = c.getOutputStream()
                out.write(head("200 OK", "image/jpeg", f!!.length()))
                f.inputStream().use { it.copyTo(out) }
                out.flush()
                // נמסרה: אין סיבה להשאיר עותק או להמשיך לרוץ.
                main.postDelayed({ if (photo == f) stopSelf() }, 1500)
            }
        }
    }

    private fun text(c: Socket, status: String, body: String) {
        val b = body.toByteArray()
        c.getOutputStream().apply { write(head(status, "application/json", b.size.toLong())); write(b); flush() }
    }

    private fun head(status: String, type: String, len: Long) =
        "HTTP/1.1 $status\r\nContent-Type: $type\r\nContent-Length: $len\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n".toByteArray()

    private fun showNotification() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val b = if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(NotificationChannel("photo", "מסירת התמונה לאוצריא", NotificationManager.IMPORTANCE_LOW))
            Notification.Builder(this, "photo")
        } else {
            @Suppress("DEPRECATION") Notification.Builder(this)
        }
        val n = b.setSmallIcon(R.drawable.ic_stat).setContentTitle("מעביר את התמונה לאוצריא").build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE) else startForeground(1, n)
    }

    override fun onTimeout(startId: Int) = stopSelf()

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        runCatching { server?.close() }
        Photos.clean(this)
        super.onDestroy()
    }

    companion object {
        const val PORT = 45881
        private const val LIFE_MS = 120_000L

        fun start(c: Context, f: File, nonce: String?) = ContextCompat.startForegroundService(
            c, Intent(c, PhotoService::class.java).putExtra("file", f.path).putExtra("nonce", nonce),
        )
    }
}
