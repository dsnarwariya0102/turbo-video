import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  findNodeHandle,
  Image,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import NativeTurboVideoView from './specs/TurboVideoViewNativeComponent';
import NativeTurboVideoModule from './specs/NativeTurboVideoModule';
import {DefaultControls} from './controls/DefaultControls';
import {GestureOverlay} from './controls/GestureOverlay';
import {parseRanges, parseTracks} from './time';
import {
  DEFAULT_SPEEDS,
  DEFAULT_THEME,
  NETWORK_BITRATES,
  readRememberedPosition,
  rememberPosition,
  type AudioTrack,
  type BufferedRange,
  type NetworkMode,
  type PlaybackMetrics,
  type PlaylistItem,
  type TextTrack,
  type TurboVideoProps,
  type TurboVideoRef,
  type TurboVideoSource,
  type VideoControlApi,
  type VideoTrack,
} from './types';

function cacheEnabled(cache: TurboVideoProps['cache']): boolean {
  if (cache === undefined) return true;
  if (typeof cache === 'boolean') return cache;
  return cache.enabled !== false;
}

function cacheLimitMb(cache: TurboVideoProps['cache']): number | undefined {
  if (cache && typeof cache === 'object' && cache.maxSizeMb) return cache.maxSizeMb;
  return undefined;
}

function resolveSource(
  props: TurboVideoProps,
  index: number,
): {source: TurboVideoSource; item?: PlaylistItem} {
  if (props.playlist?.length) {
    const safe = Math.min(Math.max(0, index), props.playlist.length - 1);
    const item = props.playlist[safe];
    return {source: item, item};
  }
  return {source: props.source!, item: undefined};
}

