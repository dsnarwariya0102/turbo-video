package com.turbovideo

import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.SurfaceView
import android.view.TextureView
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.bridge.WritableMap
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.atomic.AtomicBoolean

@UnstableApi
class TurboVideoModuleImpl(private val reactContext: ReactApplicationContext) {
    fun seekTo(reactTag: Double, positionMs: Double) {
        UiThreadUtil.runOnUiThread {
            PlayerRegistry.get(reactTag.toInt())?.seekToMs(positionMs)
        }
    }

    fun stepBy(reactTag: Double, deltaMs: Double) {
        UiThreadUtil.runOnUiThread {
            val view = PlayerRegistry.get(reactTag.toInt()) ?: return@runOnUiThread
            val next = (view.currentPositionMs() + deltaMs).coerceAtLeast(0.0)
            view.seekToMs(next)
        }
    }

    fun enterPictureInPicture(reactTag: Double) {
        UiThreadUtil.runOnUiThread {
            PlayerRegistry.get(reactTag.toInt())?.enterPip()
        }
    }

    fun exitPictureInPicture(reactTag: Double) {
        UiThreadUtil.runOnUiThread {
            PlayerRegistry.get(reactTag.toInt())?.exitPip()
        }
    }

    fun reload(reactTag: Double) {
        UiThreadUtil.runOnUiThread {
            PlayerRegistry.get(reactTag.toInt())?.reload()
        }
    }

    fun setFullscreen(reactTag: Double, enabled: Boolean) {
        UiThreadUtil.runOnUiThread {
            PlayerRegistry.get(reactTag.toInt())?.setFullscreen(enabled)
        }
    }

    fun selectAudioTrack(reactTag: Double, index: Double) {
        UiThreadUtil.runOnUiThread {
            PlayerRegistry.get(reactTag.toInt())?.selectAudioTrack(index.toInt())
        }
    }

    fun setClipRange(reactTag: Double, startMs: Double, endMs: Double) {
        UiThreadUtil.runOnUiThread {
            PlayerRegistry.get(reactTag.toInt())?.setClipRange(startMs, endMs)
        }
    }

    fun setAllowsExternalPlayback(reactTag: Double, enabled: Boolean) {
        // AirPlay is iOS-only. Keep method for shared JS API.
    }

