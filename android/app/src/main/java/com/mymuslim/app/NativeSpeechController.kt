package com.mymuslim.app

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.webkit.WebView
import org.json.JSONObject

class NativeSpeechController(
    private val context: Context,
    private val webViewProvider: () -> WebView?,
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null

    fun start(lang: String = "ar-SA") {
        mainHandler.post {
            stopInternal()
            if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                dispatch(JSONObject().put("type", "error").put("error", "unsupported"))
                return@post
            }

            val sr = SpeechRecognizer.createSpeechRecognizer(context)
            sr.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    dispatch(JSONObject().put("type", "start"))
                }

                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}

                override fun onError(error: Int) {
                    when (error) {
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                            dispatch(JSONObject().put("type", "error").put("error", "denied"))
                        SpeechRecognizer.ERROR_NO_MATCH,
                        SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                            dispatch(JSONObject().put("type", "end"))
                        else ->
                            dispatch(JSONObject().put("type", "error").put("error", "error-$error"))
                    }
                }

                override fun onResults(results: Bundle?) {
                    val text = results
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        .orEmpty()
                    if (text.isNotEmpty()) {
                        dispatch(
                            JSONObject()
                                .put("type", "result")
                                .put("finalText", text)
                                .put("interimText", "")
                        )
                    }
                    dispatch(JSONObject().put("type", "end"))
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    val text = partialResults
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        .orEmpty()
                    if (text.isNotEmpty()) {
                        dispatch(
                            JSONObject()
                                .put("type", "result")
                                .put("finalText", "")
                                .put("interimText", text)
                        )
                    }
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })

            recognizer = sr
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(
                    RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM,
                )
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang.ifBlank { "ar-SA" })
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang.ifBlank { "ar-SA" })
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            }
            sr.startListening(intent)
        }
    }

    fun stop() {
        mainHandler.post { stopInternal() }
    }

    private fun stopInternal() {
        recognizer?.let {
            runCatching { it.cancel() }
            runCatching { it.destroy() }
        }
        recognizer = null
    }

    private fun dispatch(payload: JSONObject) {
        val js = "window.__myMuslimDispatchSpeech && window.__myMuslimDispatchSpeech(${payload});"
        mainHandler.post {
            webViewProvider()?.evaluateJavascript(js, null)
        }
    }
}
