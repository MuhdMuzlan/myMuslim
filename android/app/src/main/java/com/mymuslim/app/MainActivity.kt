package com.mymuslim.app

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var speech: NativeSpeechController

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (LockStateStore.isLocked(this)) {
            LockActivity.launch(this, LockStateStore.getLockReason(this))
            return
        }

        webView = WebView(this)
        setContentView(webView)

        speech = NativeSpeechController(this) { webView }
        val bridge = AndroidBridge(this, speech)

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
                val baseHost = Uri.parse(BuildConfig.APP_URL).host
                if (request.url.host != baseHost) {
                    startActivity(Intent(Intent.ACTION_VIEW, request.url))
                    return true
                }
                return false
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })

        webView.loadUrl(BuildConfig.APP_URL)
    }

    override fun onResume() {
        super.onResume()
        if (LockStateStore.isLocked(this) && !LockStateStore.isInEmergencyGrace(this)) {
            LockActivity.launch(this, LockStateStore.getLockReason(this))
        }
    }

    override fun onDestroy() {
        if (::speech.isInitialized) speech.stop()
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
