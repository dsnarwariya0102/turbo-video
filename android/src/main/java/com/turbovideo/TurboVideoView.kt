package com.turbovideo

import android.app.PictureInPictureParams
import android.content.Intent
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Rational
import android.view.SurfaceView
import android.view.TextureView
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.PictureInPictureModeChangedInfo
import androidx.core.util.Consumer
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.SeekParameters
import androidx.media3.exoplayer.analytics.AnalyticsListener
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

@UnstableApi
class TurboVideoView(private val reactContext: ThemedReactContext) : FrameLayout(reactContext) {
    private val playerView = PlayerView(reactContext)
    private val handler = Handler(Looper.getMainLooper())
    private var player: ExoPlayer? = null
    private var trackSelector: DefaultTrackSelector? = null

    var sourceUri: String? = null
    var sourceHeaders: String = ""
    var sourceType: String = "auto"
    var paused: Boolean = true
    var repeat: Boolean = false
    var muted: Boolean = false
    var volume: Float = 1f
    var rate: Float = 1f
    var resizeMode: String = "contain"
    var maxBitrate: Int = 0
    var dataSaver: Boolean = false
    var cacheEnabled: Boolean = true
    var progressIntervalMs: Int = 250
    var startPositionMs: Long = 0
    var autoPip: Boolean = false
    var playInBackground: Boolean = false
    var title: String = ""
    var selectedTrack: Int = -1
    var selectedTextTrack: Int = -1
    var selectedAudioTrack: Int = -1
    var minBufferMs: Int = 15_000
    var maxBufferMs: Int = 50_000
    var bufferForPlaybackMs: Int = 2_500
    var adaptiveOnStall: Boolean = true
    var seekToleranceMs: Int = 0
    var clipStartMs: Long = -1
    var clipEndMs: Long = -1
    var sideloadedTextTracksJson: String = "[]"
    var allowsExternalPlayback: Boolean = true
    var ignoreSilentSwitch: String = "ignore"
    var mixWithOthers: String = "inherit"
    var preventsDisplaySleep: Boolean = true
    var mirror: Boolean = false

    private var sourceDirty = false
    private var bufferKey = ""
    private var bufferAnchorMs = 0L
    private var bandwidthEstimate = 0L
    private var loadEmitted = false
    private var readyEmitted = false
    private var endedEmitted = false
    private var stallStartedAt = 0L
    private var stallCap = 0
    private var stallCount = 0
    private var droppedFrames = 0
    private var userLockedQuality = false
    private var sawCacheHit = false
    private val videoTracks = mutableListOf<TrackRef>()
    private val textTracks = mutableListOf<TrackRef>()
    private val audioTracks = mutableListOf<TrackRef>()

    private val tick = object : Runnable {
        override fun run() {
            emitProgress()
            handler.postDelayed(this, progressIntervalMs.coerceAtLeast(80).toLong())
        }
    }

    private val pipListener = Consumer<PictureInPictureModeChangedInfo> { info ->
        emit(
            "topVideoPipChange",
            Arguments.createMap().apply { putBoolean("isInPip", info.isInPictureInPictureMode) },
        )
    }

    private val lifecycle = object : LifecycleEventListener {
        override fun onHostResume() {
            updatePipParams()
        }

        override fun onHostPause() {
            if (autoPip && Build.VERSION.SDK_INT < 31 && player?.isPlaying == true) {
                enterPip()
            }
            updatePipParams()
            syncPlaybackService()
        }

        override fun onHostDestroy() {
            releasePlayer()
        }
    }

