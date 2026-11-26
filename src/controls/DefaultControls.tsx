import React, {useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type {NetworkMode, VideoControlApi, VideoTrack} from '../types';
import {formatTime} from '../time';
import {SeekBar} from './SeekBar';

type Props = {
  api: VideoControlApi;
  visible: boolean;
  showPlayPause: boolean;
  showMute: boolean;
  showFullscreen: boolean;
  showPip: boolean;
  showSpeed: boolean;
  showQuality: boolean;
  showSubtitles: boolean;
  showAudioTracks?: boolean;
  showCacheBadge: boolean;
  showTitle: boolean;
  showLock: boolean;
  showDuration: boolean;
  showNextPrevious?: boolean;
  showLiveBadge?: boolean;
  speeds: number[];
  topBar?: React.ReactNode;
  center?: React.ReactNode;
  bottomBar?: React.ReactNode;
  seekBar?: React.ReactNode;
};

function IconButton({
  label,
  color,
  onPress,
}: {
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={styles.iconButton}>
      <Text style={[styles.icon, {color}]}>{label}</Text>
    </Pressable>
  );
}

function trackLabel(track: VideoTrack): string {
  if (track.height > 0) {
    return `${track.height}p`;
  }
  if (track.bitrate > 0) {
    return `${Math.round(track.bitrate / 1000)} kbps`;
  }
  return track.label || 'Quality';
}

const NETWORK_LABEL: Record<NetworkMode, string> = {
  auto: 'Auto',
  dataSaver: 'Data saver',
  low: 'Low data',
  medium: 'Medium',
  high: 'High',
};

export function DefaultControls({
  api,
  visible,
  showPlayPause,
  showMute,
  showFullscreen,
  showPip,
  showSpeed,
  showQuality,
  showSubtitles,
  showAudioTracks = true,
  showCacheBadge,
  showTitle,
  showLock,
  showDuration,
  showNextPrevious = false,
  showLiveBadge = true,
  speeds,
  topBar,
  center,
  bottomBar,
  seekBar,
}: Props) {
  const [sheet, setSheet] = useState<
    'none' | 'speed' | 'quality' | 'text' | 'audio'
  >('none');
  const theme = api.theme;

  if (api.locked) {
    if (!visible) {
      return null;
    }
    return (
      <View style={styles.lockOnly} pointerEvents="box-none">
        <IconButton
          label={api.icons.unlock ? '' : 'Unlock'}
          color={theme.iconColor}
          onPress={api.toggleLock}
        />
      </View>
    );
  }

  const selected =
    api.videoTracks.find(track => track.index === api.selectedTrack) ?? null;
  const qualityLabel =
    api.networkMode !== 'auto'
      ? NETWORK_LABEL[api.networkMode]
      : selected
        ? trackLabel(selected)
        : 'Auto';

  const lowNetwork = api.bandwidthBps > 0 && api.bandwidthBps < 600_000;

  return (
    <View style={styles.fill} pointerEvents="box-none">
      {api.buffering ? (
        <View style={styles.loader} pointerEvents="none">
          <ActivityIndicator color={theme.accentColor} size="large" />
        </View>
      ) : null}

      {api.error ? (
        <View style={styles.errorBox}>
          <Text style={[styles.errorTitle, {color: theme.textColor}]}>
            Playback failed
          </Text>
          <Text style={[styles.errorBody, {color: theme.textColor}]}>
            {api.error.message}
          </Text>
          <Pressable style={styles.retry} onPress={api.reload}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {visible ? (
        <View style={styles.shade} pointerEvents="box-none">
          {topBar ?? (
            <View
              style={[styles.topBar, {backgroundColor: theme.controlsBackground}]}>
              <Text
                numberOfLines={1}
                style={[styles.title, {color: theme.textColor, fontSize: theme.fontSize + 2}]}>
                {showTitle ? api.title ?? '' : ''}
              </Text>
              <View style={styles.row}>
                {showCacheBadge && api.fromCache ? (
                  <Text style={[styles.badge, {color: theme.accentColor}]}>Cached</Text>
                ) : null}
                {showLiveBadge && api.isLive ? (
                  <Text style={[styles.badge, {color: '#FF4D4F'}]}>LIVE</Text>
                ) : null}
                {lowNetwork ? (
                  <Text style={[styles.badge, {color: theme.accentColor}]}>
                    Low network
                  </Text>
                ) : null}
                {api.externalPlaybackActive ? (
                  <Text style={[styles.badge, {color: theme.accentColor}]}>
                    AirPlay
                  </Text>
                ) : null}
                {showPip ? (
                  <IconButton
                    label="PiP"
                    color={theme.iconColor}
                    onPress={api.pictureInPicture ? api.exitPip : api.enterPip}
                  />
                ) : null}
                {showMute ? (
                  <IconButton
                    label={api.muted || api.volume === 0 ? 'Unmute' : 'Mute'}
                    color={theme.iconColor}
                    onPress={() => api.setMuted(!(api.muted || api.volume === 0))}
                  />
                ) : null}
                {showLock ? (
                  <IconButton
                    label="Lock"
                    color={theme.iconColor}
                    onPress={api.toggleLock}
                  />
                ) : null}
              </View>
            </View>
          )}

          {center ??
            (showPlayPause ? (
              <View style={styles.center} pointerEvents="box-none">
                <View style={styles.centerRow}>
                  {showNextPrevious ? (
                    <IconButton
                      label="Prev"
                      color={theme.iconColor}
                      onPress={api.playPrevious}
                    />
                  ) : null}
                  <Pressable style={styles.play} onPress={api.togglePlay}>
                    {api.ended && api.icons.replay ? (
                      api.icons.replay
                    ) : !api.ended && api.paused && api.icons.play ? (
                      api.icons.play
                    ) : !api.ended && !api.paused && api.icons.pause ? (
                      api.icons.pause
                    ) : (
                      <Text style={[styles.playIcon, {color: theme.iconColor}]}>
                        {api.ended ? 'Replay' : api.paused ? 'Play' : 'Pause'}
                      </Text>
                    )}
                  </Pressable>
                  {showNextPrevious ? (
                    <IconButton
                      label="Next"
                      color={theme.iconColor}
                      onPress={api.playNext}
                    />
                  ) : null}
                </View>
              </View>
            ) : (
              <View style={styles.center} />
            ))}

          {bottomBar ?? (
            <View
              style={[styles.bottom, {backgroundColor: theme.controlsBackground}]}>
              {api.showSeekBar
                ? seekBar ?? (
                    <SeekBar
                      durationMs={api.durationMs}
                      positionMs={api.scrubbing ? api.scrubPositionMs : api.positionMs}
                      bufferedPositionMs={api.bufferedPositionMs}
                      bufferedRanges={api.bufferedRanges}
                      chapters={api.chapters}
                      playedColor={theme.playedColor}
                      bufferedColor={theme.bufferedColor}
                      trackColor={theme.trackColor}
                      thumbColor={theme.thumbColor}
                      height={theme.seekBarHeight}
                      textColor={theme.textColor}
                      disabled={api.isLive}
                      onScrubStart={api.beginScrub}
                      onScrub={api.updateScrub}
                      onScrubEnd={api.endScrub}
                    />
                  )
                : null}
              <View style={styles.bottomRow}>
                <Text style={[styles.time, {color: theme.textColor, fontSize: theme.fontSize}]}>
                  {api.isLive
                    ? 'LIVE'
                    : showDuration
                      ? `${formatTime(api.positionMs)} / ${formatTime(api.durationMs)}`
                      : formatTime(api.positionMs)}
                  {api.showRemainingTime && !api.isLive
                    ? `  -${formatTime(Math.max(0, api.durationMs - api.positionMs))}`
                    : ''}
                </Text>
                <View style={styles.row}>
                  {showSpeed ? (
                    <IconButton
                      label={`${api.rate}x`}
                      color={theme.iconColor}
                      onPress={() => setSheet(sheet === 'speed' ? 'none' : 'speed')}
                    />
                  ) : null}
                  {showQuality ? (
                    <IconButton
                      label={qualityLabel}
                      color={theme.iconColor}
                      onPress={() =>
                        setSheet(sheet === 'quality' ? 'none' : 'quality')
                      }
                    />
                  ) : null}
                  {showSubtitles && api.textTracks.length > 0 ? (
                    <IconButton
                      label="CC"
                      color={
                        api.selectedTextTrack >= 0
                          ? theme.accentColor
                          : theme.iconColor
                      }
                      onPress={() => setSheet(sheet === 'text' ? 'none' : 'text')}
                    />
                  ) : null}
                  {showAudioTracks && api.audioTracks.length > 1 ? (
                    <IconButton
                      label="Audio"
                      color={theme.iconColor}
                      onPress={() =>
                        setSheet(sheet === 'audio' ? 'none' : 'audio')
                      }
                    />
                  ) : null}
                  {showFullscreen ? (
                    <IconButton
                      label={api.fullscreen ? 'Exit' : 'Full'}
                      color={theme.iconColor}
                      onPress={api.toggleFullscreen}
                    />
                  ) : null}
                </View>
              </View>
            </View>
          )}
        </View>
      ) : null}

      {sheet !== 'none' ? (
        <View style={styles.sheet}>
          {sheet === 'speed'
            ? speeds.map(speed => (
                <Pressable
                  key={speed}
                  style={styles.sheetRow}
                  onPress={() => {
                    api.setRate(speed);
                    setSheet('none');
                  }}>
                  <Text
                    style={[
                      styles.sheetText,
                      {color: speed === api.rate ? theme.accentColor : theme.textColor},
                    ]}>
                    {speed}x
                  </Text>
                </Pressable>
              ))
            : null}
          {sheet === 'quality' ? (
            <>
              {(['auto', 'dataSaver', 'low', 'medium', 'high'] as NetworkMode[]).map(
                mode => (
                  <Pressable
                    key={mode}
                    style={styles.sheetRow}
                    onPress={() => {
                      api.setNetworkMode(mode);
                      api.selectVideoTrack(-1);
                      setSheet('none');
                    }}>
                    <Text
                      style={[
                        styles.sheetText,
                        {
                          color:
                            api.networkMode === mode && api.selectedTrack < 0
                              ? theme.accentColor
                              : theme.textColor,
                        },
                      ]}>
                      {NETWORK_LABEL[mode]}
                    </Text>
                  </Pressable>
                ),
              )}
              {api.videoTracks.map(track => (
                <Pressable
                  key={track.index}
                  style={styles.sheetRow}
                  onPress={() => {
                    api.setNetworkMode('auto');
                    api.selectVideoTrack(track.index);
                    setSheet('none');
                  }}>
                  <Text
                    style={[
                      styles.sheetText,
                      {
                        color:
                          api.selectedTrack === track.index
                            ? theme.accentColor
                            : theme.textColor,
                      },
                    ]}>
                    {trackLabel(track)}
                    {track.bitrate > 0
                      ? `  ${Math.round(track.bitrate / 1000)} kbps`
                      : ''}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}
          {sheet === 'text' ? (
            <>
              <Pressable
                style={styles.sheetRow}
                onPress={() => {
                  api.selectTextTrack(-1);
                  setSheet('none');
                }}>
                <Text
                  style={[
                    styles.sheetText,
                    {color: api.selectedTextTrack < 0 ? theme.accentColor : theme.textColor},
                  ]}>
                  Off
                </Text>
              </Pressable>
              {api.textTracks.map(track => (
                <Pressable
                  key={track.index}
                  style={styles.sheetRow}
                  onPress={() => {
                    api.selectTextTrack(track.index);
                    setSheet('none');
                  }}>
                  <Text
                    style={[
                      styles.sheetText,
                      {
                        color:
                          api.selectedTextTrack === track.index
                            ? theme.accentColor
                            : theme.textColor,
                      },
                    ]}>
                    {track.label || track.language || `Track ${track.index + 1}`}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}
          {sheet === 'audio'
            ? api.audioTracks.map(track => (
                <Pressable
                  key={track.index}
                  style={styles.sheetRow}
                  onPress={() => {
                    api.selectAudioTrack(track.index);
                    setSheet('none');
                  }}>
                  <Text
                    style={[
                      styles.sheetText,
                      {
                        color:
                          api.selectedAudioTrack === track.index
                            ? theme.accentColor
                            : theme.textColor,
                      },
                    ]}>
                    {track.label || track.language || `Audio ${track.index + 1}`}
                  </Text>
                </Pressable>
              ))
            : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFillObject,
  },
  shade: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    minHeight: 44,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    flex: 1,
    fontWeight: '600',
    marginRight: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    marginRight: 8,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  play: {
    minWidth: 84,
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  playIcon: {
    fontSize: 16,
    fontWeight: '700',
  },
  bottom: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 8,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  time: {
    fontVariant: ['tabular-nums'],
  },
  iconButton: {
    minWidth: 36,
    height: 32,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 12,
    fontWeight: '700',
  },
  loader: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  errorBody: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 12,
  },
  retry: {
    backgroundColor: '#3DDCFF',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  retryText: {
    color: '#041820',
    fontWeight: '700',
  },
  sheet: {
    position: 'absolute',
    right: 8,
    bottom: 64,
    minWidth: 160,
    borderRadius: 10,
    backgroundColor: 'rgba(12,16,20,0.94)',
    paddingVertical: 6,
  },
  sheetRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sheetText: {
    fontSize: 14,
    fontWeight: '600',
  },
  lockOnly: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'flex-end',
    padding: 12,
  },
});
