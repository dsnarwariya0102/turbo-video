import type {HostComponent, ViewProps} from 'react-native';
import type {
  DirectEventHandler,
  Double,
  Int32,
  WithDefault,
} from 'react-native/Libraries/Types/CodegenTypes';
import codegenNativeComponent from 'react-native/Libraries/Utilities/codegenNativeComponent';

export type LoadEvent = Readonly<{
  durationMs: Double;
  width: Int32;
  height: Int32;
  videoTracksJson: string;
  textTracksJson: string;
  audioTracksJson: string;
  isLive: boolean;
}>;

export type ProgressEvent = Readonly<{
  positionMs: Double;
  durationMs: Double;
  bufferedPositionMs: Double;
  bufferedJson: string;
  liveOffsetMs: Double;
}>;

export type BufferEvent = Readonly<{isBuffering: boolean}>;
export type SeekEvent = Readonly<{positionMs: Double}>;
export type EndEvent = Readonly<{ended: boolean}>;
export type ErrorEvent = Readonly<{code: string; message: string}>;
export type PipEvent = Readonly<{isInPip: boolean}>;
export type ReadyEvent = Readonly<{ready: boolean}>;
export type BandwidthEvent = Readonly<{
  bitrateEstimate: Double;
  width: Int32;
  height: Int32;
  bitrate: Int32;
}>;
export type PlaybackEvent = Readonly<{paused: boolean; ended: boolean}>;
export type CacheEvent = Readonly<{bytesUsed: Double; fromCache: boolean}>;
export type ExternalPlaybackEvent = Readonly<{active: boolean; deviceName: string}>;
export type MetricsEvent = Readonly<{
  droppedFrames: Int32;
  stallCount: Int32;
  bandwidthBps: Double;
}>;

export interface NativeProps extends ViewProps {
  sourceUri?: string;
  sourceHeaders?: string;
  sourceType?: WithDefault<string, 'auto'>;
  paused?: WithDefault<boolean, true>;
  repeat?: WithDefault<boolean, false>;
  muted?: WithDefault<boolean, false>;
  volume?: WithDefault<Double, 1>;
  rate?: WithDefault<Double, 1>;
  resizeMode?: WithDefault<string, 'contain'>;
  maxBitrate?: WithDefault<Double, 0>;
  dataSaver?: WithDefault<boolean, false>;
  cacheEnabled?: WithDefault<boolean, true>;
  progressIntervalMs?: WithDefault<Int32, 250>;
  startPositionMs?: WithDefault<Double, 0>;
  autoPip?: WithDefault<boolean, false>;
  playInBackground?: WithDefault<boolean, false>;
  title?: string;
  selectedTrack?: WithDefault<Int32, -1>;
  selectedTextTrack?: WithDefault<Int32, -1>;
  selectedAudioTrack?: WithDefault<Int32, -1>;
  minBufferMs?: WithDefault<Int32, 15000>;
  maxBufferMs?: WithDefault<Int32, 50000>;
  bufferForPlaybackMs?: WithDefault<Int32, 2500>;
  adaptiveOnStall?: WithDefault<boolean, true>;
  seekToleranceMs?: WithDefault<Int32, 0>;
  clipStartMs?: WithDefault<Double, -1>;
  clipEndMs?: WithDefault<Double, -1>;
  sideloadedTextTracksJson?: string;
  allowsExternalPlayback?: WithDefault<boolean, true>;
  ignoreSilentSwitch?: WithDefault<string, 'ignore'>;
  mixWithOthers?: WithDefault<string, 'inherit'>;
  preventsDisplaySleep?: WithDefault<boolean, true>;
  mirror?: WithDefault<boolean, false>;
  onVideoLoad?: DirectEventHandler<LoadEvent>;
  onVideoProgress?: DirectEventHandler<ProgressEvent>;
  onVideoBuffer?: DirectEventHandler<BufferEvent>;
  onVideoSeek?: DirectEventHandler<SeekEvent>;
  onVideoEnd?: DirectEventHandler<EndEvent>;
  onVideoError?: DirectEventHandler<ErrorEvent>;
  onVideoPipChange?: DirectEventHandler<PipEvent>;
  onVideoReady?: DirectEventHandler<ReadyEvent>;
  onVideoBandwidth?: DirectEventHandler<BandwidthEvent>;
  onVideoPlaybackState?: DirectEventHandler<PlaybackEvent>;
  onVideoCache?: DirectEventHandler<CacheEvent>;
  onVideoExternalPlayback?: DirectEventHandler<ExternalPlaybackEvent>;
  onVideoMetrics?: DirectEventHandler<MetricsEvent>;
}

export default codegenNativeComponent<NativeProps>(
  'TurboVideoView',
) as HostComponent<NativeProps>;
