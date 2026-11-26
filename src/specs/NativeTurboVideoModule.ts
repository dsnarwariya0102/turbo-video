import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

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
  state: string;
  bytesDownloaded: number;
  bytesTotal: number;
  localUri: string;
  progress: number;
};

export interface Spec extends TurboModule {
  seekTo(reactTag: number, positionMs: number): void;
  stepBy(reactTag: number, deltaMs: number): void;
  enterPictureInPicture(reactTag: number): void;
  exitPictureInPicture(reactTag: number): void;
  reload(reactTag: number): void;
  setFullscreen(reactTag: number, enabled: boolean): void;
  selectAudioTrack(reactTag: number, index: number): void;
  setClipRange(reactTag: number, startMs: number, endMs: number): void;
  setAllowsExternalPlayback(reactTag: number, enabled: boolean): void;
  captureFrame(reactTag: number): Promise<string>;
  getThumbnailAt(reactTag: number, positionMs: number): Promise<string>;
  getMetrics(reactTag: number): Promise<PlaybackMetrics>;
  preload(uri: string, headersJson: string): Promise<boolean>;
  clearCache(): Promise<boolean>;
  getCacheStats(): Promise<CacheStats>;
  setCacheLimitMb(limitMb: number): void;
  downloadOffline(uri: string, headersJson: string, title: string): Promise<DownloadInfo>;
  getDownloads(): Promise<string>;
  removeDownload(id: string): Promise<boolean>;
  getOfflineLocalUri(id: string): Promise<string>;
}

export default TurboModuleRegistry.get<Spec>('TurboVideoModule');