    init {
        setBackgroundColor(Color.BLACK)
        playerView.useController = false
        playerView.controllerAutoShow = false
        playerView.setShowBuffering(PlayerView.SHOW_BUFFERING_NEVER)
        playerView.setShutterBackgroundColor(Color.BLACK)
        playerView.setKeepContentOnPlayerReset(true)
        addView(playerView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    }

    fun markSourceDirty() {
        sourceDirty = true
        loadEmitted = false
        readyEmitted = false
        endedEmitted = false
    }

    override fun setId(id: Int) {
        super.setId(id)
        PlayerRegistry.register(this)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        reactContext.addLifecycleEventListener(lifecycle)
        PlayerRegistry.register(this)
        val activity = reactContext.currentActivity
        if (activity is ComponentActivity) {
            activity.addOnPictureInPictureModeChangedListener(pipListener)
        }
        if (player == null && !sourceUri.isNullOrBlank()) {
            onPropsUpdated()
        }
    }

    override fun onDetachedFromWindow() {
        val activity = reactContext.currentActivity
        if (activity is ComponentActivity) {
            activity.removeOnPictureInPictureModeChangedListener(pipListener)
        }
        reactContext.removeLifecycleEventListener(lifecycle)
        PlayerRegistry.unregister(this)
        releasePlayerOnly()
        syncPlaybackService()
        super.onDetachedFromWindow()
    }

    fun onPropsUpdated() {
        val nextKey = "$minBufferMs:$maxBufferMs:$bufferForPlaybackMs:$seekToleranceMs:$cacheEnabled"
        if (player == null || nextKey != bufferKey) {
            val resume = player?.currentPosition ?: startPositionMs
            createPlayer()
            bufferKey = nextKey
            if (!sourceUri.isNullOrBlank()) {
                openSource(resume)
                sourceDirty = false
            }
        } else if (sourceDirty) {
            sourceDirty = false
            openSource(startPositionMs)
        }
        applyRuntime()
    }

    fun reload() {
        val resume = player?.currentPosition ?: startPositionMs
        loadEmitted = false
        readyEmitted = false
        endedEmitted = false
        openSource(resume)
        applyRuntime()
    }

    fun seekToMs(positionMs: Double) {
        var target = positionMs.toLong().coerceAtLeast(0L)
        if (clipStartMs >= 0) target = maxOf(target, clipStartMs)
        if (clipEndMs > 0) target = minOf(target, clipEndMs)
        bufferAnchorMs = target
        endedEmitted = false
        player?.seekTo(target)
    }

    fun currentPositionMs(): Double = (player?.currentPosition ?: 0L).toDouble()

    fun selectAudioTrack(index: Int) {
        selectedAudioTrack = index
        applyAudioSelection()
    }

    fun setClipRange(startMs: Double, endMs: Double) {
        clipStartMs = startMs.toLong()
        clipEndMs = endMs.toLong()
        val position = player?.currentPosition ?: return
        if (clipStartMs >= 0 && position < clipStartMs) {
            seekToMs(clipStartMs.toDouble())
        } else if (clipEndMs > 0 && position > clipEndMs) {
            seekToMs(clipEndMs.toDouble())
        }
    }

    fun captureFrame(callback: (String?, String?) -> Unit) {
        val surface = playerView.videoSurfaceView
        val width = playerView.width.coerceAtLeast(1)
        val height = playerView.height.coerceAtLeast(1)
        TurboVideoModuleImpl.copyViewBitmap(
            surface as? SurfaceView,
            surface as? TextureView,
            width,
            height,
        ) { bitmap ->
            if (bitmap == null) {
                callback(null, "Unable to capture frame")
            } else {
                callback(TurboVideoModuleImpl.bitmapToDataUri(bitmap), null)
            }
        }
    }

    fun metricsMap(): WritableMap {
        val exo = player
        val format = exo?.videoFormat
        return Arguments.createMap().apply {
            putDouble("positionMs", (exo?.currentPosition ?: 0L).toDouble())
            putDouble("durationMs", if ((exo?.duration ?: 0L) > 0) exo!!.duration.toDouble() else 0.0)
            putDouble("bufferedPositionMs", (exo?.bufferedPosition ?: 0L).toDouble())
            putDouble("bandwidthBps", bandwidthEstimate.toDouble())
            putDouble("droppedFrames", droppedFrames.toDouble())
            putDouble("bitrate", (format?.bitrate ?: 0).toDouble())
            putDouble("width", (format?.width ?: 0).toDouble())
            putDouble("height", (format?.height ?: 0).toDouble())
            putBoolean("fromCache", sawCacheHit)
            putBoolean("isLive", exo?.isCurrentMediaItemLive == true)
            putDouble("stallCount", stallCount.toDouble())
        }
    }

    fun setPaused(value: Boolean) {
        val changed = paused != value
        paused = value
        val exo = player ?: return
        exo.playWhenReady = !value
        if (value) {
            exo.pause()
        } else {
            exo.play()
            PlayerRegistry.setActive(this)
        }
        if (changed) {
            emitPlayback()
        }
        updatePipParams()
        syncPlaybackService()
    }

    fun enterPip() {
        val activity = reactContext.currentActivity ?: return
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && activity.isInPictureInPictureMode) {
            return
        }
        try {
            activity.enterPictureInPictureMode(pipParams())
        } catch (error: Exception) {
            emitError("PIP", error.message ?: "Picture-in-picture is not available")
        }
    }

