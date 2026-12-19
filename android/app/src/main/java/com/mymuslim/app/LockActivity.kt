package com.mymuslim.app

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class LockActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var speech: NativeSpeechController

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        configureLockWindow()

        webView = WebView(this)
        setContentView(webView)

        speech = NativeSpeechController(this) { webView }
        val bridge = AndroidBridge(
            activity = this,
            speech = speech,
            onUnlockComplete = { finishAndRemoveTask() },
        )

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            databaseEnabled = true
        }
        webView.addJavascriptInterface(bridge, "MyMuslimAndroid")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                request.grant(request.resources)
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest,
            ): Boolean {
                val url = request.url.toString()
                if (url.startsWith("tel:")) {
                    bridge.openEmergencyDialer(url.removePrefix("tel:"))
                    return true
                }
                return false
            }
        }

        // Prevent Back button from dismissing an active recitation lock
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!LockStateStore.isLocked(this@LockActivity)) {
                    finish()
                }
            }
        })

        loadLockUrl(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        loadLockUrl(intent)
    }

    override fun onResume() {
        super.onResume()
        isForeground = true
        hideSystemBars()
    }

    override fun onPause() {
        isForeground = false
        super.onPause()
    }

    override fun onDestroy() {
        isForeground = false
        if (::speech.isInitialized) speech.stop()
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }

    private fun loadLockUrl(intent: Intent?) {
        val reason = intent?.getStringExtra(LockAlarmReceiver.EXTRA_REASON)
            ?: LockStateStore.getLockReason(this)
        val encodedReason = Uri.encode(reason)
        webView.loadUrl("${BuildConfig.APP_URL}/lock?active=1&reason=$encodedReason")
    }

    private fun configureLockWindow() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemBars()
    }

    private fun hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    companion object {
        @Volatile
        var isForeground: Boolean = false

        fun createIntent(context: Context, reason: String): Intent =
            Intent(context, LockActivity::class.java).apply {
                putExtra(LockAlarmReceiver.EXTRA_REASON, reason)
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
            }

        fun launch(context: Context, reason: String) {
            context.startActivity(createIntent(context, reason))
        }
    }
}
