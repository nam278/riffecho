// @vitest-environment happy-dom
/** The Mẫu câu tab both apps draw (#261): what it shows and what each tap asks. */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LessonView, type LessonViewProps } from '@/components/lesson/LessonView';
import type { Lesson } from '@/lib/lesson';
import type { LessonState } from '@/lib/lesson-runner';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const LESSON: Lesson = {
  model: 'Google Gemini · Gemini 3.8 Flash',
  phrases: [
    {
      en: 'worth it',
      vi: 'đáng công',
      use: 'khi cân nhắc',
      segmentId: 'seg_1000',
      startMs: 1000,
      endMs: 1900,
    },
    {
      en: 'get back to you',
      vi: 'trả lời bạn sau',
      use: 'khi chưa trả lời ngay được',
      segmentId: 'seg_65000',
      startMs: 65_000,
      endMs: 66_000,
    },
  ],
  grammar: [
    {
      pattern: 'end up + V-ing',
      vi: 'rốt cuộc làm gì',
      quote: 'we ended up staying home',
      example: 'I ended up walking.',
      segmentId: 'seg_3000',
      startMs: 3000,
      endMs: 4000,
    },
  ],
  nextPart: 0,
  dryParts: 0,
};

const state = (patch: Partial<LessonState> = {}): LessonState => ({
  videoId: 'aaaaaaaaaaa',
  status: 'idle',
  restoring: false,
  lesson: null,
  error: null,
  added: null,
  canAddMore: false,
  unsaved: false,
  ...patch,
});
const ready = (patch: Partial<LessonState> = {}) =>
  state({ status: 'ready', lesson: LESSON, canAddMore: true, ...patch });

let root: Root | null = null;
let host: HTMLElement;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

async function show(patch: Partial<LessonViewProps> = {}) {
  const spies = {
    create: vi.fn(),
    more: vi.fn(),
    stop: vi.fn(),
    remove: vi.fn(),
    retry: vi.fn(),
    onOpenSettings: vi.fn(),
    copyPrompt: vi.fn(() => 'THE PROMPT'),
    onPlay: vi.fn(),
    onPractise: vi.fn(),
    write: vi.fn(async () => {}),
  };
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: spies.write },
  });
  const props: LessonViewProps = {
    state: state(),
    setup: { configured: true, providerLabel: 'Google Gemini' },
    captions: true,
    playingKey: null,
    playDisabled: false,
    actions: spies,
    onOpenSettings: spies.onOpenSettings,
    copyPrompt: spies.copyPrompt,
    onPlay: spies.onPlay,
    onPractise: spies.onPractise,
    ...patch,
  };
  if (root === null) {
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
  }
  await act(async () => root?.render(createElement(LessonView, props)));
  return spies;
}

const buttons = (within: ParentNode = document.body) =>
  [...within.querySelectorAll('button')];
const named = (name: string | RegExp, within?: ParentNode) =>
  buttons(within).filter((button) => {
    const text = button.textContent!.trim();
    return typeof name === 'string' ? text === name : name.test(text);
  });
const click = async (button: HTMLElement) => {
  await act(async () => button.click());
};
const text = () => document.body.textContent!;
const status = () => document.querySelector('[role="status"]')!.textContent;
const card = (english: string) =>
  [...document.querySelectorAll('article')].find((node) =>
    node.textContent!.toLowerCase().includes(english.toLowerCase()),
  )!;