    fun exitPip() {
        val activity = reactContext.currentActivity ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && activity.isInPictureInPictureMode) {
            val intent = Intent(activity, activity.javaClass).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
            activity.startActivity(intent)
        }
    }

    fun setFullscreen(enabled: Boolean) {
        val activity = reactContext.currentActivity ?: return
        activity.requestedOrientation = if (enabled) {
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        } else {
            ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        }
        val controller = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
        if (enabled) {
            controller.hide(WindowInsetsCompat.Type.systemBars())
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
        }
    }

    private fun createPlayer() {
        releasePlayerOnly()
        val selector = DefaultTrackSelector(reactContext)
        trackSelector = selector
        val minBuffer = minBufferMs.coerceAtLeast(1_000)
        val maxBuffer = maxBufferMs.coerceAtLeast(minBuffer)
        val startBuffer = bufferForPlaybackMs.coerceIn(250, maxBuffer)
        val rebuffer = (startBuffer * 2).coerceAtMost(maxBuffer)
        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(minBuffer, maxBuffer, startBuffer, rebuffer)
            .build()
        val toleranceUs = seekToleranceMs.coerceAtLeast(0) * 1000L
        val seekParameters = if (seekToleranceMs <= 0) {
            SeekParameters.EXACT
        } else {
            SeekParameters(toleranceUs, toleranceUs)
        }
        val exo = ExoPlayer.Builder(reactContext.applicationContext)
            .setTrackSelector(selector)
            .setLoadControl(loadControl)
            .setSeekParameters(seekParameters)
            .build()
        exo.setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
                .build(),
            true,
        )
        exo.setWakeMode(C.WAKE_MODE_NETWORK)
        exo.addListener(playerListener)
        exo.addAnalyticsListener(object : AnalyticsListener {
            override fun onBandwidthEstimate(
                eventTime: AnalyticsListener.EventTime,
                totalLoadTimeMs: Int,
                totalBytesLoaded: Long,
                bitrateEstimate: Long,
            ) {
                bandwidthEstimate = bitrateEstimate
            }
        })
        player = exo
        playerView.player = exo
        handler.removeCallbacks(tick)
        handler.post(tick)
    }

    private fun openSource(position: Long) {
        val uri = sourceUri ?: return
        val exo = player ?: return
        videoTracks.clear()
        textTracks.clear()
        audioTracks.clear()
        userLockedQuality = selectedTrack >= 0
        stallCap = 0
        stallCount = 0
        droppedFrames = 0
        val start = if (clipStartMs >= 0) maxOf(position, clipStartMs) else position
        bufferAnchorMs = start.coerceAtLeast(0L)
        sawCacheHit = false
        val itemBuilder = MediaItem.Builder().setUri(uri)
        CacheStore.mimeFor(uri, sourceType)?.let { itemBuilder.setMimeType(it) }
        val subtitleConfigs = mutableListOf<MediaItem.SubtitleConfiguration>()
        try {
            val array = JSONArray(sideloadedTextTracksJson.ifBlank { "[]" })
            for (i in 0 until array.length()) {
                val item = array.getJSONObject(i)
                val trackUri = item.optString("uri")
                if (trackUri.isBlank()) continue
                val mime = when (item.optString("type", "vtt")) {
                    "srt" -> "application/x-subrip"
                    "ttml" -> "application/ttml+xml"
                    else -> "text/vtt"
                }
                subtitleConfigs.add(
                    MediaItem.SubtitleConfiguration.Builder(android.net.Uri.parse(trackUri))
                        .setMimeType(mime)
                        .setLanguage(item.optString("language", "und"))
                        .setLabel(item.optString("label", "Subtitles ${i + 1}"))
                        .setSelectionFlags(C.SELECTION_FLAG_DEFAULT)
                        .build(),
                )
            }
        } catch (_: Exception) {
        }
        if (subtitleConfigs.isNotEmpty()) {
            itemBuilder.setSubtitleConfigurations(subtitleConfigs)
        }
        val factory = CacheStore.sourceFactory(
            reactContext,
            CacheStore.parseHeaders(sourceHeaders),
            cacheEnabled,
        )
        if (factory is CacheDataSource.Factory) {
            factory.setEventListener(object : CacheDataSource.EventListener {
                override fun onCachedBytesRead(cacheSizeBytes: Long, cachedBytesRead: Long) {
                    if (cachedBytesRead > 0) {
                        sawCacheHit = true
                    }
                }

                override fun onCacheIgnored(reason: Int) = Unit
            })
        }
        val mediaSource = DefaultMediaSourceFactory(factory).createMediaSource(itemBuilder.build())
        exo.setMediaSource(mediaSource, start.coerceAtLeast(0L))
        exo.prepare()
        exo.playWhenReady = !paused
        if (!paused) {
            PlayerRegistry.setActive(this)
        }
    }

    private fun applyRuntime() {
        val exo = player ?: return
        exo.repeatMode = if (repeat) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF
        exo.volume = if (muted) 0f else volume.coerceIn(0f, 1f)
        exo.setPlaybackSpeed(rate.coerceIn(0.25f, 3f))
        exo.playWhenReady = !paused
        applyResize()
        applyMirror()
        applyBitrate()
        applyTrackSelection()
        applyTextSelection()
        applyAudioSelection()
        applyKeepScreenOn()
        updatePipParams()
        syncPlaybackService()
        enforceClipWindow()
    }

    private fun applyMirror() {
        playerView.scaleX = if (mirror) -1f else 1f
    }

    private fun applyKeepScreenOn() {
        playerView.keepScreenOn = preventsDisplaySleep && !paused
        val activity = reactContext.currentActivity
        if (activity != null) {
            if (preventsDisplaySleep && !paused) {
                activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            } else {
                activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
    }

    private fun enforceClipWindow() {
        val exo = player ?: return
        val position = exo.currentPosition
        if (clipEndMs > 0 && position >= clipEndMs) {
            if (repeat && clipStartMs >= 0) {
                seekToMs(clipStartMs.toDouble())
            } else if (!endedEmitted) {
                endedEmitted = true
                paused = true
                exo.pause()
                emit("topVideoEnd", Arguments.createMap().apply { putBoolean("ended", true) })
                emitPlayback(ended = true)
            }
        }
    }

    private fun applyResize() {
        playerView.resizeMode = when (resizeMode) {
            "cover" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
            "stretch" -> AspectRatioFrameLayout.RESIZE_MODE_FILL
            else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
        }
    }

    private fun applyBitrate() {
        val selector = trackSelector ?: return
        val builder = selector.buildUponParameters()
        if (selectedTrack >= 0) {
            builder.setMaxVideoBitrate(Int.MAX_VALUE)
            builder.setMaxVideoSize(Int.MAX_VALUE, Int.MAX_VALUE)
        } else {
            val requested = when {
                dataSaver && maxBitrate <= 0 -> 450_000
                maxBitrate > 0 -> maxBitrate
                else -> Int.MAX_VALUE
            }
            val cap = if (stallCap > 0) minOf(requested, stallCap) else requested
            builder.setMaxVideoBitrate(cap)
            if (dataSaver) {
                builder.setMaxVideoSize(854, 480)
            } else {
                builder.setMaxVideoSize(Int.MAX_VALUE, Int.MAX_VALUE)
            }
            builder.clearOverridesOfType(C.TRACK_TYPE_VIDEO)
        }
        selector.parameters = builder.build()
    }

    private fun applyTrackSelection() {
        val selector = trackSelector ?: return
        if (selectedTrack < 0) {
            return
        }
        val ref = videoTracks.getOrNull(selectedTrack) ?: return
        val override = TrackSelectionOverride(ref.group.mediaTrackGroup, listOf(ref.trackIndex))
        selector.parameters = selector.buildUponParameters()
            .setOverrideForType(override)
            .build()
        userLockedQuality = true
    }

    private fun applyTextSelection() {
        val selector = trackSelector ?: return
        val builder = selector.buildUponParameters()
        if (selectedTextTrack < 0) {
            builder.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
            builder.clearOverridesOfType(C.TRACK_TYPE_TEXT)
        } else {
            val ref = textTracks.getOrNull(selectedTextTrack)
            builder.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
            if (ref != null) {
                builder.setOverrideForType(
                    TrackSelectionOverride(ref.group.mediaTrackGroup, listOf(ref.trackIndex)),
                )
            }
        }
        selector.parameters = builder.build()
    }

    private val playerListener = object : Player.Listener {
        override fun onPlaybackStateChanged(playbackState: Int) {
            when (playbackState) {
                Player.STATE_BUFFERING -> {
                    stallStartedAt = android.os.SystemClock.elapsedRealtime()
                    stallCount += 1
                    emit("topVideoBuffer", Arguments.createMap().apply { putBoolean("isBuffering", true) })
                    emitMetrics()
                }
                Player.STATE_READY -> {
                    val stalledFor = if (stallStartedAt > 0) {
                        android.os.SystemClock.elapsedRealtime() - stallStartedAt
                    } else {
                        0
                    }
                    stallStartedAt = 0
                    if (adaptiveOnStall && !userLockedQuality && stalledFor > 2_500) {
                        val current = player?.videoFormat?.bitrate ?: 0
                        if (current > 250_000) {
                            stallCap = (current * 0.6).roundToInt().coerceAtLeast(200_000)
                            applyBitrate()
                        }
                    }
                    emit("topVideoBuffer", Arguments.createMap().apply { putBoolean("isBuffering", false) })
                    emitLoad()
                }
                Player.STATE_ENDED -> {
                    if (!repeat && !endedEmitted) {
                        endedEmitted = true
                        paused = true
                        emit("topVideoEnd", Arguments.createMap().apply { putBoolean("ended", true) })
                        emitPlayback(ended = true)
                    }
                }
                else -> Unit
            }
        }

        override fun onPlayerError(error: PlaybackException) {
            emitError(error.errorCodeName, error.message ?: "Playback error")
        }

        override fun onRenderedFirstFrame() {
            if (!readyEmitted) {
                readyEmitted = true
                emit("topVideoReady", Arguments.createMap().apply { putBoolean("ready", true) })
            }
        }

        override fun onTracksChanged(tracks: Tracks) {
            collectTracks(tracks)
            emitLoad()
            applyTrackSelection()
            applyTextSelection()
        }

        override fun onPositionDiscontinuity(
            oldPosition: Player.PositionInfo,
            newPosition: Player.PositionInfo,
            reason: Int,
        ) {
            if (reason == Player.DISCONTINUITY_REASON_SEEK) {
                val position = player?.currentPosition ?: newPosition.positionMs
                emit(
                    "topVideoSeek",
                    Arguments.createMap().apply { putDouble("positionMs", position.toDouble()) },
                )
            }
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            if (isPlaying) {
                PlayerRegistry.setActive(this@TurboVideoView)
                endedEmitted = false
            }
            updatePipParams()
            syncPlaybackService()
        }

        override fun onPlaybackParametersChanged(playbackParameters: androidx.media3.common.PlaybackParameters) {
            rate = playbackParameters.speed
        }
    }

    private fun collectTracks(tracks: Tracks) {
        videoTracks.clear()
        textTracks.clear()
        audioTracks.clear()
        for (group in tracks.groups) {
            if (group.type != C.TRACK_TYPE_VIDEO &&
                group.type != C.TRACK_TYPE_TEXT &&
                group.type != C.TRACK_TYPE_AUDIO
            ) {
                continue
            }
            for (index in 0 until group.length) {
                if (!group.isTrackSupported(index)) {
                    continue
                }
                val bucket = when (group.type) {
                    C.TRACK_TYPE_VIDEO -> videoTracks
                    C.TRACK_TYPE_TEXT -> textTracks
                    else -> audioTracks
                }
                bucket.add(TrackRef(group, index))
            }
        }
    }

    private fun applyAudioSelection() {
        val selector = trackSelector ?: return
        if (selectedAudioTrack < 0) {
            selector.parameters = selector.buildUponParameters()
                .clearOverridesOfType(C.TRACK_TYPE_AUDIO)
                .build()
            return
        }
        val ref = audioTracks.getOrNull(selectedAudioTrack) ?: return
        selector.parameters = selector.buildUponParameters()
            .setOverrideForType(
                TrackSelectionOverride(ref.group.mediaTrackGroup, listOf(ref.trackIndex)),
            )
            .build()
    }

    private fun emitLoad() {
        val exo = player ?: return
        val duration = if (exo.duration > 0) exo.duration else 0L
        val format = exo.videoFormat
        val payload = Arguments.createMap().apply {
            putDouble("durationMs", duration.toDouble())
            putInt("width", format?.width ?: 0)
            putInt("height", format?.height ?: 0)
            putString("videoTracksJson", videoTracksJson())
            putString("textTracksJson", textTracksJson())
            putString("audioTracksJson", audioTracksJson())
            putBoolean("isLive", exo.isCurrentMediaItemLive)
        }
        emit("topVideoLoad", payload)
        loadEmitted = true
        emitBandwidth()
        emitMetrics()
    }

    private fun videoTracksJson(): String {
        val array = JSONArray()
        videoTracks.forEachIndexed { index, ref ->
            val format = ref.group.getTrackFormat(ref.trackIndex)
            val height = format.height
            val item = JSONObject()
            item.put("index", index)
            item.put("width", format.width)
            item.put("height", height)
            item.put("bitrate", format.bitrate)
            item.put("codec", format.codecs ?: "")
            item.put("label", if (height > 0) "${height}p" else "Track ${index + 1}")
            array.put(item)
        }
        return array.toString()
    }

    private fun textTracksJson(): String {
        val array = JSONArray()
        textTracks.forEachIndexed { index, ref ->
            val format = ref.group.getTrackFormat(ref.trackIndex)
            val item = JSONObject()
            item.put("index", index)
            item.put("label", format.label ?: format.language ?: "Track ${index + 1}")
            item.put("language", format.language ?: "")
            item.put("sideloaded", false)
            array.put(item)
        }
        return array.toString()
    }

    private fun audioTracksJson(): String {
        val array = JSONArray()
        audioTracks.forEachIndexed { index, ref ->
            val format = ref.group.getTrackFormat(ref.trackIndex)
            val item = JSONObject()
            item.put("index", index)
            item.put("label", format.label ?: format.language ?: "Audio ${index + 1}")
            item.put("language", format.language ?: "")
            item.put("channels", format.channelCount)
            array.put(item)
        }
        return array.toString()
    }

    private fun emitProgress() {
        val exo = player ?: return
        enforceClipWindow()
        val position = exo.currentPosition.coerceAtLeast(0L)
        val duration = if (exo.duration > 0) exo.duration else 0L
        val buffered = exo.bufferedPosition.coerceAtLeast(0L)
        val liveOffset = if (exo.isCurrentMediaItemLive) {
            (exo.duration - position).coerceAtLeast(0L).toDouble()
        } else {
            0.0
        }
        val ranges = JSONArray()
        val range = JSONObject()
        range.put("startMs", bufferAnchorMs.coerceAtMost(buffered))
        range.put("endMs", buffered)
        ranges.put(range)
        emit(
            "topVideoProgress",
            Arguments.createMap().apply {
                putDouble("positionMs", position.toDouble())
                putDouble("durationMs", duration.toDouble())
                putDouble("bufferedPositionMs", buffered.toDouble())
                putString("bufferedJson", ranges.toString())
                putDouble("liveOffsetMs", liveOffset)
            },
        )
        if (cacheEnabled) {
            val stats = CacheStore.stats(reactContext)
            val fromCache = sawCacheHit || (stats.first > 0 && exo.playbackState == Player.STATE_READY && bandwidthEstimate == 0L)
            emit(
                "topVideoCache",
                Arguments.createMap().apply {
                    putDouble("bytesUsed", stats.first.toDouble())
                    putBoolean("fromCache", fromCache)
                },
            )
        }
        emitBandwidth()
        emitMetrics()
    }

    private fun emitMetrics() {
        emit(
            "topVideoMetrics",
            Arguments.createMap().apply {
                putInt("droppedFrames", droppedFrames)
                putInt("stallCount", stallCount)
                putDouble("bandwidthBps", bandwidthEstimate.toDouble())
            },
        )
    }

    private fun emitBandwidth() {
        val format = player?.videoFormat
        emit(
            "topVideoBandwidth",
            Arguments.createMap().apply {
                putDouble("bitrateEstimate", bandwidthEstimate.toDouble())
                putInt("width", format?.width ?: 0)
                putInt("height", format?.height ?: 0)
                putInt("bitrate", format?.bitrate ?: 0)
            },
        )
    }

    private fun emitPlayback(ended: Boolean = false) {
        emit(
            "topVideoPlaybackState",
            Arguments.createMap().apply {
                putBoolean("paused", paused)
                putBoolean("ended", ended)
            },
        )
    }

    private fun emitError(code: String, message: String) {
        emit(
            "topVideoError",
            Arguments.createMap().apply {
                putString("code", code)
                putString("message", message)
            },
        )
    }

    private fun emit(name: String, payload: WritableMap) {
        if (id == NO_ID) {
            return
        }
        val dispatcher = UIManagerHelper.getEventDispatcherForReactTag(reactContext, id) ?: return
        val surfaceId = UIManagerHelper.getSurfaceId(this)
        dispatcher.dispatchEvent(TurboEvent(surfaceId, id, name, payload))
    }

    private fun updatePipParams() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return
        }
        val activity = reactContext.currentActivity ?: return
        try {
            activity.setPictureInPictureParams(pipParams())
        } catch (_: Exception) {
        }
    }

    private fun pipParams(): PictureInPictureParams {
        val builder = PictureInPictureParams.Builder().setAspectRatio(aspectRatio())
        if (Build.VERSION.SDK_INT >= 31) {
            builder.setAutoEnterEnabled(autoPip && player?.isPlaying == true)
        }
        if (Build.VERSION.SDK_INT >= 33 && title.isNotBlank()) {
            builder.setTitle(title)
        }
        return builder.build()
    }

    private fun aspectRatio(): Rational {
        val size = player?.videoSize
        val width = size?.width ?: 0
        val height = size?.height ?: 0
        if (width <= 0 || height <= 0) {
            return Rational(16, 9)
        }
        val ratio = (width.toFloat() / height.toFloat()).coerceIn(0.42f, 2.39f)
        return Rational((ratio * 1000).roundToInt(), 1000)
    }

    private fun syncPlaybackService() {
        val context = reactContext.applicationContext
        val intent = Intent(context, TurboVideoPlaybackService::class.java).apply {
            putExtra(TurboVideoPlaybackService.EXTRA_TITLE, title.ifBlank { "Video" })
            putExtra(TurboVideoPlaybackService.EXTRA_PLAYING, player?.isPlaying == true)
        }
        if (playInBackground && player != null) {
            try {
                androidx.core.content.ContextCompat.startForegroundService(context, intent)
            } catch (_: Exception) {
            }
        } else {
            context.stopService(intent)
        }
    }

    private fun releasePlayerOnly() {
        handler.removeCallbacks(tick)
        playerView.player = null
        player?.removeListener(playerListener)
        player?.release()
        player = null
    }

    fun releasePlayer() {
        releasePlayerOnly()
        reactContext.removeLifecycleEventListener(lifecycle)
        syncPlaybackService()
    }

    private data class TrackRef(val group: Tracks.Group, val trackIndex: Int)

    private class TurboEvent(
        surfaceId: Int,
        viewTag: Int,
        private val name: String,
        private val payload: WritableMap,
    ) : Event<TurboEvent>(surfaceId, viewTag) {
        override fun getEventName(): String = name
        override fun getEventData(): WritableMap = payload
    }
}
