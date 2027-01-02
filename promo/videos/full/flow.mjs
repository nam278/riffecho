// Extension capture flow for the full tour (Playwright + saved Chrome profile).
// The profile lives in promo/.profile/extension and keeps the real Gemini key
// entered by hand with `node scripts/capture.mjs --login`; this flow never
// reads, prints or replaces that key. Captions come from the saved copy in
// videos/full/captions because YouTube returns empty timedtext to automation.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const VIDEO_ID = 'pPt-u983hPU';
const EXTENSION_ID = 'eaainmadbcbekghammipadogoccofgeb';
const ANCHOR_SECONDS = 29.5;
const ANCHOR_ROW = 'Oh my god, it\'s so good to see you. Give me a cuddle, you little rascal.';
const ANCHOR_VI = 'Ôm tôi nào';
const DICTATION = ANCHOR_ROW;
const DICTATION_TYPED = 'Oh my god, it\'s so good to see you. Give me a cuddle, little rascal.';

export default {
  kind: 'extension',
  extensionId: EXTENSION_ID,
  videoId: VIDEO_ID,
  viewport: [1920, 1080],
  scale: 2,
  profile: 'extension',
  // Synthetic macOS voice of the anchor sentence, fed to the fake microphone
  // for the Luyện take (documented staging, like the old promo voice).
  fakeAudio: 'work/full/anchor-say.wav',
  captions: {
    en: readFileSync(join(import.meta.dirname, 'captions/avengers-en.srv3'), 'utf8'),
    vi: readFileSync(join(import.meta.dirname, 'captions/avengers-vi.srv3'), 'utf8'),
  },
  // Base settings every clip starts from. The API key is never touched.
  settings: {
    panelSurface: 'in-page',
    inPagePanelWidth: 540,
    theme: 'light',
    themeStyle: 'notebook',
    aiProvider: 'gemini',
    aiModel: '',
    aiEffort: '',
    aiBtwEnabled: true,
    dictationGame: true,
    lookupEnabled: true,
    lookupSelection: true,
    lookupDoubleClick: true,
    lookupAutoOpen: true,
    autoScroll: true,
    translationSource: 'auto',
    preferVietnameseCaptions: true,
    preferAiOverOnDevice: false,
  },
  async setup(h) {
    await h.ready();
  },
  steps: {
    async open(h) {
      await h.settings({ practiceMode: 'watch', translationEnabled: true, pageSubtitle: true });
      await h.openVideo(ANCHOR_SECONDS);
      await h.openPanel();
      await h.transcript(/Give me a cuddle/);
      await h.transcript(new RegExp(ANCHOR_VI));
      await h.subtitle(/Give me a cuddle/);
      await h.record();
      await h.wait(1.2);
      // Play the anchor sentence once from its row so the row highlights.
      const row = h.frame().locator('li', { hasText: 'Give me a cuddle' });
      const play = row.locator('button[aria-label^="Phát câu"]').first();
      if ((await play.count()) > 0) {
        await play.click();
        await h.wait(7.2);
      }
    },

    async luyen(h) {
      await h.settings({
        practiceMode: 'practice',
        translationEnabled: false,
        pageSubtitle: false,
        preferAiOverOnDevice: true,
      });
      await h.openVideo(ANCHOR_SECONDS);
      await h.openPanel();
      await h.transcript(/Give me a cuddle/);
      // The per-row Phát button is what selects the sentence for the card.
      const row = h.frame().locator('li', { hasText: 'Give me a cuddle' });
      await row.locator('button[aria-label^="Phát câu"]').first().click();
      await h.wait(5.7);
      const rec = h.frame().getByRole('button', { name: 'Ghi âm bản của bạn' });
      await rec.waitFor({ timeout: 15000 });
      await h.record();
      await h.wait(0.4);
      await rec.click();
      await h.wait(4.9);
      await h.frame().getByLabel('Dừng ghi âm bản nói').click();
      await h.wait(1.8);
      const check = h.frame().getByRole('button', { name: /^Kiểm tra/ });
      await check.waitFor({ timeout: 10000 });
      await check.click();
      await h.wait(3.0);
    },

    async chep(h) {
      await h.settings({ practiceMode: 'dictation', translationEnabled: false, pageSubtitle: false });
      await h.openVideo(ANCHOR_SECONDS);
      await h.openPanel();
      await h.frame().getByLabel(/^Chép câu/).waitFor({ timeout: 30000 });
      // Nghe chép opens on the sentence at the paused video time (the anchor).
      await h.wait(0.8);
      await h.record();
      const input = h.frame().getByLabel(/^Chép câu/);
      await input.click();
      await h.page().keyboard.type(DICTATION_TYPED, { delay: 55 });
      await h.wait(0.4);
      await input.press('Enter');
      await h.wait(0.6);
      const check = h.frame().getByRole('button', { name: /^Kiểm tra$/ });
      if ((await check.count()) > 0) await check.click();
      await h.wait(3.2);
    },

    async game(h) {
      await h.settings({ practiceMode: 'dictation', translationEnabled: false, pageSubtitle: false });
      await h.openVideo(2);
      await h.openPanel();
      await h.frame().getByLabel(/^Chép câu/).waitFor({ timeout: 30000 });
      // Hidden test phrase: stand before the next boss of the quyển in play.
      // Row 1 is the current sentence; the command checks it without counting
      // it, then Câu sau lands on row 2 for the boss fight.
      const input = h.frame().getByLabel(/^Chép câu/);
      await input.fill('RIFFECHO_BOSS');
      await input.press('Enter');
      await h.wait(1.4);
      await h.frame().getByRole('button', { name: 'Câu sau' }).click();
      await h.wait(0.5);
      await h.record();
      // Four perfect sentences take down the 400 HP boss.
      const sentences = [
        'Thor? Oh, you hear about the cable?',
        'The studio execs sent out two weeks ago that Sports Roll got a fuzzy in it.',
        'STILL ON? OH! OH MY GOD!',
        'Oh my god, it\'s so good to see you. Give me a cuddle, you little rascal.',
      ];
      for (let i = 0; i < sentences.length; i += 1) {
        const answer = h.frame().getByLabel(/^Chép câu/);
        await answer.fill(sentences[i]);
        await answer.press('Enter');
        await h.wait(0.4);
        const check = h.frame().getByRole('button', { name: /^Kiểm tra$/ });
        if ((await check.count()) > 0) await check.click();
        await h.wait(1.8);
        const next = h.frame().getByRole('button', { name: 'Câu sau' });
        if (i < sentences.length - 1 && (await next.count()) > 0) {
          await next.click();
          await h.wait(0.4);
        }
      }
      // Let the final strike land and the chapter page open.
      await h.wait(2.6);
    },

    async tra(h) {
      // Explicit AI translation makes the lookup card's Vietnamese gloss call
      // the real Gemini key saved in the profile (rule 13: never silent).
      await h.settings({
        practiceMode: 'watch',
        translationEnabled: true,
        pageSubtitle: true,
        translationSource: 'ai',
      });
      await h.openVideo(ANCHOR_SECONDS);
      await h.subtitle(/Give me a cuddle/);
      await h.wait(2.0);
      await h.wait(1.0);
      // Scroll the page down so the lookup card anchored to the subtitle row
      // fits inside the 1920×1080 frame (the card opens below the selection).
      await h.page().evaluate(() => window.scrollBy(0, 220));
      await h.wait(0.8);
      await h.record();
      // Hold on the clean subtitle row before the double-click so the line
      // strip has no lookup card growing inside it.
      await h.wait(1.6);
      const point = await h.page().evaluate(() => {
        const host = document.querySelector('[data-riff-page-subtitle]');
        const root = host?.shadowRoot;
        if (!root) return null;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          const text = node.textContent ?? '';
          const index = text.indexOf('cuddle');
          if (index >= 0) {
            const range = document.createRange();
            range.setStart(node, index);
            range.setEnd(node, index + 'cuddle'.length);
            const rect = range.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          }
          node = walker.nextNode();
        }
        return null;
      });
      if (!point) throw new Error('subtitle word "cuddle" not found');
      await h.page().mouse.dblclick(point.x, point.y);
      await h.wait(7.0);
    },

    async hoi(h) {
      await h.settings({ practiceMode: 'watch', translationEnabled: true, pageSubtitle: true });
      await h.openVideo(ANCHOR_SECONDS);
      await h.openPanel();
      await h.transcript(/Give me a cuddle/);
      await h.record();
      const input = h.frame().getByRole('textbox', { name: /^Tra từ/ });
      await input.click();
      await input.fill('/btw Giải thích "Give me a cuddle" trong câu này');
      await input.press('Enter');
      await h.frame().getByRole('dialog').waitFor({ timeout: 15000 });
      await h.wait(1.0);
      const send = h.frame().getByRole('button', { name: 'Gửi câu hỏi' });
      if ((await send.count()) > 0) await send.click();
      // Wait for the real Gemini answer to settle in the conversation.
      await h.frame()
        .getByRole('region', { name: 'Cuộc trò chuyện' })
        .waitFor({ timeout: 60000 });
      await h.answerSettled(h.frame());
      await h.wait(2.5);
    },
  },
  // Steps that only exist as graphics in Rust (Mẫu câu, hẹn giờ, skin).
  graphics: ['mau', 'dem', 'skins', 'end'],
};
