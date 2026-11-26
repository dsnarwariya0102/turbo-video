import type {ReactNode} from 'react';
import type {StyleProp, ViewStyle} from 'react-native';

export type ResizeMode = 'contain' | 'cover' | 'stretch';
export type SourceType = 'auto' | 'mp4' | 'hls' | 'dash';
export type NetworkMode = 'auto' | 'dataSaver' | 'low' | 'medium' | 'high';
export type IgnoreSilentSwitch = 'inherit' | 'ignore' | 'obey';
export type MixWithOthers = 'inherit' | 'mix' | 'duck';

export type TurboVideoSource = {
  uri: string;
  headers?: Record<string, string>;
  type?: SourceType;
  title?: string;
  artist?: string;
  artwork?: string;
  startPositionMs?: number;
  clipStartMs?: number;
  clipEndMs?: number;
};

export type SideloadedTextTrack = {
  uri: string;
  label: string;
  language?: string;
  type?: 'vtt' | 'srt' | 'ttml';
};

export type VideoTrack = {
  index: number;
  width: number;
  height: number;
  bitrate: number;
  codec?: string;
  label: string;
};

export type TextTrack = {
  index: number;
  label: string;
  language?: string;
  sideloaded?: boolean;
};

export type AudioTrack = {
  index: number;
  label: string;
  language?: string;
  channels?: number;
};

export type BufferedRange = {
  startMs: number;
  endMs: number;
};

export type Chapter = {
  timeMs: number;
  title: string;
};

export type CacheStats = {
  bytesUsed: number;
  bytesLimit: number;
  fileCount: number;
};

export type PlaybackMetrics = {
  positionMs: number;
  durationMs: number;
  bufferedPositionMs: number;
  bandwidthBps: number;
  droppedFrames: number;
  bitrate: number;
  width: number;
  height: number;
  fromCache: boolean;
  isLive: boolean;
  stallCount: number;
};

export type DownloadInfo = {
  id: string;
  uri: string;
  title: string;
  state: 'queued' | 'downloading' | 'completed' | 'failed' | 'removed' | string;
  bytesDownloaded: number;
  bytesTotal: number;
  localUri: string;
  progress: number;
};

export type PlaylistItem = TurboVideoSource & {
  id?: string;
  poster?: string;
  textTracks?: SideloadedTextTrack[];
};

export type TurboVideoTheme = {
  accentColor?: string;
  playedColor?: string;
  bufferedColor?: string;
  trackColor?: string;
  thumbColor?: string;
  iconColor?: string;
  textColor?: string;
  controlsBackground?: string;
  seekBarHeight?: number;
  fontSize?: number;
};

export type ControlIcons = {
  play?: ReactNode;
  pause?: ReactNode;
  replay?: ReactNode;
  mute?: ReactNode;
  unmute?: ReactNode;
  fullscreen?: ReactNode;
  exitFullscreen?: ReactNode;
  pip?: ReactNode;
  speed?: ReactNode;
  quality?: ReactNode;
  lock?: ReactNode;
  unlock?: ReactNode;
  subtitles?: ReactNode;
  audio?: ReactNode;
  next?: ReactNode;
  previous?: ReactNode;
  airplay?: ReactNode;
};

export type VideoControlApi = {
  paused: boolean;
  ended: boolean;
  buffering: boolean;
  durationMs: number;
  positionMs: number;
  bufferedPositionMs: number;
  bufferedRanges: BufferedRange[];
  volume: number;
  muted: boolean;
  rate: number;
  isLive: boolean;
  liveOffsetMs: number;
  fullscreen: boolean;
  pictureInPicture: boolean;
  locked: boolean;
  title?: string;
  videoTracks: VideoTrack[];
  textTracks: TextTrack[];
  audioTracks: AudioTrack[];
  selectedTrack: number;
  selectedTextTrack: number;
  selectedAudioTrack: number;
  networkMode: NetworkMode;
  bandwidthBps: number;
  selectedHeight: number;
  fromCache: boolean;
  cacheBytes: number;
  error?: {code: string; message: string} | null;
  scrubbing: boolean;
  scrubPositionMs: number;
  thumbnailUri?: string | null;
  theme: Required<TurboVideoTheme>;
  icons: ControlIcons;
  chapters: Chapter[];
  showSeekBar: boolean;
  showRemainingTime: boolean;
  playlistIndex: number;
  playlistCount: number;
  externalPlaybackActive: boolean;
  metrics: PlaybackMetrics | null;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  seekTo: (positionMs: number) => void;
  stepBy: (deltaMs: number) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  setRate: (rate: number) => void;
  selectVideoTrack: (index: number) => void;
  selectTextTrack: (index: number) => void;
  selectAudioTrack: (index: number) => void;
  setNetworkMode: (mode: NetworkMode) => void;
  enterPip: () => void;
  exitPip: () => void;
  enterFullscreen: () => void;
  exitFullscreen: () => void;
  toggleFullscreen: () => void;
  toggleLock: () => void;
  reload: () => void;
  playNext: () => void;
  playPrevious: () => void;
  captureFrame: () => Promise<string | null>;
  beginScrub: (positionMs: number) => void;
  updateScrub: (positionMs: number) => void;
  endScrub: (positionMs: number) => void;
};

