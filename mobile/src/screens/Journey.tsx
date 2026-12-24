/**
 * Hành trình full-screen tab (P3 #178, mobile spec §6.6) — mobile port of
 * the extension's `JourneyDrawer` content: stats, protagonist card, the
 * nine-chapter map with bosses, recent ngộ lines and companion roster,
 * laid out as a full-screen tab instead of a drawer. Tapping a chapter
 * opens a detail sheet (§6.8 game detail). **Mở Tàng Kinh Các**, the
 * Thỉnh Kinh card at 81, the two-step Xoá hành trình, and the share
 * card sheet are included. Mobile text sizes are bumped from the drawer's
 * desktop-tiny scale for phone readability; targets stay ≥44pt.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { BookOpenText, Lock, Share2, X } from 'lucide-react';

import {
  DICTATION_GAME_VOLUMES,
  chapterNumberForTribulation,
  dictationGameScripturePage,
  type DictationGameProfile,
  createDefaultDictationGamePlay,
  dictationGameCardTier,
  type DictationGameNgoId,
  type DictationGamePlay,
} from '@riff/lib/dictation-game';

import { TierCounts } from '@riff/components/game/TierCounts';
import { Button } from '@riff/components/ui/button';

import { useBackDismiss } from '@/app/use-back';
import { dictationGamePortraitKeyForEntityId } from '@/game/art';
import { DictationGamePortrait } from '@/game/DictationGamePortrait';
import {
  DICTATION_GAME_SHARE_ACTION,
  DICTATION_GAME_SHARE_ERROR,
  DICTATION_GAME_SHARE_SUCCESS,
  dictationGameShareNgoCard,
  dictationGameSharePageCard,
  type DictationGameShareCardModel,
} from '@/game/share-model';
import { ResetJourney } from '@/screens/ResetJourney';
import { useShareCard } from '@/state/use-share-card';
import {
  DICTATION_GAME_COMPANION_FROM_START_LABEL,
  DICTATION_GAME_JOURNEY_COMPANIONS_LABEL,
  DICTATION_GAME_JOURNEY_COMPANION_JOINED,
  DICTATION_GAME_JOURNEY_LIBRARY_OPEN,
  DICTATION_GAME_JOURNEY_NGOS_LABEL,
  DICTATION_GAME_JOURNEY_PAGE_HELD,
  DICTATION_GAME_JOURNEY_PLAYER_LABEL,
  DICTATION_GAME_JOURNEY_STATS_LABEL,
  DICTATION_GAME_JOURNEY_TITLE,
  DICTATION_GAME_PRESTIGE_ACTION,
  DICTATION_GAME_PRESTIGE_DESCRIPTION,
  DICTATION_GAME_PRESTIGE_HEADING,
  DICTATION_GAME_PRESTIGE_TITLE,
  dictationGameJourneyMapLabel,
  dictationGameJourneyNgoLabel,
  dictationGameJourneyNgoStatLabel,
  dictationGameJourneyRecentNgos,
  dictationGameJourneyView,
  dictationGamePrestigeEyebrow,
  dictationGamePrestigeNextLine,
  dictationGamePrestigeStartedLine,
  dictationGamePrestigeSummaryLine,
  dictationGamePrestigeView,
  type DictationGameJourneyChapterView,
  type DictationGameJourneyCompanionView,
  type DictationGameJourneyPlayerView,
} from '@/state/journey-view';
import {
  dictationGamePrestigeMissingLine,
  dictationGameVolumeLabel,
} from '@riff/lib/dictation-game/library';

/** The protagonist frame changes at chapter-boundary form milestones. */
const PLAYER_FRAME_CLASS: Record<
  DictationGameJourneyPlayerView['form'],
  string
> = {
  stone: 'border-foreground/50 bg-secondary/30',
  monkey: 'border-foreground bg-card',
  sage: 'border-primary bg-primary/10 shadow-[2px_2px_0_var(--primary)]',
  pilgrim: 'border-foreground bg-card shadow-[2px_2px_0_var(--foreground)]',
  buddha:
    'border-primary bg-primary/20 shadow-[3px_3px_0_var(--primary)] ring-2 ring-primary/30',
};

