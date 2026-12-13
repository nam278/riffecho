import { beforeEach, describe, expect, it, vi } from 'vitest';

const writeFile = vi.fn(
  (_options: unknown) => Promise.resolve({ uri: 'file:///cache/x.png' }),
);
const sharePlugin = vi.fn((_options: unknown) => Promise.resolve(undefined));
const renderPng = vi.fn(() =>
  Promise.resolve(new Blob(['png-bytes'], { type: 'image/png' })),
);

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE' },
  Filesystem: {
    writeFile: (options: unknown) => writeFile(options),
  },
}));

vi.mock('@capacitor/share', () => ({
  Share: {
    share: (options: unknown) => sharePlugin(options),
  },
}));

vi.mock('@/game/share-canvas', () => ({
  renderDictationGameSharePng: () => renderPng(),
}));

import type { DictationGameShareCardModel } from '@/game/share-model';
import { shareDictationGameCard } from '@/platform/share';

const MODEL: DictationGameShareCardModel = {
  kind: 'chapter',
  filename: 'riffecho-chang-1.png',
  stamp: 'Chặng 1 · Thạch Hầu',
  title: 'Kinh Bắt Đầu',
  body: 'Tâm pháp mẫu.',
  note: null,
};

const webShare = vi.fn((_options: unknown) => Promise.resolve(undefined));
const canShare = vi.fn((_options: unknown) => false);

function stubNavigator() {
  vi.stubGlobal('navigator', {
    share: (options: unknown) => webShare(options),
    canShare: (options: unknown) => canShare(options),
  });
}

beforeEach(() => {
  writeFile.mockReset();
  writeFile.mockResolvedValue({ uri: 'file:///cache/x.png' });
  sharePlugin.mockReset();
  sharePlugin.mockResolvedValue(undefined);
  renderPng.mockReset();
  renderPng.mockResolvedValue(
    new Blob(['png-bytes'], { type: 'image/png' }),
  );
  webShare.mockReset();
  webShare.mockResolvedValue(undefined);
  canShare.mockReset();
  canShare.mockReturnValue(false);
  stubNavigator();
});

describe('shareDictationGameCard', () => {
  it('writes the PNG to Cache and shares it with the native sheet', async () => {
    await expect(shareDictationGameCard(MODEL)).resolves.toBe('shared');
    expect(writeFile).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'riffecho-chang-1.png',
        directory: 'CACHE',
        data: expect.any(String),
      }),
    );
    expect(sharePlugin).toHaveBeenCalledWith(
      expect.objectContaining({ files: ['file:///cache/x.png'] }),
    );
    expect(webShare).not.toHaveBeenCalled();
  });

  it('plugin cancel is cancelled and never falls back to a second sheet', async () => {
    sharePlugin.mockRejectedValue(new Error('Share canceled'));
    await expect(shareDictationGameCard(MODEL)).resolves.toBe('cancelled');
    expect(webShare).not.toHaveBeenCalled();
  });

  it('a failure after the sheet was requested does not fall back', async () => {
    sharePlugin.mockRejectedValue(new Error('Error sharing item'));
    canShare.mockReturnValue(true);
    await expect(shareDictationGameCard(MODEL)).resolves.toBe('failed');
    expect(webShare).not.toHaveBeenCalled();
  });

  it('pre-sheet failure falls back to navigator.share with the file', async () => {
    writeFile.mockRejectedValue(new Error('disk full'));
    canShare.mockReturnValue(true);
    await expect(shareDictationGameCard(MODEL)).resolves.toBe('shared');
    expect(webShare).toHaveBeenCalledWith(
      expect.objectContaining({
        files: [expect.any(File)],
      }),
    );
  });

  it('fallback AbortError maps to cancelled', async () => {
    writeFile.mockRejectedValue(new Error('disk full'));
    canShare.mockReturnValue(true);
    webShare.mockRejectedValue(
      new DOMException('Aborted', 'AbortError'),
    );
    await expect(shareDictationGameCard(MODEL)).resolves.toBe('cancelled');
  });

  it('no fallback available is a plain failure', async () => {
    writeFile.mockRejectedValue(new Error('disk full'));
    await expect(shareDictationGameCard(MODEL)).resolves.toBe('failed');
    expect(webShare).not.toHaveBeenCalled();
  });

  it('render failure is failed without touching the sheet', async () => {
    renderPng.mockRejectedValue(new Error('png-encode-failed'));
    await expect(shareDictationGameCard(MODEL)).resolves.toBe('failed');
    expect(writeFile).not.toHaveBeenCalled();
    expect(sharePlugin).not.toHaveBeenCalled();
  });

  it('a second call while one is in flight returns busy', async () => {
    let release: (blob: Blob) => void = () => undefined;
    renderPng.mockImplementation(
      () =>
        new Promise<Blob>((resolve) => {
          release = resolve;
        }),
    );
    const first = shareDictationGameCard(MODEL);
    await expect(shareDictationGameCard(MODEL)).resolves.toBe('busy');
    release(new Blob(['png-bytes'], { type: 'image/png' }));
    await expect(first).resolves.toBe('shared');
  });
});