export type TurboVideoProps = {
  source?: TurboVideoSource;
  playlist?: PlaylistItem[];
  initialIndex?: number;
  style?: StyleProp<ViewStyle>;
  paused?: boolean;
  repeat?: boolean;
  muted?: boolean;
  volume?: number;
  rate?: number;
  resizeMode?: ResizeMode;
  poster?: string;
  posterResizeMode?: ResizeMode;
  title?: string;

  textTracks?: SideloadedTextTrack[];
  selectedTextTrack?: number;
  selectedAudioTrack?: number;

  networkMode?: NetworkMode;
  dataSaver?: boolean;
  maxBitrate?: number;
  minBufferMs?: number;
  maxBufferMs?: number;
  bufferForPlaybackMs?: number;
  adaptiveOnStall?: boolean;
  progressIntervalMs?: number;
  seekToleranceMs?: number;
  clipStartMs?: number;
  clipEndMs?: number;

  cache?: boolean | {enabled?: boolean; maxSizeMb?: number};
  preload?: boolean;
  rememberPosition?: boolean;
  useOfflineWhenAvailable?: boolean;

  pictureInPicture?: boolean;
  autoEnterPipOnBackground?: boolean;
  playInBackground?: boolean;
  allowsExternalPlayback?: boolean;
  ignoreSilentSwitch?: IgnoreSilentSwitch;
  mixWithOthers?: MixWithOthers;
  preventsDisplaySleep?: boolean;
  mirror?: boolean;

  controls?: boolean;
  controlTimeoutMs?: number;
  doubleTapSeekMs?: number;
  speeds?: number[];
  chapters?: Chapter[];
  showSeekBar?: boolean;
  showDuration?: boolean;
  showRemainingTime?: boolean;
  showPlayPause?: boolean;
  showMute?: boolean;
  showFullscreen?: boolean;
  showPip?: boolean;
  showSpeed?: boolean;
  showQuality?: boolean;
  showSubtitles?: boolean;
  showAudioTracks?: boolean;
  showCacheBadge?: boolean;
  showTitle?: boolean;
  showLock?: boolean;
  showNextPrevious?: boolean;
  showLiveBadge?: boolean;
  volumeGesture?: boolean;
  brightnessGesture?: boolean;
  horizontalSeekGesture?: boolean;
  scrubPreview?: boolean;
  theme?: TurboVideoTheme;
  icons?: ControlIcons;

  renderControls?: (api: VideoControlApi) => ReactNode;
  renderTopBar?: (api: VideoControlApi) => ReactNode;
  renderCenter?: (api: VideoControlApi) => ReactNode;
  renderBottomBar?: (api: VideoControlApi) => ReactNode;
  renderSeekBar?: (api: VideoControlApi) => ReactNode;
  renderLoader?: (api: VideoControlApi) => ReactNode;
  renderError?: (api: VideoControlApi) => ReactNode;

  onLoad?: (event: {
    durationMs: number;
    width: number;
    height: number;
    videoTracks: VideoTrack[];
    textTracks: TextTrack[];
    audioTracks: AudioTrack[];
    isLive: boolean;
  }) => void;
  onProgress?: (event: {
    positionMs: number;
    durationMs: number;
    bufferedPositionMs: number;
    bufferedRanges: BufferedRange[];
    liveOffsetMs: number;
  }) => void;
  onSeek?: (event: {positionMs: number}) => void;
  onEnd?: () => void;
  onError?: (event: {code: string; message: string}) => void;
  onBuffer?: (event: {isBuffering: boolean}) => void;
  onReady?: () => void;
  onPipChange?: (event: {isInPip: boolean}) => void;
  onFullscreenChange?: (fullscreen: boolean) => void;
  onPlaybackStateChange?: (event: {paused: boolean; ended: boolean}) => void;
  onBandwidth?: (event: {
    bitrateEstimate: number;
    width: number;
    height: number;
    bitrate: number;
  }) => void;
  onCache?: (event: {bytesUsed: number; fromCache: boolean}) => void;
  onNetworkModeChange?: (mode: NetworkMode) => void;
  onPlaylistItemChange?: (event: {index: number; item: PlaylistItem}) => void;
  onExternalPlaybackChange?: (event: {active: boolean; deviceName: string}) => void;
  onMetrics?: (metrics: PlaybackMetrics) => void;
};

export type TurboVideoRef = {
  seekTo: (positionMs: number) => void;
  stepBy: (deltaMs: number) => void;
  play: () => void;
  pause: () => void;
  enterPip: () => void;
  exitPip: () => void;
  enterFullscreen: () => void;
  exitFullscreen: () => void;
  setRate: (rate: number) => void;
  selectVideoTrack: (index: number) => void;
  selectTextTrack: (index: number) => void;
  selectAudioTrack: (index: number) => void;
  setNetworkMode: (mode: NetworkMode) => void;
  playNext: () => void;
  playPrevious: () => void;
  captureFrame: () => Promise<string | null>;
  getThumbnailAt: (positionMs: number) => Promise<string | null>;
  getMetrics: () => Promise<PlaybackMetrics | null>;
  reload: () => void;
  getPosition: () => number;
  getDuration: () => number;
};

export const DEFAULT_THEME: Required<TurboVideoTheme> = {
  accentColor: '#3DDCFF',
  playedColor: '#3DDCFF',
  bufferedColor: 'rgba(255,255,255,0.35)',
  trackColor: 'rgba(255,255,255,0.18)',
  thumbColor: '#FFFFFF',
  iconColor: '#FFFFFF',
  textColor: '#FFFFFF',
  controlsBackground: 'rgba(0,0,0,0.45)',
  seekBarHeight: 3,
  fontSize: 12,
};

export const NETWORK_BITRATES: Record<NetworkMode, number> = {
  auto: 0,
  low: 250_000,
  dataSaver: 450_000,
  medium: 1_200_000,
  high: 8_000_000,
};

export const DEFAULT_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

const rememberedPositions = new Map<string, number>();

export function rememberPosition(uri: string, positionMs: number): void {
  if (!uri || positionMs < 0) {
    return;
  }
  rememberedPositions.set(uri, positionMs);
}

export function readRememberedPosition(uri: string): number {
  return rememberedPositions.get(uri) ?? 0;
}