const STATUS_ROW_CLASS = {
  cleared: 'border-foreground bg-card',
  survived: 'border-primary/70 bg-card',
  // No tint: muted words miss 4.5:1 on it in some skins.
  current: 'border-primary bg-card shadow-[2px_2px_0_var(--primary)]',
  upcoming: 'border-dashed border-foreground/30 bg-card/60',
} as const;

/**
 * "Đi cùng từ đầu" for Đường Tăng, "Đã gia nhập" for the other unlocked
 * companions, and the join hint while still locked.
 */
function companionStateLabel(
  companion: DictationGameJourneyCompanionView,
): string {
  if (!companion.unlocked) {
    return companion.joinLabel;
  }
  return companion.joinsAfterChapter <= 0
    ? DICTATION_GAME_COMPANION_FROM_START_LABEL
    : DICTATION_GAME_JOURNEY_COMPANION_JOINED;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <span className="text-[10px] font-black tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </span>
      <span className="w-full truncate text-xs leading-tight font-black tabular-nums">
        {value}
      </span>
    </div>
  );
}

export function JourneyScreen({
  profile,
  play,
  onPrestige,
  onResetGame,
  onOpenLibrary,
  onOpenCards,
  focusCards = false,
}: {
  profile: DictationGameProfile | null;
  /** Card tiers; null until loaded. */
  play: DictationGamePlay | null;
  /** Resolves true only when the new run was persisted (#185 review). */
  onPrestige: () => Promise<boolean>;
  onResetGame: () => Promise<boolean>;
  onOpenLibrary: () => void;
  /** The same library, on the cards of one quyển. */
  onOpenCards: (volumeNumber: number) => void;
  /** Coming back from those cards: the tier block takes the focus. */
  focusCards?: boolean;
}) {
  // Focus only as the block mounts, never again on a re-render.
  const focusOnMount = useRef(focusCards);
  const cardsRef = useCallback((node: HTMLButtonElement | null) => {
    if (node !== null && focusOnMount.current) {
      focusOnMount.current = false;
      node.focus();
    }
  }, []);
  const [selected, setSelected] =
    useState<DictationGameJourneyChapterView | null>(null);
  const [prestigeStarted, setPrestigeStarted] = useState<string | null>(null);
  const [prestigeError, setPrestigeError] = useState<string | null>(null);
  // Share card sheet (#180): shared busy/status controller, extension
  // toast copy rendered inline (mobile has no toast surface).
  const share = useShareCard();
  const [shareOpen, setShareOpen] = useState(false);
  const shareCloseRef = useRef<HTMLButtonElement>(null);
  const shareTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!shareOpen) return;
    shareCloseRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShareOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      shareTriggerRef.current?.focus();
    };
  }, [shareOpen]);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  // Sheet focus management: focus lands on the close button when the
  // detail opens, Escape dismisses, and closing returns focus to the
  // chapter row that opened it.
  useEffect(() => {
    if (selected === null) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelected(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      triggerRef.current?.focus();
    };
  }, [selected]);

  // Android back closes the share sheet first, then the chapter detail.
  useBackDismiss(selected !== null, () => setSelected(null));
  useBackDismiss(shareOpen, () => setShareOpen(false));

  if (profile === null) {
    return (
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <h1 className="comic-title text-xl">
          {DICTATION_GAME_JOURNEY_TITLE}
        </h1>
        <p className="text-sm font-bold text-muted-foreground" role="status">
          Đang tải hồ sơ hành trình…
        </p>
      </main>
    );
  }

  const view = dictationGameJourneyView(profile);
  const cards = play ?? createDefaultDictationGamePlay();
  const prestigeView = dictationGamePrestigeView(profile);
  // Opened ngộ lines of the selected chapter (its 9 tribulations), newest
  // first; locked lines never reach the view model, so nothing can leak.
  const selectedNgos =
    selected === null
      ? []
      : dictationGameJourneyRecentNgos(profile.journey.ngos, 81).filter(
          (ngo) =>
            ngo.volumeNumber === view.volumeNumber &&
            ngo.tribulation > (selected.number - 1) * 9 &&
            ngo.tribulation <= selected.number * 9,
        );

  // Share-card subjects from Hành trình (#180): the current chapter's page
  // (chapter 9 once the run is complete), the newest ngộ line, and this
  // quyển's final summary — each only when already opened.
  const shareChapter =
    view.chapters.find((chapter) => chapter.status === 'current') ??
    view.chapters[view.chapters.length - 1] ??
    null;
  const shareChapterPage =
    shareChapter !== null && shareChapter.scriptureOpened && shareChapter.scriptureId !== null
      ? dictationGameScripturePage(shareChapter.scriptureId)
      : null;
  const shareChapterCard: DictationGameShareCardModel | null =
    shareChapterPage === null
      ? null
      : dictationGameSharePageCard(shareChapterPage, profile.journey.scriptures);
  const latestNgo = view.recentNgos[0] ?? null;
  const shareNgoCard =
    latestNgo === null
      ? null
      : dictationGameShareNgoCard({
          volume: latestNgo.volumeNumber,
          tribulation: latestNgo.tribulation,
          chapter: chapterNumberForTribulation(latestNgo.tribulation),
          chapterName:
            DICTATION_GAME_VOLUMES.find(
              (volume) => volume.number === latestNgo.volumeNumber,
            )?.chapters.find(
              (chapter) =>
                chapter.number ===
                chapterNumberForTribulation(latestNgo.tribulation),
            )?.name ?? '',
          opened: true,
          text: latestNgo.text,
          tier: dictationGameCardTier(
            cards,
            latestNgo.id as DictationGameNgoId,
          ),
        });
  const shareVolume =
    DICTATION_GAME_VOLUMES.find(
      (volume) => volume.number === view.volumeNumber,
    ) ?? null;
  const shareFinalPage =
    shareVolume !== null &&
    profile.journey.scriptures.includes(shareVolume.final.id)
      ? dictationGameScripturePage(shareVolume.final.id)
      : null;
  const shareFinalCard: DictationGameShareCardModel | null =
    shareFinalPage === null
      ? null
      : dictationGameSharePageCard(shareFinalPage, profile.journey.scriptures);
  const shareOptions: {
    id: string;
    label: string;
    hint: string;
    card: DictationGameShareCardModel | null;
  }[] = [
    {
      id: 'chapter',
      label:
        shareChapter === null
          ? 'Trang chặng hiện tại'
          : `Trang chặng ${shareChapter.number}`,
      hint:
        shareChapterCard !== null
          ? shareChapterCard.title
          : shareChapter === null
            ? ''
            : `Hạ boss chặng ${shareChapter.number} để mở trang`,
      card: shareChapterCard,
    },
    {
      id: 'ngo',
      label: 'Ngộ mới nhất',
      hint:
        shareNgoCard !== null && latestNgo !== null
          ? latestNgo.volumeNumber === view.volumeNumber
            ? `Ngộ #${latestNgo.tribulation}`
            : `${dictationGameVolumeLabel(latestNgo.volumeNumber)} · Ngộ #${latestNgo.tribulation}`
          : 'Chưa có dòng ngộ nào',
      card: shareNgoCard,
    },
    {
      id: 'final',
      label: 'Trang tổng kết',
      hint:
        shareFinalCard !== null
          ? shareFinalCard.title
          : 'Đạt 81 kiếp nạn để nhận',
      card: shareFinalCard,
    },
  ];

  const runShare = async (card: DictationGameShareCardModel | null) => {
    if (card === null || share.busy) return;
    const outcome = await share.exportCard(card);
    // Shared or cancelled: close silently; failure keeps the sheet open
    // with the error line (hook status) so the learner can retry.
    if (outcome === 'shared' || outcome === 'cancelled') {
      setShareOpen(false);
    }
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-[calc(0.75rem+var(--tab-bar-clearance))]">
        <div className="flex flex-col gap-1">
          <span className="inline-flex w-fit -rotate-2 items-center rounded-sm border-2 border-primary px-1.5 py-0.5 text-[10px] font-black tracking-[0.1em] text-primary uppercase">
            Tây Du Ký
          </span>
          {/* mt-2: the Comic face draws its Vietnamese accents above the line. */}
          <h1 className="comic-title mt-2 text-2xl leading-none">
            {DICTATION_GAME_JOURNEY_TITLE}
          </h1>
          <p className="text-xs font-bold text-muted-foreground">
            {view.progressLabel} · {view.runLabel}
          </p>
        </div>

        <div className="mt-3 flex flex-col gap-3">
          <section
            aria-label={DICTATION_GAME_JOURNEY_STATS_LABEL}
            className="grid grid-cols-3 gap-1 rounded-md border-2 border-foreground/20 bg-secondary/30 px-1.5 py-1.5"
          >
            <Stat label="Cấp" value={String(view.level)} />
            <Stat
              label="XP"
              value={
                view.maxLevel ? 'Tối đa' : `${view.xp}/${view.xpToNextLevel}`
              }
            />
            <Stat label="Chuỗi" value={String(view.streak)} />
            <div className="col-span-3 border-t-2 border-foreground/20 pt-1">
              <TierCounts
                buttonRef={cardsRef}
                heldNgoIds={profile.journey.ngos}
                label={dictationGameJourneyNgoStatLabel(view.volumeNumber)}
                onOpen={onOpenCards}
                play={cards}
                value={`${view.ngosOpened}/${view.totalNgos}`}
                volumeNumber={view.volumeNumber}
              />
            </div>
          </section>

          <section
            aria-label={DICTATION_GAME_JOURNEY_PLAYER_LABEL}
            className={`flex items-center gap-2 rounded-md border-2 px-2 py-2 ${PLAYER_FRAME_CLASS[view.player.form]}`}
            data-form={view.player.form}
          >
            <span
              aria-hidden="true"
              className="size-12 shrink-0 overflow-hidden rounded-full border-2 border-foreground bg-background"
            >
              <DictationGamePortrait portraitKey="te-thien" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] leading-none font-black tracking-[0.1em] text-primary uppercase">
                {DICTATION_GAME_JOURNEY_PLAYER_LABEL}
              </p>
              <p className="mt-0.5 truncate text-sm leading-tight font-black">
                {view.player.name}
              </p>
              <p className="truncate text-[11px] leading-tight font-bold text-muted-foreground">
                {view.player.formLabel}
              </p>
              <p className="text-[11px] leading-tight font-bold">
                {view.player.stateLabel}
              </p>
            </div>
          </section>

          <p className="text-xs font-black">{view.volumeName}</p>

          <ol
            aria-label={dictationGameJourneyMapLabel(view.volumeNumber)}
            className="flex flex-col gap-2"
          >
            {view.chapters.map((chapter) => (
              <li key={chapter.number}>
                <button
                  aria-current={
                    chapter.status === 'current' ? 'step' : undefined
                  }
                  className={`min-h-11 w-full rounded-md border-2 px-2.5 py-2 text-left ${STATUS_ROW_CLASS[chapter.status]}`}
                  onClick={(event) => {
                    triggerRef.current = event.currentTarget;
                    setSelected(chapter);
                  }}
                  type="button"
                >
                  <span className="flex items-center gap-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-foreground bg-background text-[11px] font-black">
                      {chapter.number}
                    </span>
                    <span
                      className={`min-w-0 flex-1 truncate text-[13px] leading-tight font-black ${
                        chapter.status === 'upcoming'
                          ? 'text-muted-foreground'
                          : ''
                      }`}
                    >
                      Chặng {chapter.number} · {chapter.name}
                    </span>
                    {chapter.scriptureOpened ? (
                      <BookOpenText
                        aria-label={DICTATION_GAME_JOURNEY_PAGE_HELD}
                        className="size-4 shrink-0 text-primary"
                        role="img"
                      />
                    ) : null}
                    {chapter.status === 'upcoming' ? (
                      <Lock
                        aria-label={chapter.statusLabel}
                        className="size-4 shrink-0 text-muted-foreground"
                        role="img"
                      />
                    ) : null}
                    <span className="shrink-0 text-[11px] font-black text-muted-foreground tabular-nums">
                      {chapter.completedTribulations}/
                      {chapter.totalTribulations}
                    </span>
                  </span>

                  {/* Not reached yet: one row; the sheet has the rest. */}
                  {chapter.status !== 'upcoming' ? (
                    <>
                      <span className="mt-1 block text-[11px] leading-snug font-bold text-muted-foreground">
                        {chapter.theme}
                      </span>

                      <span className="mt-1.5 flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="size-9 shrink-0 overflow-hidden rounded-full border-2 border-foreground/50 bg-background"
                        >
                          <DictationGamePortrait
                            portraitKey={dictationGamePortraitKeyForEntityId(
                              chapter.boss.id,
                            )}
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs leading-tight font-black">
                            {chapter.boss.name}
                          </span>
                          <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                            {chapter.boss.title}
                          </span>
                        </span>
                      </span>

                      {/* Ink on the current row: primary text misses 4.5:1
                          on the card in Băng từ and Phòng thu light. */}
                      <span className="mt-1.5 block text-[11px] leading-snug font-bold">
                        {chapter.statusLabel}
                      </span>

                      {chapter.scriptureOpened &&
                      chapter.status !== 'cleared' ? (
                        <span
                          className={`mt-0.5 block text-[11px] leading-snug font-bold ${
                            chapter.status === 'current' ? '' : 'text-primary'
                          }`}
                        >
                          {DICTATION_GAME_JOURNEY_PAGE_HELD}
                        </span>
                      ) : null}

                      {chapter.companion !== null ? (
                        <span className="mt-0.5 block text-[11px] leading-snug font-bold text-muted-foreground">
                          {chapter.companion.name} ·{' '}
                          {companionStateLabel(chapter.companion)}
                        </span>
                      ) : null}
                    </>
                  ) : null}
                </button>
              </li>
            ))}
          </ol>

          {view.recentNgos.length > 0 ? (
            <section
              aria-label={DICTATION_GAME_JOURNEY_NGOS_LABEL}
              className="flex flex-col gap-1.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[11px] font-black tracking-[0.08em] uppercase">
                  {DICTATION_GAME_JOURNEY_NGOS_LABEL}
                </h2>
                <p className="text-[11px] font-black text-muted-foreground">
                  {view.ngosOpened}/{view.totalNgos}
                </p>
              </div>
              <ul className="flex flex-col gap-1.5">
                {view.recentNgos.map((ngo) => (
                  <li
                    className="rounded-md border-2 border-foreground/20 bg-card px-2.5 py-2"
                    key={ngo.id}
                  >
                    <p className="text-[10px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                      {dictationGameJourneyNgoLabel(
                        ngo.tribulation,
                        ngo.volumeNumber,
                      )}
                    </p>
                    <p
                      className="mt-0.5 text-xs leading-snug font-bold"
                      lang="vi"
                    >
                      {ngo.text}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section
            aria-label={DICTATION_GAME_JOURNEY_COMPANIONS_LABEL}
            className="flex flex-col gap-1.5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[11px] font-black tracking-[0.08em] uppercase">
                {DICTATION_GAME_JOURNEY_COMPANIONS_LABEL}
              </h2>
              <p className="text-[11px] font-black text-muted-foreground">
                {
                  view.companions.filter((companion) => companion.unlocked)
                    .length
                }
                /{view.companions.length}
              </p>
            </div>
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              {view.companionsHint}
            </p>
            <ul className="grid grid-cols-2 gap-2">
              {view.companions.map((companion) => (
                <li
                  className={`rounded-md border-2 px-2 py-2 ${
                    companion.unlocked
                      ? 'border-foreground bg-card'
                      : 'border-dashed border-foreground/30 bg-card/50 text-muted-foreground'
                  }`}
                  key={companion.id}
                >
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`size-10 shrink-0 overflow-hidden rounded-full border-2 border-foreground/50 bg-background ${
                        !companion.unlocked ? 'opacity-40 grayscale' : ''
                      }`}
                    >
                      <DictationGamePortrait
                        portraitKey={dictationGamePortraitKeyForEntityId(
                          companion.id,
                        )}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs leading-tight font-black">
                        {companion.name}
                      </p>
                      <p className="truncate text-[11px] leading-tight">
                        {companion.title}
                      </p>
                    </div>
                    {!companion.unlocked ? (
                      <Lock
                        aria-hidden="true"
                        className="ml-auto size-4 shrink-0"
                      />
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug font-bold">
                    {companionStateLabel(companion)}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug">
                    {companion.beat}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          <div className="flex gap-2">
            <Button
              className="min-h-11 flex-1 px-3"
              onClick={onOpenLibrary}
              type="button"
              variant="outline"
            >
              <BookOpenText aria-hidden="true" className="size-4" />
              {DICTATION_GAME_JOURNEY_LIBRARY_OPEN}
            </Button>
            <Button
              className="min-h-11 flex-1 px-3"
              onClick={(event) => {
                shareTriggerRef.current = event.currentTarget;
                share.clearStatus();
                setShareOpen(true);
              }}
              type="button"
              variant="outline"
            >
              <Share2 aria-hidden="true" className="size-4" />
              {DICTATION_GAME_SHARE_ACTION}
            </Button>
          </div>

          {share.status !== null ? (
            <p
              className={`text-center text-xs leading-snug font-black ${
                share.status === 'success'
                  ? 'text-primary'
                  : 'text-destructive'
              }`}
              role="status"
            >
              {share.status === 'success'
                ? DICTATION_GAME_SHARE_SUCCESS
                : DICTATION_GAME_SHARE_ERROR}
            </p>
          ) : null}

          {prestigeView.eligible ? (
            <section
              aria-label={DICTATION_GAME_PRESTIGE_TITLE}
              className="relative overflow-hidden rounded-md border-2 border-primary bg-primary/5 px-3 py-3"
            >
              <div className="flex flex-col gap-1.5">
                <p className="text-[10px] font-black tracking-widest text-primary uppercase">
                  {dictationGamePrestigeEyebrow(prestigeView)}
                </p>
                <p className="comic-title text-lg leading-none">
                  {DICTATION_GAME_PRESTIGE_HEADING}
                </p>
                <p className="text-xs leading-snug font-bold">
                  {dictationGamePrestigeSummaryLine(prestigeView)}
                </p>
                <p
                  className={`text-xs leading-snug font-bold ${
                    prestigeView.finalStatus.complete ? '' : 'text-primary'
                  }`}
                >
                  {dictationGamePrestigeMissingLine(prestigeView.finalStatus)}
                </p>
                <p className="text-xs leading-snug font-bold">
                  {dictationGamePrestigeNextLine(prestigeView)}
                </p>
                <p className="text-[11px] leading-snug font-bold text-muted-foreground">
                  {DICTATION_GAME_PRESTIGE_DESCRIPTION}
                </p>
                <Button
                  className="mt-1.5 min-h-11 w-full px-3"
                  onClick={() => {
                    // Capture the started line BEFORE the run resets;
                    // show it only when the new run persisted (#185
                    // review), an honest error line otherwise.
                    const line = dictationGamePrestigeStartedLine(prestigeView);
                    void (async () => {
                      if (await onPrestige()) {
                        setPrestigeError(null);
                        setPrestigeStarted(line);
                      } else {
                        setPrestigeError(
                          'Chưa lưu được ván mới xuống máy; hồ sơ sẽ được ghi lại ở lần lưu game tiếp theo.',
                        );
                      }
                    })();
                  }}
                  type="button"
                >
                  {DICTATION_GAME_PRESTIGE_ACTION}
                </Button>
              </div>
            </section>
          ) : null}

          {prestigeStarted !== null ? (
            <p
              className="text-center text-xs leading-snug font-black text-primary"
              role="status"
            >
              {prestigeStarted}
            </p>
          ) : null}

          {prestigeError !== null ? (
            <p
              className="text-center text-xs leading-snug font-bold text-destructive"
              role="alert"
            >
              {prestigeError}
            </p>
          ) : null}

          <ResetJourney onReset={onResetGame} />
        </div>
      </div>

      {selected !== null ? (
        <div
          aria-labelledby="journey-chapter-detail-title"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center"
          role="dialog"
        >
          <button
            aria-hidden="true"
            className="absolute inset-0 bg-foreground/40"
            onClick={() => setSelected(null)}
            tabIndex={-1}
            type="button"
          />
          <div className="relative w-full max-w-[560px] rounded-t-2xl border-2 border-b-0 border-foreground bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px))]">
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/30"
            />
            <button
              aria-label="Đóng"
              className="absolute top-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-md"
              onClick={() => setSelected(null)}
              ref={closeRef}
              type="button"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
            <p
              className="pr-12 text-base leading-snug font-black"
              id="journey-chapter-detail-title"
            >
              Chặng {selected.number} · {selected.name}
            </p>
            <p className="mt-1 text-xs leading-snug font-bold text-muted-foreground">
              {selected.theme}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <span
                aria-hidden="true"
                className={`size-14 shrink-0 overflow-hidden rounded-full border-2 border-foreground bg-background ${
                  selected.status === 'upcoming' ? 'opacity-50 grayscale' : ''
                }`}
              >
                <DictationGamePortrait
                  portraitKey={dictationGamePortraitKeyForEntityId(
                    selected.boss.id,
                  )}
                />
              </span>
              <div className="min-w-0">
                <p className="text-sm leading-tight font-black">
                  {selected.boss.name}
                </p>
                <p className="text-xs leading-tight font-bold text-muted-foreground">
                  {selected.boss.title}
                </p>
                <p className="mt-1 text-xs leading-snug font-bold">
                  {selected.boss.defeated ? 'Đã hạ boss' : 'Chưa hạ boss'}
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-snug font-bold">
              {selected.status === 'current'
                ? selected.statusLabel
                : `${selected.statusLabel} · ${selected.completedTribulations}/${selected.totalTribulations} kiếp nạn`}
            </p>
            <p className="mt-1 text-xs leading-snug font-bold text-primary">
              {selected.scriptureOpened
                ? DICTATION_GAME_JOURNEY_PAGE_HELD
                : 'Chưa có trang kinh'}
            </p>
            {selected.companion !== null ? (
              <p className="mt-1 text-xs leading-snug font-bold text-muted-foreground">
                {selected.companion.name} ·{' '}
                {companionStateLabel(selected.companion)} —{' '}
                {selected.companion.beat}
              </p>
            ) : null}
            {selectedNgos.length > 0 ? (
              <div className="mt-3">
                <h3 className="text-[11px] font-black tracking-[0.08em] uppercase">
                  Ngộ chặng này
                </h3>
                <ul className="mt-1.5 flex flex-col gap-1.5">
                  {selectedNgos.map((ngo) => (
                    <li
                      className="rounded-md border-2 border-foreground/20 bg-card px-2.5 py-2"
                      key={ngo.id}
                    >
                      <p className="text-[10px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                        {dictationGameJourneyNgoLabel(ngo.tribulation)}
                      </p>
                      <p
                        className="mt-0.5 text-xs leading-snug font-bold"
                        lang="vi"
                      >
                        {ngo.text}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {shareOpen ? (
        <div
          aria-labelledby="journey-share-title"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center"
          role="dialog"
        >
          <button
            aria-hidden="true"
            className="absolute inset-0 bg-foreground/40"
            onClick={() => setShareOpen(false)}
            tabIndex={-1}
            type="button"
          />
          <div className="relative w-full max-w-[560px] rounded-t-2xl border-2 border-b-0 border-foreground bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px))]">
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/30"
            />
            <button
              aria-label="Đóng"
              className="absolute top-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-md"
              onClick={() => setShareOpen(false)}
              ref={shareCloseRef}
              type="button"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
            <p
              className="pr-12 text-base leading-snug font-black"
              id="journey-share-title"
            >
              {DICTATION_GAME_SHARE_ACTION}
            </p>
            <p className="mt-1 text-xs leading-snug font-bold text-muted-foreground">
              Ảnh 1080×1350, chỉ ở trên máy — chọn một card đã mở.
            </p>
            <div className="mt-3 flex flex-col gap-2">
              {shareOptions.map((option) => (
                <button
                  className={`flex min-h-11 w-full flex-col rounded-md border-2 px-3 py-2 text-left ${
                    option.card !== null && !share.busy
                      ? 'border-foreground bg-card shadow-[2px_2px_0_var(--foreground)]'
                      : 'border-dashed border-foreground/30 bg-card/60 text-muted-foreground'
                  }`}
                  disabled={option.card === null || share.busy}
                  key={option.id}
                  onClick={() => void runShare(option.card)}
                  type="button"
                >
                  <span className="text-sm leading-tight font-black">
                    {option.label}
                  </span>
                  <span className="text-[11px] leading-snug font-bold">
                    {option.hint}
                  </span>
                </button>
              ))}
            </div>
            {share.status === 'error' ? (
              <p
                className="mt-2 text-center text-xs leading-snug font-black text-destructive"
                role="status"
              >
                {DICTATION_GAME_SHARE_ERROR}
              </p>
            ) : null}
            {share.busy ? (
              <p
                className="mt-2 text-center text-xs leading-snug font-bold text-muted-foreground"
                role="status"
              >
                Đang tạo ảnh…
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </main>
  );
}
