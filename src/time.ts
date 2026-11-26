export function formatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return '0:00';
  }
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => value.toString().padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${minutes}:${pad(seconds)}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function ratioToMs(ratio: number, durationMs: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    return 0;
  }
  return Math.round(clamp(ratio, 0, 1) * durationMs);
}

export type BufferedRange = {
  startMs: number;
  endMs: number;
};

export function parseRanges(json: string | undefined): BufferedRange[] {
  if (!json) {
    return [];
  }
  try {
    const parsed = JSON.parse(json) as BufferedRange[];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      range =>
        Number.isFinite(range?.startMs) && Number.isFinite(range?.endMs),
    );
  } catch {
    return [];
  }
}

export function parseTracks<T>(json: string | undefined): T[] {
  if (!json) {
    return [];
  }
  try {
    const parsed = JSON.parse(json) as T[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
