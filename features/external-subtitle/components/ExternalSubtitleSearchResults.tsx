/**
 * Per-provider external-subtitle search results (#288 owner tweak, replacing
 * #285's merged list). The parallel search answer is grouped into four
 * provider tabs — SubDL, OpenSubtitles, MySubs, OpenSubtitles v3 — so the
 * learner sees why a keyed source needs a key and a keyless source is empty.
 * Tabs use Base UI tablist/tab/tabpanel semantics with arrow-key navigation;
 * the first tab with results is selected once per search, and the learner's
 * chosen tab survives later async result/status updates.
 */

import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  EXTERNAL_SUBTITLE_PROVIDERS,
  chooseExternalSubtitleSearchTab,
  currentExternalSubtitleSearchTab,
  externalSubtitleLanguageLabel,
  externalSubtitleProviderStatusCopy,
  externalSubtitleProviderTabIndicator,
  externalSubtitleSearchGroups,
  formatExternalSubtitleDownloads,
  initialExternalSubtitleSearchTabState,
  type ExternalSubtitleProviderStatus,
  type ExternalSubtitleSearchResult,
} from '@/lib/external-subtitle-providers';
import type { ExternalSubtitleSlot } from '@/lib/external-subtitle';
import { cn } from '@/lib/utils';

export function ExternalSubtitleSearchResults({
  results,
  statuses,
  downloading,
  onChoose,
}: {
  results: ExternalSubtitleSearchResult[];
  statuses: ExternalSubtitleProviderStatus[];
  downloading: { id: string; slot: ExternalSubtitleSlot } | null;
  onChoose: (result: ExternalSubtitleSearchResult, slot: ExternalSubtitleSlot) => void;
}) {
  const groups = externalSubtitleSearchGroups(results, statuses);
  const [tabState, setTabState] = useState(() =>
    initialExternalSubtitleSearchTabState(groups),
  );
  const selected = currentExternalSubtitleSearchTab(tabState, groups);

  return (
    <Tabs
      className="flex min-w-0 flex-col gap-1"
      onValueChange={(value) => {
        if (
          typeof value === 'string' &&
          (EXTERNAL_SUBTITLE_PROVIDERS as readonly string[]).includes(value)
        ) {
          setTabState((current) =>
            chooseExternalSubtitleSearchTab(
              current,
              value as (typeof EXTERNAL_SUBTITLE_PROVIDERS)[number],
            ),
          );
        }
      }}
      value={selected}
    >
      <TabsList
        aria-label="Kết quả theo nguồn"
        className="grid h-auto! w-full min-w-0 grid-cols-4 gap-0.5 rounded-lg border-2 border-foreground bg-card/60 p-0.5"
      >
        {groups.map((group) => {
          const statusCopy = externalSubtitleProviderStatusCopy(group.status);
          const problem =
            group.status.state === 'error' ||
            group.status.state === 'missing-key';
          return (
            <TabsTrigger
              aria-label={`${group.label}: ${statusCopy}`}
              className={cn(
                'h-auto min-w-0 flex-col gap-0 rounded-md px-0.5 py-1 text-[10px] leading-tight font-black whitespace-normal',
                problem && 'text-destructive/90 dark:text-destructive',
              )}
              key={group.provider}
              title={statusCopy}
              value={group.provider}
            >
              <span className="max-w-full truncate">{group.shortLabel}</span>
              <span
                className={cn(
                  'max-w-full truncate text-[9px] leading-none font-bold',
                  problem
                    ? 'text-destructive'
                    : 'text-muted-foreground',
                )}
              >
                {externalSubtitleProviderTabIndicator(group)}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>

      {groups.map((group) => (
        <TabsContent
          className="min-w-0 text-[11px]"
          key={group.provider}
          value={group.provider}
        >
          {group.results.length > 0 ? (
            <ul
              aria-label={`Kết quả từ ${group.label}`}
              className="flex max-h-56 flex-col gap-1 overflow-y-auto pr-0.5"
            >
              {group.results.map((result) => {
                const downloads = formatExternalSubtitleDownloads(
                  result.downloads,
                );
                const busy = downloading?.id === result.id;
                const languageLabel = externalSubtitleLanguageLabel(
                  result.language,
                );
                return (
                  <li
                    className="flex flex-col gap-0.5 rounded-md border-2 border-foreground/15 bg-card px-1.5 py-1"
                    key={`${result.provider}:${result.id}`}
                  >
                    <div className="flex min-w-0 items-center gap-1">
                      <Badge
                        className="h-4 max-w-[96px] shrink-0 truncate px-1.5 text-[10px] font-black"
                        title={languageLabel}
                        variant="outline"
                      >
                        {languageLabel}
                      </Badge>
                      {downloads !== null ? (
                        <span className="ml-auto flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-muted-foreground">
                          <Download aria-hidden="true" className="size-3" />
                          {downloads}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex min-w-0 items-center gap-1">
                      <span
                        className="min-w-0 flex-1 truncate text-[11px] font-bold"
                        title={result.name}
                      >
                        {result.name}
                      </span>
                      <Button
                        aria-label={`Chọn làm phụ đề chính: ${result.name}`}
                        className="h-6 shrink-0 px-1.5 text-[10px] font-black"
                        disabled={downloading !== null}
                        onClick={() => onChoose(result, 'primary')}
                        size="xs"
                        type="button"
                        variant="default"
                      >
                        {busy && downloading?.slot === 'primary' ? (
                          <Loader2
                            aria-hidden="true"
                            className="size-3 animate-spin"
                          />
                        ) : null}
                        Chính
                      </Button>
                      <Button
                        aria-label={`Chọn làm phụ đề phụ: ${result.name}`}
                        className="h-6 shrink-0 px-1.5 text-[10px] font-black"
                        disabled={downloading !== null}
                        onClick={() => onChoose(result, 'secondary')}
                        size="xs"
                        type="button"
                        variant="outline"
                      >
                        {busy && downloading?.slot === 'secondary' ? (
                          <Loader2
                            aria-hidden="true"
                            className="size-3 animate-spin"
                          />
                        ) : null}
                        Phụ
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p
              className={cn(
                'px-0.5 text-[10px] leading-tight font-bold',
                group.status.state === 'error' ||
                  group.status.state === 'missing-key'
                  ? 'text-destructive/90 dark:text-destructive'
                  : 'text-muted-foreground',
              )}
              role={
                group.status.state === 'error' ||
                group.status.state === 'missing-key'
                  ? 'status'
                  : undefined
              }
            >
              {group.status.state === 'missing-key'
                ? 'Chưa có key — thêm trong Cài đặt.'
                : externalSubtitleProviderStatusCopy(group.status)}
            </p>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
