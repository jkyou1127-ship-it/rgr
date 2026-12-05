package com.beatlog.app

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.os.Build
import android.widget.Toast
import java.net.HttpURLConnection
import java.net.URL

/**
 * 새 APK 를 받아 설치한다 (ControlPad 의 Updater 와 같은 방식).
 * 어느 채널 · 어느 버전을 받을지는 웹 화면(js/updater.js)이 release/<채널>/apk.json 을 보고 정한다.
 */
object Updater {
    const val ALLOWED_BASE = "https://raw.githubusercontent.com/jkyou1127-ship-it/rg-mtsg/"
    private const val ACTION = "com.beatlog.app.INSTALL_STATUS"
    private var receiverRegistered = false

    fun download(a: MainActivity, url: String) {
        Thread {
            val result = runCatching {
                val apk = fetch(url) { p -> a.runOnUiThread { a.callJs("__beatlogUpdateProgress", p.toString()) } }
                install(a.applicationContext, apk)
            }
            a.runOnUiThread {
                result.exceptionOrNull()?.let { a.callJs("__beatlogUpdateError", it.message ?: "알 수 없는 오류") }
            }
        }.start()
    }

    private fun fetch(url: String, onProgress: (Int) -> Unit): ByteArray {
        // 캐시된 옛 파일을 받지 않도록 주소에 시각을 붙인다.
        val c = URL(url + "?t=" + System.currentTimeMillis()).openConnection() as HttpURLConnection
        c.connectTimeout = 10000; c.readTimeout = 30000
        try {
            if (c.responseCode != 200) error("HTTP " + c.responseCode)
            val total = c.contentLength
            val out = java.io.ByteArrayOutputStream()
            val buf = ByteArray(64 * 1024)
            c.inputStream.use { input ->
                while (true) {
                    val n = input.read(buf)
                    if (n < 0) break
                    out.write(buf, 0, n)
                    if (total > 0) onProgress(out.size() * 100 / total)
                }
            }
            return out.toByteArray()
        } finally {
            c.disconnect()
        }
    }

    /**
     * 시스템 설치 화면을 띄운다. 처음에는 '이 출처 허용'을 물을 수 있다.
     * 안드로이드 12 이상에서는 이 앱이 스스로 설치한 적이 있으면(두 번째 업데이트부터) 확인 없이 설치된다.
     */
    private fun install(ctx: Context, apk: ByteArray) {
        registerReceiver(ctx)
        val installer = ctx.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(ctx.packageName)
        if (Build.VERSION.SDK_INT >= 31) {
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = installer.createSession(params)
        installer.openSession(id).use { session ->
            session.openWrite("BEATLOG.apk", 0, apk.size.toLong()).use { out ->
                out.write(apk)
                session.fsync(out)
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            val pi = PendingIntent.getBroadcast(ctx, id, Intent(ACTION).setPackage(ctx.packageName), flags)
            session.commit(pi.intentSender)
        }
    }

    private fun registerReceiver(ctx: Context) {
        if (receiverRegistered) return
        receiverRegistered = true
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) {
                when (val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
                    PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                        @Suppress("DEPRECATION")
                        val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
                        runCatching { c.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                    }
                    PackageInstaller.STATUS_SUCCESS -> {}
                    PackageInstaller.STATUS_FAILURE_ABORTED -> {}   // 사용자가 취소
                    else -> Toast.makeText(c, "설치하지 못했습니다 ($status): " +
                        (intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: ""), Toast.LENGTH_LONG).show()
                }
            }
        }
        if (Build.VERSION.SDK_INT >= 33) {
            ctx.registerReceiver(receiver, IntentFilter(ACTION), Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            ctx.registerReceiver(receiver, IntentFilter(ACTION))
        }
    }
}
