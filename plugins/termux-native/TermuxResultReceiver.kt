package dev.hackdaytiu.codeserver.termux

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.facebook.react.bridge.Arguments

/**
 * Receives Termux RUN_COMMAND execution results via PendingIntent broadcast
 * and forwards stdout, stderr, and exitCode directly back into CodeServer.
 */
class TermuxResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
        if (intent == null) return
        val execId = intent.getStringExtra(EXTRA_EXEC_ID) ?: ""
        val resultBundle = intent.getBundleExtra("result")

        val payload = Arguments.createMap().apply {
            putString("execId", execId)
            putString("stdout", resultBundle?.getString("stdout") ?: "")
            putString("stderr", resultBundle?.getString("stderr") ?: "")
            putInt("exitCode", resultBundle?.getInt("exitCode", -1) ?: -1)
            putInt("err", resultBundle?.getInt("err", 0) ?: 0)
            putString("errmsg", resultBundle?.getString("errmsg") ?: "")
        }

        TermuxBridgeModule.emitResult(payload)
    }

    companion object {
        const val ACTION_RESULT = "dev.hackdaytiu.codeserver.TERMUX_RESULT"
        const val EXTRA_EXEC_ID = "exec_id"
    }
}
