package com.turbovideo

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class TurboVideoModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {
    private val impl = TurboVideoModuleImpl(reactContext)

    override fun getName(): String = NAME

    @ReactMethod fun seekTo(reactTag: Double, positionMs: Double) = impl.seekTo(reactTag, positionMs)
    @ReactMethod fun stepBy(reactTag: Double, deltaMs: Double) = impl.stepBy(reactTag, deltaMs)
    @ReactMethod fun enterPictureInPicture(reactTag: Double) = impl.enterPictureInPicture(reactTag)
    @ReactMethod fun exitPictureInPicture(reactTag: Double) = impl.exitPictureInPicture(reactTag)
    @ReactMethod fun reload(reactTag: Double) = impl.reload(reactTag)
    @ReactMethod fun setFullscreen(reactTag: Double, enabled: Boolean) = impl.setFullscreen(reactTag, enabled)
    @ReactMethod fun selectAudioTrack(reactTag: Double, index: Double) = impl.selectAudioTrack(reactTag, index)
    @ReactMethod fun setClipRange(reactTag: Double, startMs: Double, endMs: Double) = impl.setClipRange(reactTag, startMs, endMs)
    @ReactMethod fun setAllowsExternalPlayback(reactTag: Double, enabled: Boolean) = impl.setAllowsExternalPlayback(reactTag, enabled)
    @ReactMethod fun captureFrame(reactTag: Double, promise: Promise) = impl.captureFrame(reactTag, promise)
    @ReactMethod fun getThumbnailAt(reactTag: Double, positionMs: Double, promise: Promise) = impl.getThumbnailAt(reactTag, positionMs, promise)
    @ReactMethod fun getMetrics(reactTag: Double, promise: Promise) = impl.getMetrics(reactTag, promise)
    @ReactMethod fun preload(uri: String, headersJson: String, promise: Promise) = impl.preload(uri, headersJson, promise)
    @ReactMethod fun clearCache(promise: Promise) = impl.clearCache(promise)
    @ReactMethod fun getCacheStats(promise: Promise) = impl.getCacheStats(promise)
    @ReactMethod fun setCacheLimitMb(limitMb: Double) = impl.setCacheLimitMb(limitMb)
    @ReactMethod fun downloadOffline(uri: String, headersJson: String, title: String, promise: Promise) =
        impl.downloadOffline(uri, headersJson, title, promise)
    @ReactMethod fun getDownloads(promise: Promise) = impl.getDownloads(promise)
    @ReactMethod fun removeDownload(id: String, promise: Promise) = impl.removeDownload(id, promise)
    @ReactMethod fun getOfflineLocalUri(id: String, promise: Promise) = impl.getOfflineLocalUri(id, promise)

    companion object {
        const val NAME = "TurboVideoModule"
    }
}
