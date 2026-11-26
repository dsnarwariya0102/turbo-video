package com.turbovideo

import com.facebook.react.bridge.ReadableArray
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class TurboVideoViewManager : SimpleViewManager<TurboVideoView>() {
    override fun getName(): String = NAME

    override fun createViewInstance(reactContext: ThemedReactContext): TurboVideoView {
        return TurboVideoView(reactContext)
    }

    override fun onAfterUpdateTransaction(view: TurboVideoView) {
        super.onAfterUpdateTransaction(view)
        view.onPropsUpdated()
    }

    @ReactProp(name = "sourceUri")
    fun setSourceUri(view: TurboVideoView, uri: String?) {
        if (view.sourceUri != uri) {
            view.sourceUri = uri
            view.markSourceDirty()
        }
    }

    @ReactProp(name = "sourceHeaders")
    fun setSourceHeaders(view: TurboVideoView, headers: String?) {
        val next = headers ?: ""
        if (view.sourceHeaders != next) {
            view.sourceHeaders = next
            view.markSourceDirty()
        }
    }

    @ReactProp(name = "sourceType")
    fun setSourceType(view: TurboVideoView, type: String?) {
        val next = type ?: "auto"
        if (view.sourceType != next) {
            view.sourceType = next
            view.markSourceDirty()
        }
    }

    @ReactProp(name = "paused", defaultBoolean = true)
    fun setPaused(view: TurboVideoView, value: Boolean) {
        view.paused = value
    }

    @ReactProp(name = "repeat", defaultBoolean = false)
    fun setRepeat(view: TurboVideoView, value: Boolean) {
        view.repeat = value
    }

    @ReactProp(name = "muted", defaultBoolean = false)
    fun setMuted(view: TurboVideoView, value: Boolean) {
        view.muted = value
    }

    @ReactProp(name = "volume", defaultDouble = 1.0)
    fun setVolume(view: TurboVideoView, value: Double) {
        view.volume = value.toFloat()
    }

    @ReactProp(name = "rate", defaultDouble = 1.0)
    fun setRate(view: TurboVideoView, value: Double) {
        view.rate = value.toFloat()
    }

    @ReactProp(name = "resizeMode")
    fun setResizeMode(view: TurboVideoView, value: String?) {
        view.resizeMode = value ?: "contain"
    }

    @ReactProp(name = "maxBitrate", defaultDouble = 0.0)
    fun setMaxBitrate(view: TurboVideoView, value: Double) {
        view.maxBitrate = value.toInt()
    }

    @ReactProp(name = "dataSaver", defaultBoolean = false)
    fun setDataSaver(view: TurboVideoView, value: Boolean) {
        view.dataSaver = value
    }

    @ReactProp(name = "cacheEnabled", defaultBoolean = true)
    fun setCacheEnabled(view: TurboVideoView, value: Boolean) {
        if (view.cacheEnabled != value) {
            view.cacheEnabled = value
            view.markSourceDirty()
        }
    }

    @ReactProp(name = "progressIntervalMs", defaultInt = 250)
    fun setProgressIntervalMs(view: TurboVideoView, value: Int) {
        view.progressIntervalMs = value
    }

    @ReactProp(name = "startPositionMs", defaultDouble = 0.0)
    fun setStartPositionMs(view: TurboVideoView, value: Double) {
        view.startPositionMs = value.toLong()
    }

    @ReactProp(name = "autoPip", defaultBoolean = false)
    fun setAutoPip(view: TurboVideoView, value: Boolean) {
        view.autoPip = value
    }

    @ReactProp(name = "playInBackground", defaultBoolean = false)
    fun setPlayInBackground(view: TurboVideoView, value: Boolean) {
        view.playInBackground = value
    }

    @ReactProp(name = "title")
    fun setTitle(view: TurboVideoView, value: String?) {
        view.title = value ?: ""
    }

    @ReactProp(name = "selectedTrack", defaultInt = -1)
    fun setSelectedTrack(view: TurboVideoView, value: Int) {
        view.selectedTrack = value
    }

    @ReactProp(name = "selectedTextTrack", defaultInt = -1)
    fun setSelectedTextTrack(view: TurboVideoView, value: Int) {
        view.selectedTextTrack = value
    }

    @ReactProp(name = "minBufferMs", defaultInt = 15000)
    fun setMinBufferMs(view: TurboVideoView, value: Int) {
        view.minBufferMs = value
    }

    @ReactProp(name = "maxBufferMs", defaultInt = 50000)
    fun setMaxBufferMs(view: TurboVideoView, value: Int) {
        view.maxBufferMs = value
    }

    @ReactProp(name = "bufferForPlaybackMs", defaultInt = 2500)
    fun setBufferForPlaybackMs(view: TurboVideoView, value: Int) {
        view.bufferForPlaybackMs = value
    }

    @ReactProp(name = "adaptiveOnStall", defaultBoolean = true)
    fun setAdaptiveOnStall(view: TurboVideoView, value: Boolean) {
        view.adaptiveOnStall = value
    }

    @ReactProp(name = "seekToleranceMs", defaultInt = 0)
    fun setSeekToleranceMs(view: TurboVideoView, value: Int) {
        view.seekToleranceMs = value
    }

    @ReactProp(name = "selectedAudioTrack", defaultInt = -1)
    fun setSelectedAudioTrack(view: TurboVideoView, value: Int) {
        view.selectedAudioTrack = value
    }

    @ReactProp(name = "clipStartMs", defaultDouble = -1.0)
    fun setClipStartMs(view: TurboVideoView, value: Double) {
        view.clipStartMs = value.toLong()
    }

    @ReactProp(name = "clipEndMs", defaultDouble = -1.0)
    fun setClipEndMs(view: TurboVideoView, value: Double) {
        view.clipEndMs = value.toLong()
    }

    @ReactProp(name = "sideloadedTextTracksJson")
    fun setSideloadedTextTracksJson(view: TurboVideoView, value: String?) {
        val next = value ?: "[]"
        if (view.sideloadedTextTracksJson != next) {
            view.sideloadedTextTracksJson = next
            view.markSourceDirty()
        }
    }

    @ReactProp(name = "allowsExternalPlayback", defaultBoolean = true)
    fun setAllowsExternalPlayback(view: TurboVideoView, value: Boolean) {
        view.allowsExternalPlayback = value
    }

    @ReactProp(name = "ignoreSilentSwitch")
    fun setIgnoreSilentSwitch(view: TurboVideoView, value: String?) {
        view.ignoreSilentSwitch = value ?: "ignore"
    }

    @ReactProp(name = "mixWithOthers")
    fun setMixWithOthers(view: TurboVideoView, value: String?) {
        view.mixWithOthers = value ?: "inherit"
    }

    @ReactProp(name = "preventsDisplaySleep", defaultBoolean = true)
    fun setPreventsDisplaySleep(view: TurboVideoView, value: Boolean) {
        view.preventsDisplaySleep = value
    }

    @ReactProp(name = "mirror", defaultBoolean = false)
    fun setMirror(view: TurboVideoView, value: Boolean) {
        view.mirror = value
    }

    override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> {
        return mutableMapOf(
            event("topVideoLoad", "onVideoLoad"),
            event("topVideoProgress", "onVideoProgress"),
            event("topVideoBuffer", "onVideoBuffer"),
            event("topVideoSeek", "onVideoSeek"),
            event("topVideoEnd", "onVideoEnd"),
            event("topVideoError", "onVideoError"),
            event("topVideoPipChange", "onVideoPipChange"),
            event("topVideoReady", "onVideoReady"),
            event("topVideoBandwidth", "onVideoBandwidth"),
            event("topVideoPlaybackState", "onVideoPlaybackState"),
            event("topVideoCache", "onVideoCache"),
            event("topVideoExternalPlayback", "onVideoExternalPlayback"),
            event("topVideoMetrics", "onVideoMetrics"),
        )
    }

    override fun receiveCommand(root: TurboVideoView, commandId: String, args: ReadableArray?) {
        when (commandId) {
            "seekTo" -> root.seekToMs(args?.getDouble(0) ?: 0.0)
            "reload" -> root.reload()
            "enterPip" -> root.enterPip()
            "exitPip" -> root.exitPip()
        }
    }

    private fun event(name: String, registration: String): Pair<String, Any> {
        return name to mapOf("registrationName" to registration)
    }

    companion object {
        const val NAME = "TurboVideoView"
    }
}
