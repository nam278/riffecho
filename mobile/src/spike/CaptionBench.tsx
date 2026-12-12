import { useEffect, useRef, useState } from 'react';
import { parseYouTubeUrl } from '@riff/lib/youtube';
import { loadCaptions } from '@/platform/captions';
import { nativeFetch } from '@/platform/native-http';
import {
  summarizeBench,
  type BenchEntry,
} from './caption-bench';

const PLACEHOLDER = [
  'https://www.youtube.com/watch?v=...',
  'https://youtu.be/...',
  '',
  'Nhóm cần chạy: 5 manual · 5 ASR · 2 VI native · 2 tlang-only',
  '2 music · 1 dài >1h · 1 Shorts · 1 age-restricted · 1 live · 1 no-caption',
].join('\n');

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function CaptionBench({
  initialText = '',
  autoRun = false,
}: {
  initialText?: string;
  autoRun?: boolean;
}) {
  const [text, setText] = useState(initialText);
  const [entries, setEntries] = useState<BenchEntry[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [copied, setCopied] = useState(false);
  const autoRanRef = useRef(false);

  const summary = summarizeBench(entries);

  async function run(): Promise<void> {
    const lines = text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    setRunning(true);
    setEntries([]);
    setCopied(false);
    setProgress({ done: 0, total: lines.length });
    const results: BenchEntry[] = [];

    for (let index = 0; index < lines.length; index += 1) {
      const url = lines[index];
      const started = performance.now();
      const parsed = parseYouTubeUrl(url);

      if (!parsed) {
        results.push({
          url,
          videoId: null,
          ok: false,
          reason: 'bad-url',
          elapsedMs: Math.round(performance.now() - started),
        });
      } else {
        try {
          const load = await loadCaptions(parsed.videoId, {
            fetchImpl: nativeFetch,
            getVideo: async () => null,
            putVideo: async () => {},
            now: () => Date.now(),
          });
          const elapsedMs = Math.round(performance.now() - started);
          results.push(
            load.ok
              ? {
                  url,
                  videoId: parsed.videoId,
                  ok: true,
                  elapsedMs,
                  segmentCount: load.video.transcript.segments.length,
                  track: load.video.transcript.track,
                  lang: load.video.transcript.lang,
                }
              : {
                  url,
                  videoId: parsed.videoId,
                  ok: false,
                  reason: load.reason,
                  elapsedMs,
                },
          );
        } catch (error) {
          results.push({
            url,
            videoId: parsed.videoId,
            ok: false,
            reason: error instanceof Error ? error.message : 'unknown',
            elapsedMs: Math.round(performance.now() - started),
          });
        }
      }

      setEntries([...results]);
      setProgress({ done: index + 1, total: lines.length });
      if (index < lines.length - 1) await delay(750);
    }

    setRunning(false);
  }

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(JSON.stringify(entries, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1_500);
    } catch {
      setCopied(false);
    }
  }

  useEffect(() => {
    if (!autoRun || autoRanRef.current) return;
    autoRanRef.current = true;
    void run();
  });

  return (
    <section className="mt-4 rounded-lg border border-neutral-300 p-3">
      <h2 className="text-sm font-semibold">Caption bench</h2>
      <p className="mt-1 text-xs text-neutral-500">
        Mỗi dòng một URL. Chạy tuần tự, cách nhau 750ms, không đọc cache.
      </p>
      <textarea
        className="mt-2 h-32 w-full resize-y rounded border border-neutral-300 p-2 font-mono text-xs"
        placeholder={PLACEHOLDER}
        value={text}
        onChange={(event) => setText(event.target.value)}
        disabled={running}
      />
      <div className="mt-2 flex items-center gap-2">
        <button
          className="rounded bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          onClick={() => void run()}
          disabled={running}
        >
          {running ? `Đang chạy ${progress.done}/${progress.total}` : 'Chạy'}
        </button>
        <button
          className="rounded border border-neutral-300 px-3 py-1.5 text-xs disabled:opacity-50"
          onClick={() => void copy()}
          disabled={entries.length === 0}
        >
          {copied ? 'Đã copy' : 'Copy JSON'}
        </button>
      </div>

      {entries.length > 0 && (
        <>
          <p className="mt-2 text-xs text-neutral-600">
            {summary.succeeded}/{summary.parsed} thành công · p50{' '}
            {summary.p50Ms}ms · p95 {summary.p95Ms}ms · rate{' '}
            {(summary.successRate * 100).toFixed(0)}%
          </p>
          {entries.some((entry) => !entry.ok) && (
            <p className="mt-1 break-all text-[10px] text-red-600">
              {entries
                .filter((entry) => !entry.ok)
                .map((entry) => `${entry.videoId ?? 'bad-url'}:${entry.reason}`)
                .join(' · ')}
            </p>
          )}
          <details className="mt-1">
            <summary className="cursor-pointer text-[10px] text-neutral-500">
              JSON
            </summary>
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap text-[10px] text-neutral-700">
              {JSON.stringify(entries, null, 2)}
            </pre>
          </details>
          {entries.length > 0 && autoRun && (
            <pre className="mt-2 whitespace-pre-wrap text-[10px] leading-tight text-neutral-700">
              {entries
                .map(
                  (entry) =>
                    `${entry.videoId ?? 'bad-url'} ${entry.ok ? 'ok' : entry.reason} ${entry.elapsedMs}ms ${entry.segmentCount ?? '-'} ${entry.track ?? '-'}/${entry.lang ?? '-'}`,
                )
                .join('\n')}
            </pre>
          )}
          <table className="mt-2 w-full text-left text-[11px]">
            <thead>
              <tr className="border-b border-neutral-300">
                <th className="py-1">URL</th>
                <th>Kết quả</th>
                <th>ms</th>
                <th>Câu</th>
                <th>Track</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => (
                <tr key={`${entry.url}-${index}`} className="border-b border-neutral-200">
                  <td className="max-w-40 truncate py-1" title={entry.url}>
                    {entry.url}
                  </td>
                  <td>{entry.ok ? 'ok' : entry.reason}</td>
                  <td>{entry.elapsedMs}</td>
                  <td>{entry.segmentCount ?? '—'}</td>
                  <td>
                    {entry.track ? `${entry.track}/${entry.lang}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
