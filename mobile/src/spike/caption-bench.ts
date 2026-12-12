export type BenchEntry = {
  url: string;
  videoId: string | null;
  ok: boolean;
  reason?: string;
  elapsedMs: number;
  segmentCount?: number;
  track?: string;
  lang?: string;
};

export type BenchSummary = {
  total: number;
  parsed: number;
  succeeded: number;
  failed: number;
  successRate: number;
  p50Ms: number;
  p95Ms: number;
};

/** Nearest-rank percentile over a copy of `values`; empty input is 0. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.min(rank, sorted.length - 1)];
}

export function summarizeBench(entries: BenchEntry[]): BenchSummary {
  const parsedEntries = entries.filter((entry) => entry.videoId !== null);
  const succeeded = parsedEntries.filter((entry) => entry.ok).length;
  const latencies = parsedEntries.map((entry) => entry.elapsedMs);

  return {
    total: entries.length,
    parsed: parsedEntries.length,
    succeeded,
    failed: parsedEntries.length - succeeded,
    successRate: parsedEntries.length === 0 ? 0 : succeeded / parsedEntries.length,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
  };
}