    fun captureFrame(reactTag: Double, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            val view = PlayerRegistry.get(reactTag.toInt())
            if (view == null) {
                promise.reject("CAPTURE", "Player not found")
                return@runOnUiThread
            }
            view.captureFrame { dataUri, error ->
                if (dataUri != null) promise.resolve(dataUri) else promise.reject("CAPTURE", error)
            }
        }
    }

    fun getThumbnailAt(reactTag: Double, positionMs: Double, promise: Promise) {
        Thread {
            try {
                val view = PlayerRegistry.get(reactTag.toInt())
                val uri = view?.sourceUri
                if (uri.isNullOrBlank()) {
                    promise.reject("THUMB", "No source")
                    return@Thread
                }
                val retriever = MediaMetadataRetriever()
                retriever.setDataSource(uri, CacheStore.parseHeaders(view.sourceHeaders))
                val bitmap = retriever.getFrameAtTime(
                    (positionMs * 1000.0).toLong(),
                    MediaMetadataRetriever.OPTION_CLOSEST,
                )
                retriever.release()
                if (bitmap == null) {
                    promise.reject("THUMB", "No frame")
                    return@Thread
                }
                promise.resolve(bitmapToDataUri(bitmap))
            } catch (error: Exception) {
                promise.reject("THUMB", error.message, error)
            }
        }.start()
    }

    fun getMetrics(reactTag: Double, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            val view = PlayerRegistry.get(reactTag.toInt())
            if (view == null) {
                promise.reject("METRICS", "Player not found")
                return@runOnUiThread
            }
            promise.resolve(view.metricsMap())
        }
    }

    fun preload(uri: String, headersJson: String, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            val settled = AtomicBoolean(false)
            val player = ExoPlayer.Builder(reactContext.applicationContext)
                .setMediaSourceFactory(
                    DefaultMediaSourceFactory(
                        CacheStore.sourceFactory(
                            reactContext,
                            CacheStore.parseHeaders(headersJson),
                            true,
                        ),
                    ),
                )
                .build()
            val finish: (Boolean?, String?) -> Unit = { ok, message ->
                if (settled.compareAndSet(false, true)) {
                    try {
                        player.release()
                    } catch (_: Exception) {
                    }
                    if (ok == true) promise.resolve(true) else promise.reject("PRELOAD", message ?: "Preload failed")
                }
            }
            player.addListener(object : Player.Listener {
                override fun onPlaybackStateChanged(playbackState: Int) {
                    if (playbackState == Player.STATE_READY || playbackState == Player.STATE_ENDED) {
                        finish(true, null)
                    }
                }

                override fun onPlayerError(error: PlaybackException) {
                    finish(false, error.message)
                }
            })
            player.playWhenReady = false
            player.setMediaItem(MediaItem.fromUri(uri))
            player.prepare()
            Handler(Looper.getMainLooper()).postDelayed({ finish(true, null) }, 12_000)
        }
    }

    fun clearCache(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            PlayerRegistry.pauseAll()
            CacheStore.clear(reactContext)
            promise.resolve(true)
        }
    }

    fun getCacheStats(promise: Promise) {
        val (used, limit, count) = CacheStore.stats(reactContext)
        promise.resolve(
            Arguments.createMap().apply {
                putDouble("bytesUsed", used.toDouble())
                putDouble("bytesLimit", limit.toDouble())
                putDouble("fileCount", count.toDouble())
            },
        )
    }

    fun setCacheLimitMb(limitMb: Double) {
        CacheStore.setLimitMb(limitMb)
    }

    fun downloadOffline(uri: String, headersJson: String, title: String, promise: Promise) {
        val item = OfflineStore.enqueue(
            reactContext,
            uri,
            CacheStore.parseHeaders(headersJson),
            title,
        ) { }
        promise.resolve(downloadMap(item))
    }

    fun getDownloads(promise: Promise) {
        promise.resolve(OfflineStore.list(reactContext).toString())
    }

    fun removeDownload(id: String, promise: Promise) {
        promise.resolve(OfflineStore.remove(reactContext, id))
    }

    fun getOfflineLocalUri(id: String, promise: Promise) {
        promise.resolve(OfflineStore.localUri(reactContext, id))
    }

    private fun downloadMap(item: JSONObject): WritableMap {
        return Arguments.createMap().apply {
            putString("id", item.optString("id"))
            putString("uri", item.optString("uri"))
            putString("title", item.optString("title"))
            putString("state", item.optString("state"))
            putDouble("bytesDownloaded", item.optDouble("bytesDownloaded"))
            putDouble("bytesTotal", item.optDouble("bytesTotal"))
            putString("localUri", item.optString("localUri"))
            putDouble("progress", item.optDouble("progress"))
        }
    }

    companion object {
        fun bitmapToDataUri(bitmap: Bitmap): String {
            val stream = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 82, stream)
            return OfflineStore.saveBitmapBase64(stream.toByteArray())
        }

        fun copyViewBitmap(
            surfaceView: SurfaceView?,
            textureView: TextureView?,
            width: Int,
            height: Int,
            callback: (Bitmap?) -> Unit,
        ) {
            if (textureView != null) {
                callback(textureView.bitmap)
                return
            }
            if (surfaceView == null || width <= 0 || height <= 0) {
                callback(null)
                return
            }
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            try {
                PixelCopy.request(surfaceView, bitmap, { result ->
                    callback(if (result == PixelCopy.SUCCESS) bitmap else null)
                }, Handler(Looper.getMainLooper()))
            } catch (_: Exception) {
                callback(null)
            }
        }
    }
}