describe('before a lesson', () => {
  it('offers to make one and says what goes where', async () => {
    const t = await show();

    expect(text()).toContain('Google Gemini');
    expect(text()).toContain('tiêu đề, kênh và một phần phụ đề');
    await click(named('Tạo bài học')[0]!);
    expect(t.create).toHaveBeenCalledTimes(1);
  });

  it('copies the prompt without asking anything of the AI', async () => {
    const t = await show();

    await click(named('Chép prompt cho AI khác')[0]!);

    expect(t.write).toHaveBeenCalledWith('THE PROMPT');
    expect(t.create).not.toHaveBeenCalled();
    expect(status()).toContain('Đã chép');
  });

  it('leads to the settings while no AI is set up', async () => {
    const t = await show({
      setup: { configured: false, providerLabel: 'OpenCode Go' },
    });

    expect(named('Tạo bài học')).toHaveLength(0);
    await click(named('Cài AI cho Mẫu câu')[0]!);
    expect(t.onOpenSettings).toHaveBeenCalledTimes(1);
    expect(named('Chép prompt cho AI khác')).toHaveLength(1);
  });

  it('offers only the copy without captions', async () => {
    await show({ captions: false });

    expect(buttons().map((button) => button.textContent)).toEqual([
      'Chép prompt cho AI khác',
    ]);
    expect(text()).toContain('không có phụ đề');
  });

  it('does not call a video captionless when its captions failed to load', async () => {
    await show({ captions: false, captionsFailed: true });

    expect(buttons().map((button) => button.textContent)).toEqual([
      'Chép prompt cho AI khác',
    ]);
    expect(text()).toContain(
      'Chưa tải được phụ đề nên chưa tạo được bài. Bạn vẫn chép được prompt để hỏi AI khác.',
    );
    expect(text()).not.toContain('không có phụ đề');
  });

  it('asks for nothing while the stored lesson is being read', async () => {
    await show({ state: state({ restoring: true }) });

    expect(named('Tạo bài học')).toHaveLength(0);
  });
});

describe('while the lesson is written', () => {
  it('says it may take a minute and can be stopped', async () => {
    const t = await show({ state: state({ status: 'loading' }) });

    expect(text()).toContain('Đang soạn bài');
    expect(text()).toContain('Có thể mất tới một phút');
    expect(status()).toContain('Đang soạn bài');
    await click(named('Dừng')[0]!);
    expect(t.stop).toHaveBeenCalledTimes(1);
  });

  it('keeps the held lesson readable', async () => {
    await show({ state: ready({ status: 'loading' }) });

    expect(card('worth it')).toBeDefined();
    expect(text()).toContain('Đang soạn bài');
    expect(named('Thêm câu')).toHaveLength(0);
  });
});