export const TurboVideo = forwardRef<TurboVideoRef, TurboVideoProps>(
  function TurboVideo(props, ref) {
    const {
      playlist,
      initialIndex = 0,
      style,
      repeat = false,
      resizeMode = 'contain',
      poster,
      posterResizeMode = 'cover',
      controls = true,
      controlTimeoutMs = 3000,
      doubleTapSeekMs = 10_000,
      speeds = DEFAULT_SPEEDS,
      chapters = [],
      showSeekBar = true,
      showDuration = true,
      showRemainingTime = true,
      showPlayPause = true,
      showMute = true,
      showFullscreen = true,
      showPip = true,
      showSpeed = true,
      showQuality = true,
      showSubtitles = true,
      showAudioTracks = true,
      showCacheBadge = true,
      showTitle = true,
      showLock = true,
      showNextPrevious = true,
      showLiveBadge = true,
      volumeGesture = true,
      brightnessGesture = true,
      horizontalSeekGesture = true,
      scrubPreview = true,
      progressIntervalMs = 250,
      seekToleranceMs = 0,
      adaptiveOnStall = true,
      minBufferMs = 15_000,
      maxBufferMs = 50_000,
      bufferForPlaybackMs = 2_500,
      rememberPosition = true,
      preload = false,
      pictureInPicture = true,
      autoEnterPipOnBackground = false,
      playInBackground = false,
      allowsExternalPlayback = true,
      ignoreSilentSwitch = 'ignore',
      mixWithOthers = 'inherit',
      preventsDisplaySleep = true,
      mirror = false,
      theme: themeProp,
      icons = {},
      renderControls,
      renderTopBar,
      renderCenter,
      renderBottomBar,
      renderSeekBar,
      renderLoader,
      renderError,
    } = props;

    const nativeRef = useRef<React.ElementRef<typeof NativeTurboVideoView>>(null);
    const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastTap = useRef({time: 0, x: 0});
    const pendingSeek = useRef<number | null>(null);
    const liveSeekAt = useRef(0);
    const positionRef = useRef(0);
    const durationRef = useRef(0);
    const scrubbingRef = useRef(false);
    const widthRef = useRef(1);
    const boosted = useRef(false);
    const rateBeforeBoost = useRef(1);
    const rateRef = useRef(props.rate ?? 1);
    const thumbCache = useRef(new Map<number, string>());

    const [playlistIndex, setPlaylistIndex] = useState(initialIndex);
    const {source, item} = resolveSource(props, playlistIndex);
    const textTracksProp = item?.textTracks ?? props.textTracks;

    const controlledPaused = props.paused !== undefined;
    const [internalPaused, setInternalPaused] = useState(props.paused ?? false);
    const paused = controlledPaused ? !!props.paused : internalPaused;
    const [internalMuted, setInternalMuted] = useState(props.muted ?? false);
    const muted = props.muted ?? internalMuted;
    const [volume, setVolume] = useState(props.volume ?? 1);
    const [brightness, setBrightness] = useState(1);
    const [rate, setRate] = useState(props.rate ?? 1);
    const [networkMode, setNetworkMode] = useState<NetworkMode>(
      props.networkMode ?? (props.dataSaver ? 'dataSaver' : 'auto'),
    );
    const [selectedTrack, setSelectedTrack] = useState(-1);
    const [selectedTextTrack, setSelectedTextTrack] = useState(
      props.selectedTextTrack ?? -1,
    );
    const [selectedAudioTrack, setSelectedAudioTrack] = useState(
      props.selectedAudioTrack ?? -1,
    );
    const [durationMs, setDurationMs] = useState(0);
    const [positionMs, setPositionMs] = useState(0);
    const [bufferedPositionMs, setBufferedPositionMs] = useState(0);
    const [bufferedRanges, setBufferedRanges] = useState<BufferedRange[]>([]);
    const [videoTracks, setVideoTracks] = useState<VideoTrack[]>([]);
    const [textTracks, setTextTracks] = useState<TextTrack[]>([]);
    const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([]);
    const [buffering, setBuffering] = useState(true);
    const [ready, setReady] = useState(false);
    const [ended, setEnded] = useState(false);
    const [error, setError] = useState<{code: string; message: string} | null>(null);
    const [pip, setPip] = useState(false);
    const [fullscreen, setFullscreen] = useState(false);
    const [locked, setLocked] = useState(false);
    const [controlsVisible, setControlsVisible] = useState(true);
    const [scrubbing, setScrubbing] = useState(false);
    const [scrubPositionMs, setScrubPositionMs] = useState(0);
    const [thumbnailUri, setThumbnailUri] = useState<string | null>(null);
    const [bandwidthBps, setBandwidthBps] = useState(0);
    const [selectedHeight, setSelectedHeight] = useState(0);
    const [fromCache, setFromCache] = useState(false);
    const [cacheBytes, setCacheBytes] = useState(0);
    const [seekFlash, setSeekFlash] = useState<string | null>(null);
    const [reloadToken, setReloadToken] = useState(0);
    const [isLive, setIsLive] = useState(false);
    const [liveOffsetMs, setLiveOffsetMs] = useState(0);
    const [externalPlaybackActive, setExternalPlaybackActive] = useState(false);
    const [metrics, setMetrics] = useState<PlaybackMetrics | null>(null);

    const theme = useMemo(() => ({...DEFAULT_THEME, ...themeProp}), [themeProp]);
    rateRef.current = rate;

    useEffect(() => {
      if (props.rate != null) setRate(props.rate);
    }, [props.rate]);
    useEffect(() => {
      if (props.volume != null) setVolume(props.volume);
    }, [props.volume]);
    useEffect(() => {
      if (props.networkMode) setNetworkMode(props.networkMode);
    }, [props.networkMode]);

    const limit = cacheLimitMb(props.cache);
    useEffect(() => {
      if (limit && NativeTurboVideoModule) {
        NativeTurboVideoModule.setCacheLimitMb(limit);
      }
    }, [limit]);

    useEffect(() => {
      if (!preload || !NativeTurboVideoModule || !source?.uri) return;
      NativeTurboVideoModule.preload(
        source.uri,
        JSON.stringify(source.headers ?? {}),
      ).catch(() => undefined);
    }, [preload, source?.uri, source?.headers]);

    useEffect(() => {
      if (item) {
        props.onPlaylistItemChange?.({index: playlistIndex, item});
      }
      thumbCache.current.clear();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playlistIndex, source?.uri]);

    const startPosition = useMemo(() => {
      if (source?.startPositionMs && source.startPositionMs > 0) {
        return source.startPositionMs;
      }
      if (rememberPosition && source?.uri) {
        return readRememberedPosition(source.uri);
      }
      return 0;
    }, [rememberPosition, source?.startPositionMs, source?.uri]);

    const bitrateCap = useMemo(() => {
      if (selectedTrack >= 0) return 0;
      if (networkMode !== 'auto') return NETWORK_BITRATES[networkMode];
      return props.maxBitrate ?? 0;
    }, [networkMode, props.maxBitrate, selectedTrack]);

    const dataSaver =
      networkMode === 'dataSaver' ||
      networkMode === 'low' ||
      (networkMode === 'auto' && !!props.dataSaver);

    const withTag = useCallback((fn: (tag: number) => void) => {
      const tag = findNodeHandle(nativeRef.current);
      if (typeof tag === 'number') fn(tag);
    }, []);

    const nativeSeek = useCallback(
      (ms: number) => {
        const next = Math.max(0, Math.round(ms));
        pendingSeek.current = next;
        positionRef.current = next;
        setPositionMs(next);
        setEnded(false);
        withTag(tag => NativeTurboVideoModule?.seekTo(tag, next));
      },
      [withTag],
    );

    const stepBy = useCallback(
      (deltaMs: number) => {
        withTag(tag => NativeTurboVideoModule?.stepBy(tag, deltaMs));
      },
      [withTag],
    );

    const setPausedValue = useCallback(
      (next: boolean) => {
        if (!controlledPaused) setInternalPaused(next);
        props.onPlaybackStateChange?.({paused: next, ended: false});
      },
      [controlledPaused, props],
    );

    const clearHideTimer = () => {
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
        hideTimer.current = null;
      }
    };

    const scheduleHide = useCallback(() => {
      clearHideTimer();
      if (!controls || paused || locked) return;
      hideTimer.current = setTimeout(() => setControlsVisible(false), controlTimeoutMs);
    }, [controlTimeoutMs, controls, locked, paused]);

    useEffect(() => {
      if (controlsVisible) scheduleHide();
      return clearHideTimer;
    }, [controlsVisible, scheduleHide]);

    useEffect(() => {
      setReady(false);
      setError(null);
      setEnded(false);
      setBuffering(true);
      setVideoTracks([]);
      setTextTracks([]);
      setAudioTracks([]);
      setSelectedTrack(-1);
    }, [source?.uri, reloadToken]);

    const requestThumb = useCallback(
      (ms: number) => {
        if (!scrubPreview) return;
        const bucket = Math.round(ms / 2000) * 2000;
        const cached = thumbCache.current.get(bucket);
        if (cached) {
          setThumbnailUri(cached);
          return;
        }
        withTag(tag => {
          NativeTurboVideoModule?.getThumbnailAt(tag, bucket)
            .then(uri => {
              thumbCache.current.set(bucket, uri);
              setThumbnailUri(uri);
            })
            .catch(() => undefined);
        });
      },
      [scrubPreview, withTag],
    );

    const beginScrub = useCallback(
      (ms: number) => {
        scrubbingRef.current = true;
        setScrubbing(true);
        setScrubPositionMs(ms);
        requestThumb(ms);
        clearHideTimer();
      },
      [requestThumb],
    );

    const updateScrub = useCallback(
      (ms: number) => {
        scrubbingRef.current = true;
        setScrubbing(true);
        setScrubPositionMs(ms);
        requestThumb(ms);
        const now = Date.now();
        if (now - liveSeekAt.current > 180) {
          liveSeekAt.current = now;
          nativeSeek(ms);
        }
      },
      [nativeSeek, requestThumb],
    );

    const endScrub = useCallback(
      (ms: number) => {
        setScrubPositionMs(ms);
        nativeSeek(ms);
        setTimeout(() => {
          scrubbingRef.current = false;
          setScrubbing(false);
          setThumbnailUri(null);
          scheduleHide();
        }, 350);
      },
      [nativeSeek, scheduleHide],
    );

    const seekBy = useCallback(
      (delta: number) => {
        const next = Math.min(
          durationRef.current || Number.MAX_SAFE_INTEGER,
          Math.max(0, positionRef.current + delta),
        );
        nativeSeek(next);
        setSeekFlash(
          delta > 0
            ? `+${Math.round(delta / 1000)}s`
            : `${Math.round(delta / 1000)}s`,
        );
        setTimeout(() => setSeekFlash(null), 600);
      },
      [nativeSeek],
    );

    const enterFullscreen = useCallback(() => {
      setFullscreen(true);
      props.onFullscreenChange?.(true);
      withTag(tag => NativeTurboVideoModule?.setFullscreen(tag, true));
    }, [props, withTag]);

    const exitFullscreen = useCallback(() => {
      setFullscreen(false);
      props.onFullscreenChange?.(false);
      withTag(tag => NativeTurboVideoModule?.setFullscreen(tag, false));
    }, [props, withTag]);

    const playNext = useCallback(() => {
      if (!playlist?.length) return;
      const next = Math.min(playlist.length - 1, playlistIndex + 1);
      if (next !== playlistIndex) {
        setPlaylistIndex(next);
        setPausedValue(false);
      }
    }, [playlist, playlistIndex, setPausedValue]);

    const playPrevious = useCallback(() => {
      if (!playlist?.length) return;
      const next = Math.max(0, playlistIndex - 1);
      if (next !== playlistIndex) {
        setPlaylistIndex(next);
        setPausedValue(false);
      }
    }, [playlist, playlistIndex, setPausedValue]);

    const captureFrame = useCallback(async () => {
      const tag = findNodeHandle(nativeRef.current);
      if (typeof tag !== 'number' || !NativeTurboVideoModule) return null;
      try {
        return await NativeTurboVideoModule.captureFrame(tag);
      } catch {
        return null;
      }
    }, []);

    const getThumbnailAt = useCallback(async (ms: number) => {
      const tag = findNodeHandle(nativeRef.current);
      if (typeof tag !== 'number' || !NativeTurboVideoModule) return null;
      try {
        return await NativeTurboVideoModule.getThumbnailAt(tag, ms);
      } catch {
        return null;
      }
    }, []);

    const getMetrics = useCallback(async () => {
      const tag = findNodeHandle(nativeRef.current);
      if (typeof tag !== 'number' || !NativeTurboVideoModule) return null;
      try {
        return await NativeTurboVideoModule.getMetrics(tag);
      } catch {
        return null;
      }
    }, []);

    const api = useMemo<VideoControlApi>(() => {
      const play = () => {
        setEnded(false);
        setPausedValue(false);
      };
      const pause = () => setPausedValue(true);
      return {
        paused,
        ended,
        buffering,
        durationMs,
        positionMs,
        bufferedPositionMs,
        bufferedRanges,
        volume,
        muted,
        rate,
        isLive,
        liveOffsetMs,
        fullscreen,
        pictureInPicture: pip,
        locked,
        title: props.title ?? source?.title,
        videoTracks,
        textTracks,
        audioTracks,
        selectedTrack,
        selectedTextTrack,
        selectedAudioTrack,
        networkMode,
        bandwidthBps,
        selectedHeight,
        fromCache,
        cacheBytes,
        error,
        scrubbing,
        scrubPositionMs,
        thumbnailUri,
        theme,
        icons,
        chapters,
        showSeekBar,
        showRemainingTime,
        playlistIndex,
        playlistCount: playlist?.length ?? 0,
        externalPlaybackActive,
        metrics,
        play,
        pause,
        togglePlay: () => {
          if (ended) {
            nativeSeek(0);
            play();
            return;
          }
          paused ? play() : pause();
        },
        seekTo: nativeSeek,
        stepBy,
        setMuted: value => setInternalMuted(value),
        setVolume: value => setVolume(Math.min(1, Math.max(0, value))),
        setRate: value => setRate(value),
        selectVideoTrack: index => setSelectedTrack(index),
        selectTextTrack: index => setSelectedTextTrack(index),
        selectAudioTrack: index => {
          setSelectedAudioTrack(index);
          withTag(tag => NativeTurboVideoModule?.selectAudioTrack(tag, index));
        },
        setNetworkMode: mode => {
          setNetworkMode(mode);
          props.onNetworkModeChange?.(mode);
        },
        enterPip: () =>
          withTag(tag => NativeTurboVideoModule?.enterPictureInPicture(tag)),
        exitPip: () =>
          withTag(tag => NativeTurboVideoModule?.exitPictureInPicture(tag)),
        enterFullscreen,
        exitFullscreen,
        toggleFullscreen: () => (fullscreen ? exitFullscreen() : enterFullscreen()),
        toggleLock: () => setLocked(value => !value),
        reload: () => {
          setReloadToken(value => value + 1);
          withTag(tag => NativeTurboVideoModule?.reload(tag));
        },
        playNext,
        playPrevious,
        captureFrame,
        beginScrub,
        updateScrub,
        endScrub,
      };
    }, [
      audioTracks,
      bandwidthBps,
      beginScrub,
      buffering,
      bufferedPositionMs,
      bufferedRanges,
      cacheBytes,
      captureFrame,
      chapters,
      durationMs,
      endScrub,
      ended,
      enterFullscreen,
      error,
      exitFullscreen,
      externalPlaybackActive,
      fromCache,
      fullscreen,
      icons,
      isLive,
      liveOffsetMs,
      locked,
      metrics,
      muted,
      nativeSeek,
      networkMode,
      paused,
      pip,
      playNext,
      playPrevious,
      playlist?.length,
      playlistIndex,
      positionMs,
      props,
      rate,
      scrubPositionMs,
      scrubbing,
      selectedAudioTrack,
      selectedHeight,
      selectedTextTrack,
      selectedTrack,
      setPausedValue,
      showRemainingTime,
      showSeekBar,
      source?.title,
      stepBy,
      textTracks,
      theme,
      thumbnailUri,
      updateScrub,
      videoTracks,
      volume,
      withTag,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        seekTo: nativeSeek,
        stepBy,
        play: () => setPausedValue(false),
        pause: () => setPausedValue(true),
        enterPip: () =>
          withTag(tag => NativeTurboVideoModule?.enterPictureInPicture(tag)),
        exitPip: () =>
          withTag(tag => NativeTurboVideoModule?.exitPictureInPicture(tag)),
        enterFullscreen,
        exitFullscreen,
        setRate,
        selectVideoTrack: setSelectedTrack,
        selectTextTrack: setSelectedTextTrack,
        selectAudioTrack: index => {
          setSelectedAudioTrack(index);
          withTag(tag => NativeTurboVideoModule?.selectAudioTrack(tag, index));
        },
        setNetworkMode,
        playNext,
        playPrevious,
        captureFrame,
        getThumbnailAt,
        getMetrics,
        reload: () => withTag(tag => NativeTurboVideoModule?.reload(tag)),
        getPosition: () => positionRef.current,
        getDuration: () => durationRef.current,
      }),
      [
        captureFrame,
        enterFullscreen,
        exitFullscreen,
        getMetrics,
        getThumbnailAt,
        nativeSeek,
        playNext,
        playPrevious,
        setPausedValue,
        stepBy,
        withTag,
      ],
    );

    const onTap = (x: number, width: number) => {
      const now = Date.now();
      const quick = now - lastTap.current.time < 280;
      if (quick && doubleTapSeekMs > 0) {
        if (x < width * 0.35) seekBy(-doubleTapSeekMs);
        else if (x > width * 0.65) seekBy(doubleTapSeekMs);
        else api.togglePlay();
        lastTap.current = {time: 0, x};
        return;
      }
      lastTap.current = {time: now, x};
      setTimeout(() => {
        if (lastTap.current.time === now) {
          setControlsVisible(value => !value);
        }
      }, 280);
    };

    if (!source?.uri) {
      return <View style={[styles.container, styles.aspect, style]} />;
    }

    const controlsNode = controls
      ? renderControls?.(api) ?? (
          <DefaultControls
            api={api}
            visible={controlsVisible || paused || !!error}
            showPlayPause={showPlayPause}
            showMute={showMute}
            showFullscreen={showFullscreen}
            showPip={showPip && pictureInPicture}
            showSpeed={showSpeed}
            showQuality={showQuality}
            showSubtitles={showSubtitles}
            showAudioTracks={showAudioTracks}
            showCacheBadge={showCacheBadge}
            showTitle={showTitle}
            showLock={showLock}
            showDuration={showDuration}
            showNextPrevious={showNextPrevious && (playlist?.length ?? 0) > 1}
            showLiveBadge={showLiveBadge}
            speeds={speeds}
            topBar={renderTopBar?.(api)}
            center={renderCenter?.(api)}
            bottomBar={renderBottomBar?.(api)}
            seekBar={renderSeekBar?.(api)}
          />
        )
      : null;

    return (
      <View
        style={[
          styles.container,
          !fullscreen && styles.aspect,
          fullscreen && styles.fullscreen,
          style,
        ]}
        onLayout={event => {
          widthRef.current = event.nativeEvent.layout.width;
        }}>
        {fullscreen ? <StatusBar hidden /> : null}
        <NativeTurboVideoView
          ref={nativeRef}
          style={StyleSheet.absoluteFill}
          sourceUri={source.uri}
          sourceHeaders={JSON.stringify(source.headers ?? {})}
          sourceType={source.type ?? 'auto'}
          paused={paused}
          repeat={repeat && !(playlist && playlist.length > 1)}
          muted={muted || volume === 0}
          volume={volume}
          rate={rate}
          resizeMode={resizeMode}
          maxBitrate={bitrateCap}
          dataSaver={dataSaver}
          cacheEnabled={cacheEnabled(props.cache)}
          progressIntervalMs={progressIntervalMs}
          startPositionMs={startPosition}
          autoPip={!!(pictureInPicture && autoEnterPipOnBackground)}
          playInBackground={playInBackground}
          title={props.title ?? source.title ?? ''}
          selectedTrack={selectedTrack}
          selectedTextTrack={selectedTextTrack}
          selectedAudioTrack={selectedAudioTrack}
          minBufferMs={minBufferMs}
          maxBufferMs={maxBufferMs}
          bufferForPlaybackMs={bufferForPlaybackMs}
          adaptiveOnStall={adaptiveOnStall}
          seekToleranceMs={seekToleranceMs}
          clipStartMs={props.clipStartMs ?? source.clipStartMs ?? -1}
          clipEndMs={props.clipEndMs ?? source.clipEndMs ?? -1}
          sideloadedTextTracksJson={JSON.stringify(textTracksProp ?? [])}
          allowsExternalPlayback={allowsExternalPlayback}
          ignoreSilentSwitch={ignoreSilentSwitch}
          mixWithOthers={mixWithOthers}
          preventsDisplaySleep={preventsDisplaySleep}
          mirror={mirror}
          onVideoLoad={event => {
            const native = event.nativeEvent;
            durationRef.current = native.durationMs;
            setDurationMs(native.durationMs);
            setIsLive(!!native.isLive || native.durationMs <= 0);
            const nextVideo = parseTracks<VideoTrack>(native.videoTracksJson);
            const nextText = parseTracks<TextTrack>(native.textTracksJson);
            const nextAudio = parseTracks<AudioTrack>(native.audioTracksJson);
            if (nextVideo.length) setVideoTracks(nextVideo);
            if (nextText.length) setTextTracks(nextText);
            if (nextAudio.length) setAudioTracks(nextAudio);
            props.onLoad?.({
              durationMs: native.durationMs,
              width: native.width,
              height: native.height,
              videoTracks: nextVideo,
              textTracks: nextText,
              audioTracks: nextAudio,
              isLive: !!native.isLive,
            });
          }}
          onVideoProgress={event => {
            const native = event.nativeEvent;
            durationRef.current = native.durationMs || durationRef.current;
            if (native.durationMs > 0) setDurationMs(native.durationMs);
            setLiveOffsetMs(native.liveOffsetMs ?? 0);
            const ranges = parseRanges(native.bufferedJson);
            setBufferedRanges(ranges);
            setBufferedPositionMs(native.bufferedPositionMs);
            const waitingForSeek =
              pendingSeek.current != null &&
              Math.abs(native.positionMs - pendingSeek.current) > 450;
            if (!scrubbingRef.current && !waitingForSeek) {
              positionRef.current = native.positionMs;
              setPositionMs(native.positionMs);
              if (rememberPosition && native.positionMs > 1000) {
                rememberPosition(source.uri, native.positionMs);
              }
            }
            if (
              pendingSeek.current != null &&
              Math.abs(native.positionMs - pendingSeek.current) <= 450
            ) {
              pendingSeek.current = null;
            }
            props.onProgress?.({
              positionMs: native.positionMs,
              durationMs: native.durationMs,
              bufferedPositionMs: native.bufferedPositionMs,
              bufferedRanges: ranges,
              liveOffsetMs: native.liveOffsetMs ?? 0,
            });
          }}
          onVideoSeek={event => {
            pendingSeek.current = null;
            positionRef.current = event.nativeEvent.positionMs;
            if (!scrubbingRef.current) {
              setPositionMs(event.nativeEvent.positionMs);
            }
            props.onSeek?.({positionMs: event.nativeEvent.positionMs});
          }}
          onVideoBuffer={event => {
            setBuffering(event.nativeEvent.isBuffering);
            props.onBuffer?.({isBuffering: event.nativeEvent.isBuffering});
          }}
          onVideoEnd={() => {
            setEnded(true);
            if (playlist && playlistIndex < playlist.length - 1) {
              playNext();
              return;
            }
            setInternalPaused(true);
            props.onEnd?.();
          }}
          onVideoError={event => {
            const next = {
              code: event.nativeEvent.code,
              message: event.nativeEvent.message,
            };
            setError(next);
            setBuffering(false);
            props.onError?.(next);
          }}
          onVideoPipChange={event => {
            setPip(event.nativeEvent.isInPip);
            props.onPipChange?.({isInPip: event.nativeEvent.isInPip});
          }}
          onVideoReady={() => {
            setReady(true);
            setBuffering(false);
            props.onReady?.();
          }}
          onVideoBandwidth={event => {
            setBandwidthBps(event.nativeEvent.bitrateEstimate);
            setSelectedHeight(event.nativeEvent.height);
            props.onBandwidth?.(event.nativeEvent);
          }}
          onVideoPlaybackState={event => {
            if (!controlledPaused) setInternalPaused(event.nativeEvent.paused);
            if (event.nativeEvent.ended) setEnded(true);
            props.onPlaybackStateChange?.(event.nativeEvent);
          }}
          onVideoCache={event => {
            setFromCache(event.nativeEvent.fromCache);
            setCacheBytes(event.nativeEvent.bytesUsed);
            props.onCache?.(event.nativeEvent);
          }}
          onVideoExternalPlayback={event => {
            setExternalPlaybackActive(event.nativeEvent.active);
            props.onExternalPlaybackChange?.(event.nativeEvent);
          }}
          onVideoMetrics={event => {
            const next: PlaybackMetrics = {
              positionMs: positionRef.current,
              durationMs: durationRef.current,
              bufferedPositionMs,
              bandwidthBps: event.nativeEvent.bandwidthBps,
              droppedFrames: event.nativeEvent.droppedFrames,
              bitrate: selectedHeight,
              width: 0,
              height: selectedHeight,
              fromCache,
              isLive,
              stallCount: event.nativeEvent.stallCount,
            };
            setMetrics(next);
            props.onMetrics?.(next);
          }}
        />
        {!ready && (poster || item?.poster) ? (
          <Image
            source={{uri: poster || item?.poster}}
            style={StyleSheet.absoluteFill}
            resizeMode={posterResizeMode}
          />
        ) : null}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={event => {
            if (scrubbingRef.current) return;
            onTap(event.nativeEvent.locationX, widthRef.current || 1);
          }}
          onLongPress={() => {
            if (paused) return;
            rateBeforeBoost.current = rateRef.current;
            boosted.current = true;
            setRate(2);
          }}
          onPressOut={() => {
            if (!boosted.current) return;
            boosted.current = false;
            setRate(rateBeforeBoost.current);
          }}
          delayLongPress={360}>
          {(volumeGesture || brightnessGesture || horizontalSeekGesture) && !locked ? (
            <GestureOverlay
              enabledVolume={volumeGesture}
              enabledBrightness={brightnessGesture}
              enabledSeek={horizontalSeekGesture}
              durationMs={durationMs}
              positionMs={positionMs}
              volume={volume}
              brightness={brightness}
              onVolume={setVolume}
              onBrightness={setBrightness}
              onSeekPreview={ms => {
                setScrubbing(true);
                setScrubPositionMs(ms);
                requestThumb(ms);
              }}
              onSeekCommit={endScrub}
            />
          ) : null}
          {controlsNode}
          {renderLoader && buffering ? renderLoader(api) : null}
          {renderError && error ? renderError(api) : null}
          {seekFlash ? (
            <View pointerEvents="none" style={styles.flash}>
              <View style={styles.flashPill}>
                <Text style={styles.flashText}>{seekFlash}</Text>
              </View>
            </View>
          ) : null}
          {scrubbing && thumbnailUri ? (
            <View pointerEvents="none" style={styles.thumbPreview}>
              <Image source={{uri: thumbnailUri}} style={styles.thumbImage} />
            </View>
          ) : null}
        </Pressable>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#000',
    overflow: 'hidden',
    width: '100%',
  },
  aspect: {
    aspectRatio: 16 / 9,
  },
  fullscreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    zIndex: 50,
    elevation: 50,
  },
  flash: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flashPill: {
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  flashText: {
    color: '#fff',
    fontWeight: '700',
  },
  thumbPreview: {
    position: 'absolute',
    left: 16,
    bottom: 84,
    width: 140,
    height: 78,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
});
