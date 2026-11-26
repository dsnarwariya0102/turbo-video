package com.turbovideo

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext

class TurboVideoModule(reactContext: ReactApplicationContext) :
    NativeTurboVideoModuleSpec(reactContext) {
    private val impl = TurboVideoModuleImpl(reactContext)

    override fun seekTo(reactTag: Double, positionMs: Double) = impl.seekTo(reactTag, positionMs)
    override fun stepBy(reactTag: Double, deltaMs: Double) = impl.stepBy(reactTag, deltaMs)
    override fun enterPictureInPicture(reactTag: Double) = impl.enterPictureInPicture(reactTag)
    override fun exitPictureInPicture(reactTag: Double) = impl.exitPictureInPicture(reactTag)
    override fun reload(reactTag: Double) = impl.reload(reactTag)
    override fun setFullscreen(reactTag: Double, enabled: Boolean) = impl.setFullscreen(reactTag, enabled)
    override fun selectAudioTrack(reactTag: Double, index: Double) = impl.selectAudioTrack(reactTag, index)
    override fun setClipRange(reactTag: Double, startMs: Double, endMs: Double) =
        impl.setClipRange(reactTag, startMs, endMs)
    override fun setAllowsExternalPlayback(reactTag: Double, enabled: Boolean) =
        impl.setAllowsExternalPlayback(reactTag, enabled)
    override fun captureFrame(reactTag: Double, promise: Promise) = impl.captureFrame(reactTag, promise)
    override fun getThumbnailAt(reactTag: Double, positionMs: Double, promise: Promise) =
        impl.getThumbnailAt(reactTag, positionMs, promise)
    override fun getMetrics(reactTag: Double, promise: Promise) = impl.getMetrics(reactTag, promise)
    override fun preload(uri: String, headersJson: String, promise: Promise) =
        impl.preload(uri, headersJson, promise)
    override fun clearCache(promise: Promise) = impl.clearCache(promise)
    override fun getCacheStats(promise: Promise) = impl.getCacheStats(promise)
    override fun setCacheLimitMb(limitMb: Double) = impl.setCacheLimitMb(limitMb)
    override fun downloadOffline(uri: String, headersJson: String, title: String, promise: Promise) =
        impl.downloadOffline(uri, headersJson, title, promise)
    override fun getDownloads(promise: Promise) = impl.getDownloads(promise)
    override fun removeDownload(id: String, promise: Promise) = impl.removeDownload(id, promise)
    override fun getOfflineLocalUri(id: String, promise: Promise) = impl.getOfflineLocalUri(id, promise)

    companion object {
        const val NAME = NativeTurboVideoModuleSpec.NAME
    }
}
