export function isCurrentSource(source: File, current: File | null): boolean {
  return current === source;
}

export function renderProgress(
  source: File,
  current: File | null,
  progress: { phase?: string; outTimeSeconds?: number },
  durationSeconds: number | null,
): { percent: number | null } | null {
  if (!isCurrentSource(source, current)) {
    return null;
  }
  if (progress.phase === "end") {
    return { percent: 100 };
  }
  if (durationSeconds === null || progress.outTimeSeconds === undefined) {
    return { percent: null };
  }
  // Only FFmpeg's final progress event can mark a render complete.
  const ratio = Math.min(Math.max(progress.outTimeSeconds / durationSeconds, 0), 0.99);
  return { percent: Math.round(ratio * 100) };
}
