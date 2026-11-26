import NativeTurboVideoModule, {
  type CacheStats,
  type DownloadInfo,
  type PlaybackMetrics,
} from './specs/NativeTurboVideoModule';

export async function preloadVideo(
  uri: string,
  headers?: Record<string, string>,
): Promise<boolean> {
  if (!NativeTurboVideoModule) {
    return false;
  }
  return NativeTurboVideoModule.preload(uri, JSON.stringify(headers ?? {}));
}

export async function clearVideoCache(): Promise<boolean> {
  if (!NativeTurboVideoModule) {
    return false;
  }
  return NativeTurboVideoModule.clearCache();
}

export async function getVideoCacheStats(): Promise<CacheStats | null> {
  if (!NativeTurboVideoModule) {
    return null;
  }
  return NativeTurboVideoModule.getCacheStats();
}

export function setVideoCacheLimitMb(limitMb: number): void {
  NativeTurboVideoModule?.setCacheLimitMb(limitMb);
}

export async function downloadVideoOffline(
  uri: string,
  options?: {headers?: Record<string, string>; title?: string},
): Promise<DownloadInfo | null> {
  if (!NativeTurboVideoModule) {
    return null;
  }
  return NativeTurboVideoModule.downloadOffline(
    uri,
    JSON.stringify(options?.headers ?? {}),
    options?.title ?? 'Offline video',
  );
}

export async function listOfflineDownloads(): Promise<DownloadInfo[]> {
  if (!NativeTurboVideoModule) {
    return [];
  }
  try {
    const json = await NativeTurboVideoModule.getDownloads();
    const parsed = JSON.parse(json) as DownloadInfo[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function removeOfflineDownload(id: string): Promise<boolean> {
  if (!NativeTurboVideoModule) {
    return false;
  }
  return NativeTurboVideoModule.removeDownload(id);
}

export async function getOfflineLocalUri(id: string): Promise<string> {
  if (!NativeTurboVideoModule) {
    return '';
  }
  return NativeTurboVideoModule.getOfflineLocalUri(id);
}

export type {CacheStats, DownloadInfo, PlaybackMetrics};