describe('a lesson', () => {
  it('counts both lists and labels the sentence the AI made up', async () => {
    await show({ state: ready() });

    expect(text()).toContain('Câu giao tiếp · 2');
    expect(text()).toContain('Ngữ pháp · 1');
    expect(card('end up + V-ing').textContent).toContain('Ví dụ khác');
    expect(named(/Luyện nói/, card('end up + V-ing'))).toHaveLength(0);
  });

  it('plays, practises and copies the sentence of its card', async () => {
    const t = await show({ state: ready() });
    const phrase = card('get back to you');

    await click(named('Nghe 1:05', phrase)[0]!);
    expect(t.onPlay).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ startMs: 65_000, endMs: 66_000 }),
    );
    await click(named('Luyện nói', phrase)[0]!);
    expect(t.onPractise).toHaveBeenCalledWith(
      expect.objectContaining({ segmentId: 'seg_65000' }),
    );
    await click(named('Chép', phrase)[0]!);
    expect(t.write).toHaveBeenCalledWith('Get back to you');
    expect(named('Đã chép', phrase)).toHaveLength(1);
  });

  it('starts an English line with a capital, past its quote mark', async () => {
    await show({
      state: ready({
        lesson: {
          ...LESSON,
          phrases: [
            { ...LESSON.phrases[0]!, en: '“no way, not now”' },
            { ...LESSON.phrases[1]!, en: 'iPhone or nothing' },
          ],
        },
      }),
    });

    expect(text()).toContain('“No way, not now”');
    expect(text()).toContain('iPhone or nothing');
  });

  it('turns only the playing card into Dừng', async () => {
    const t = await show({ state: ready() });
    await click(named('Nghe 0:01', card('worth it'))[0]!);
    const [key] = t.onPlay.mock.calls[0]!;

    await show({ state: ready(), playingKey: key });

    expect(named('Dừng 0:01', card('worth it'))).toHaveLength(1);
    expect(named(/^Dừng/)).toHaveLength(1);
  });

  it('cannot play or practise what has no video or captions', async () => {
    await show({ state: ready(), playDisabled: true });
    expect(named('Nghe 0:01')[0]!.disabled).toBe(true);

    await show({ state: ready(), captions: false });
    expect(named('Luyện nói')).toHaveLength(0);
    expect(named('Thêm câu')).toHaveLength(0);
    expect(named('Tạo lại')).toHaveLength(0);
  });

  it('puts the English lines where selection lookup reads them', async () => {
    await show({ state: ready() });

    const lookup = [
      ...document.querySelectorAll('[data-lookup-scope] [data-lookup-text]'),
    ].map((node) => node.textContent);
    expect(lookup).toEqual([
      'Worth it',
      'Get back to you',
      'We ended up staying home',
      'I ended up walking.',
    ]);
  });

  it('adds more on Thêm câu and says what is sent', async () => {
    const t = await show({ state: ready() });

    await click(named('Thêm câu')[0]!);

    expect(t.more).toHaveBeenCalledTimes(1);
    expect(text()).toContain('tới Google Gemini');
  });

  it('marks the new items and scrolls to the first', async () => {
    const scrolled: string[] = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (
      this: Element,
    ) {
      scrolled.push(this.textContent!);
    });

    await show({ state: ready({ added: { phrases: 1, grammar: 1 } }) });

    expect(card('get back to you').textContent).toContain('mới');
    expect(card('end up + V-ing').textContent).toContain('mới');
    expect(card('worth it').textContent).not.toContain('mới');
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0]).toContain('Get back to you');
    expect(status()).toContain('Đã thêm 1 câu, 1 mẫu ngữ pháp');
  });

  it('says a part had nothing new, or that the video has none left', async () => {
    await show({ state: ready({ added: { phrases: 0, grammar: 0 } }) });
    expect(status()).toContain('Phần này hết câu mới');
    expect(named('Thêm câu')).toHaveLength(1);

    await show({
      state: ready({ added: { phrases: 0, grammar: 0 }, canAddMore: false }),
    });
    expect(status()).toContain('Đã lấy hết câu hay trong video này');
    expect(named('Thêm câu')).toHaveLength(0);
  });

  it('says when it could not be saved, in one status region', async () => {
    await show({ state: ready({ unsaved: true }) });

    expect(status()).toContain('Chưa lưu được');
    expect(document.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it('asks once before removing', async () => {
    const t = await show({ state: ready() });

    await click(named('Xoá bài học')[0]!);
    expect(t.remove).not.toHaveBeenCalled();
    const dialog = document.querySelector('[role="alertdialog"]')!;
    await click(named('Xoá', dialog)[0]!);
    expect(t.remove).toHaveBeenCalledTimes(1);
  });

  it('asks for a new lesson on Tạo lại', async () => {
    const t = await show({ state: ready() });

    await click(named('Tạo lại')[0]!);

    expect(t.create).toHaveBeenCalledTimes(1);
  });

  it('keeps the settings as the way on while no AI is set up', async () => {
    await show({
      state: ready(),
      setup: { configured: false, providerLabel: 'OpenCode Go' },
    });

    expect(named('Thêm câu')).toHaveLength(0);
    expect(named('Tạo lại')).toHaveLength(0);
    expect(named('Cài AI cho Mẫu câu')).toHaveLength(1);
  });
});

describe('a failed request', () => {
  it.each([
    ['unreadable', /sai định dạng/, true],
    ['truncated', /bị cắt/, true],
    ['no-phrases', /có thật trong phần phụ đề đã gửi/, true],
    ['unauthorized', /API key không hợp lệ/, true],
    ['rate-limited', /giới hạn tạm thời của Google Gemini/, false],
    ['network', /Không kết nối được tới Google Gemini/, false],
  ] as const)('%s says why and what to do next', async (error, why, settings) => {
    const t = await show({ state: state({ status: 'error', error }) });

    expect(text()).toMatch(why);
    expect(status()).toMatch(why);
    await click(named('Thử lại')[0]!);
    expect(t.retry).toHaveBeenCalledTimes(1);
    expect(named('Cài đặt Mẫu câu')).toHaveLength(settings ? 1 : 0);
    expect(named('Chép prompt cho AI khác')).toHaveLength(1);
  });

  it('keeps the lesson under a failed removal', async () => {
    const t = await show({
      state: ready({ status: 'error', error: 'remove-failed' }),
    });

    expect(text()).toContain('Không xoá được bài học');
    expect(card('worth it')).toBeDefined();
    await click(named('Thử lại')[0]!);
    expect(t.retry).toHaveBeenCalledTimes(1);
  });

  it('does not offer a new lesson over one it could not read', async () => {
    const t = await show({
      state: state({ status: 'error', error: 'read-failed' }),
    });

    expect(text()).toContain('Không đọc được bài đã lưu');
    expect(named('Tạo bài học')).toHaveLength(0);
    await click(named('Thử lại')[0]!);
    expect(t.retry).toHaveBeenCalledTimes(1);
  });
});

describe('where the focus goes', () => {
  const MORE: Lesson = {
    ...LESSON,
    phrases: [...LESSON.phrases, { ...LESSON.phrases[0]!, en: 'no big deal' }],
  };
  const active = () => document.activeElement!.textContent!.trim();
  const loading = () => state({ status: 'loading' });

  it('is Dừng once a request starts, then the heading of the new lesson', async () => {
    await show();
    await click(named('Tạo bài học')[0]!);

    await show({ state: loading() });
    expect(active()).toBe('Dừng');

    await show({ state: ready() });
    expect(active()).toBe('Câu giao tiếp · 2');
  });

  it('is the first new card after Thêm câu', async () => {
    await show({ state: ready() });
    await click(named('Thêm câu')[0]!);
    await show({ state: ready({ status: 'loading' }) });

    await show({
      state: ready({ lesson: MORE, added: { phrases: 1, grammar: 0 } }),
    });

    expect(active()).toContain('No big deal');
    expect(document.activeElement).toBe(card('no big deal'));
  });

  it.each([
    ['stopping', ready(), 'Thêm câu'],
    ['a failure', ready({ status: 'error', error: 'network' }), 'Thêm câu'],
  ])('goes back to the pressed action after %s', async (_why, after, name) => {
    await show({ state: ready() });
    await click(named('Thêm câu')[0]!);
    await show({ state: ready({ status: 'loading' }) });

    await show({ state: after });

    expect(active()).toBe(name);
  });

  it('is Thử lại when the pressed action is gone', async () => {
    await show();
    await click(named('Tạo bài học')[0]!);
    await show({ state: loading() });

    await show({ state: state({ status: 'error', error: 'network' }) });

    expect(active()).toBe('Thử lại');
  });

  it('is Tạo bài học after a removal, which is announced', async () => {
    await show({ state: ready() });
    await click(named('Xoá bài học')[0]!);
    const dialog = document.querySelector('[role="alertdialog"]')!;
    await click(named('Xoá', dialog)[0]!);
    await show({ state: ready({ restoring: true }) });

    await show();

    expect(active()).toBe('Tạo bài học');
    expect(status()).toContain('Đã xoá bài học');
  });

  it('stays where the learner moved it', async () => {
    const field = document.body.appendChild(document.createElement('input'));
    await show();
    await click(named('Tạo bài học')[0]!);
    await show({ state: loading() });

    await act(async () => field.focus());
    await show({ state: ready() });

    expect(document.activeElement).toBe(field);
  });

  it('is left alone when nothing was pressed here', async () => {
    await show({ state: state({ restoring: true }) });

    await show({ state: ready() });

    expect(document.activeElement).toBe(document.body);
  });
});
