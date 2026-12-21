package dev.hackdaytiu.codeserver.termux

import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.jcraft.jsch.ChannelShell
import com.jcraft.jsch.HostKey
import com.jcraft.jsch.HostKeyRepository
import com.jcraft.jsch.JSch
import com.jcraft.jsch.Session
import com.jcraft.jsch.UserInfo
import java.io.File
import java.io.OutputStream
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.Properties
import java.util.concurrent.Executors

/**
 * Built-in SSH PTY terminal engine powered by mwiede/jsch.
 * Uses Trust-On-First-Use (TOFU) host key verification backed by known_hosts:
 * - Saves the host key fingerprint on first connect.
 * - Rejects connections with HOST_KEY_CHANGED if a stored host key changes,
 *   unless the user explicitly confirms updating it (acceptChangedHostKey = true).
 */
class DirectSshModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "DirectSsh"

    private val executor = Executors.newCachedThreadPool()
    @Volatile private var session: Session? = null
    @Volatile private var channel: ChannelShell? = null
    @Volatile private var stdin: OutputStream? = null
    @Volatile private var readerActive = false

    private val knownHostsFile: File
        get() = File(reactContext.filesDir, "known_hosts").apply {
            if (!exists()) createNewFile()
        }

    private fun fingerprintSha256(keyBytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(keyBytes)
        val b64 = Base64.encodeToString(digest, Base64.NO_WRAP or Base64.NO_PADDING)
        return "SHA256:$b64"
    }

    private fun emit(eventName: String, payload: com.facebook.react.bridge.WritableMap) {
        if (!reactContext.hasActiveReactInstance()) return
        reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, payload)
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required by NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required by NativeEventEmitter
    }

    @ReactMethod
    fun connect(config: ReadableMap, promise: Promise) {
        val host = config.getString("host")?.trim() ?: ""
        val port = if (config.hasKey("port") && !config.isNull("port")) config.getInt("port") else 22
        val username = config.getString("username")?.trim() ?: ""
        val password = if (config.hasKey("password") && !config.isNull("password")) config.getString("password") else null
        val privateKey = if (config.hasKey("privateKey") && !config.isNull("privateKey")) config.getString("privateKey") else null
        val acceptChangedHostKey =
            config.hasKey("acceptChangedHostKey") &&
                !config.isNull("acceptChangedHostKey") &&
                config.getBoolean("acceptChangedHostKey")

        if (host.isEmpty() || username.isEmpty()) {
            promise.reject("SSH_INVALID_CONFIG", "Host and username are required.")
            return
        }

        disconnectInternal()

        executor.execute {
            try {
                val jsch = JSch()
                jsch.setKnownHosts(knownHostsFile.absolutePath)

                if (!privateKey.isNullOrBlank()) {
                    val keyBytes = privateKey.trim().toByteArray(StandardCharsets.UTF_8)
                    jsch.addIdentity("codeserver-key", keyBytes, null, null)
                }

                val newSession = jsch.getSession(username, host, port)
                if (!password.isNullOrBlank()) {
                    newSession.setPassword(password)
                }

                val props = Properties().apply {
                    put("StrictHostKeyChecking", "ask")
                    put("PreferredAuthentications", "publickey,keyboard-interactive,password")
                }
                newSession.setConfig(props)
                newSession.serverAliveInterval = 20_000

                // Track TOFU host key verification state
                val hostKeyId = if (port == 22) host else "[$host]:$port"
                var hostKeyChangedMessage: String? = null

                newSession.userInfo = object : UserInfo {
                    override fun getPassphrase(): String? = null
                    override fun getPassword(): String? = password
                    override fun promptPassword(message: String?): Boolean = !password.isNullOrBlank()
                    override fun promptPassphrase(message: String?): Boolean = false
                    override fun showMessage(message: String?) {}

                    override fun promptYesNo(message: String?): Boolean {
                        val repo = jsch.hostKeyRepository
                        val serverKey = newSession.hostKey ?: return false
                        val check = repo.check(hostKeyId, serverKey.key.toByteArray(StandardCharsets.UTF_8))
                        val newFp = fingerprintSha256(
                            Base64.decode(serverKey.key, Base64.DEFAULT)
                        )

                        return when (check) {
                            HostKeyRepository.OK -> true
                            HostKeyRepository.NOT_INCLUDED -> {
                                // Trust on first use (TOFU): save host key to known_hosts
                                try {
                                    val hk = HostKey(
                                        hostKeyId,
                                        Base64.decode(serverKey.key, Base64.DEFAULT)
                                    )
                                    repo.add(hk, this)
                                    emit(
                                        "DirectSshHostKeySaved",
                                        Arguments.createMap().apply {
                                            putString("host", hostKeyId)
                                            putString("fingerprint", newFp)
                                        }
                                    )
                                } catch (_: Exception) {
                                    // Still allow save attempt to be surfaced; do not silently bypass changed keys
                                }
                                true
                            }
                            HostKeyRepository.CHANGED -> {
                                if (acceptChangedHostKey) {
                                    try {
                                        repo.remove(hostKeyId, null)
                                        val hk = HostKey(
                                            hostKeyId,
                                            Base64.decode(serverKey.key, Base64.DEFAULT)
                                        )
                                        repo.add(hk, this)
                                    } catch (_: Exception) {
                                    }
                                    true
                                } else {
                                    hostKeyChangedMessage =
                                        "WARNING: Host key for $hostKeyId has CHANGED! New fingerprint: $newFp. Someone may be intercepting this connection."
                                    false
                                }
                            }
                            else -> false
                        }
                    }
                }

                try {
                    newSession.connect(15_000)
                } catch (connErr: Exception) {
                    val changedMsg = hostKeyChangedMessage
                    if (changedMsg != null) {
                        promise.reject("HOST_KEY_CHANGED", changedMsg)
                        return@execute
                    }
                    val msg = connErr.message ?: ""
                    if (msg.contains("HostKey has been changed", ignoreCase = true)) {
                        val serverKey = newSession.hostKey
                        val fpNote = if (serverKey != null) {
                            " New fingerprint: ${
                                fingerprintSha256(Base64.decode(serverKey.key, Base64.DEFAULT))
                            }."
                        } else {
                            ""
                        }
                        promise.reject(
                            "HOST_KEY_CHANGED",
                            "WARNING: Host key for $hostKeyId has CHANGED!$fpNote Someone may be intercepting this connection."
                        )
                        return@execute
                    }
                    throw connErr
                }

                val newChannel = newSession.openChannel("shell") as ChannelShell
                newChannel.setPty(true)
                newChannel.setPtyType("xterm-256color")
                val inputStream = newChannel.inputStream
                val outputStream = newChannel.outputStream
                newChannel.connect(15_000)

                session = newSession
                channel = newChannel
                stdin = outputStream
                readerActive = true

                val connectPayload = Arguments.createMap().apply {
                    putString("host", host)
                    putInt("port", port)
                    putString("username", username)
                }
                emit("DirectSshConnected", connectPayload)

                val ok = Arguments.createMap().apply {
                    putBoolean("ok", true)
                    putString("host", host)
                }
                promise.resolve(ok)

                val buffer = ByteArray(8192)
                while (readerActive && !newChannel.isClosed) {
                    val read = inputStream.read(buffer)
                    if (read == -1) break
                    if (read > 0) {
                        val chunk = String(buffer, 0, read, StandardCharsets.UTF_8)
                        val dataPayload = Arguments.createMap().apply {
                            putString("data", chunk)
                        }
                        emit("DirectSshData", dataPayload)
                    }
                }
            } catch (e: Exception) {
                if (readerActive) {
                    val errPayload = Arguments.createMap().apply {
                        putString("message", e.message ?: "SSH connection error")
                    }
                    emit("DirectSshError", errPayload)
                } else {
                    try {
                        promise.reject("SSH_CONNECT_FAILED", e.message ?: "SSH connection failed", e)
                    } catch (_: Exception) {
                        // Already settled
                    }
                }
            } finally {
                val wasActive = readerActive
                disconnectInternal()
                if (wasActive) {
                    emit("DirectSshClosed", Arguments.createMap())
                }
            }
        }
    }

    @ReactMethod
    fun send(data: String, promise: Promise) {
        val out = stdin
        if (out == null || channel?.isConnected != true) {
            promise.reject("SSH_NOT_CONNECTED", "Built-in SSH terminal is not connected.")
            return
        }
        executor.execute {
            try {
                out.write(data.toByteArray(StandardCharsets.UTF_8))
                out.flush()
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("SSH_SEND_FAILED", e.message ?: "Failed to send input", e)
            }
        }
    }

    @ReactMethod
    fun resize(cols: Int, rows: Int) {
        try {
            channel?.setPtySize(cols.coerceAtLeast(20), rows.coerceAtLeast(8), 0, 0)
        } catch (_: Exception) {
            // ignore
        }
    }

    @ReactMethod
    fun disconnect(promise: Promise) {
        executor.execute {
            disconnectInternal()
            promise.resolve(true)
        }
    }

    private fun disconnectInternal() {
        readerActive = false
        try {
            stdin?.close()
        } catch (_: Exception) {
        }
        stdin = null
        try {
            channel?.disconnect()
        } catch (_: Exception) {
        }
        channel = null
        try {
            session?.disconnect()
        } catch (_: Exception) {
        }
        session = null
    }
}
