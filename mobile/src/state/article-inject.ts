/**
 * Injected scripts for the original-page article surface (#218,
 * mobile spec §6.10) — pure TS string builders so the exact payload
 * the native plugin evaluates in the article WebView is testable in
 * happy-dom against a fixture article DOM.
 *
 * Tap-word ports the Player's resolution (`wordFromCaret` +
 * `wordByGeometry` TreeWalker fallback, Player.tsx) because
 * WKWebView caret APIs often return null for a real finger tap; the
 * word expansion itself mirrors `expandWordAt`/`wordAtPointInText`
 * from `@riff/lib/lookup`. Tap-vs-scroll classification reuses the
 * `tap-gesture` constants (move/time/scroll gates), including the
 * browser-cancelled drifted tap. A settled text selection (#220)
 * posts the selected phrase through the same `wordTap` message.
 * Results post to the plugin bridge
 * (`window.riffechoArticle` on Android, the `riffechoArticle`
 * WKScriptMessageHandler on iOS) as JSON `{type, …}` messages.
 *
 * The paragraph probe posts `[{index, text}]` for the page's `<p>`
 * elements. The Dịch actions script (#221) walks the same `<p>` list
 * in the same order — tagging each paragraph with its probe index —
 * and inserts a **Dịch** button row right after it; a tap posts
 * `{type:'paragraphAction', action:'translate', index, text}` through
 * the bridge, and the host renders the result under the paragraph
 * via `buildParagraphTranslationResultScript`. The same row also
 * carries the per-paragraph **loa** chip (#223): a tap posts
 * `{type:'paragraphAction', action:'speak', index, text}` with the
 * exact text captured at install, and the host drives the chip's
 * idle/loading/playing state back through
 * `buildParagraphSpeakStateScript`. The probe/actions
 * never switch surfaces (#220: the original page is the only
 * reading surface). Since #227 the same layer also injects a
 * cosmetic-only stylesheet hiding common ad containers on the
 * publisher page (`display:none` only — no request blocking).
 */
import { MAX_LOOKUP_LENGTH } from '@riff/lib/lookup';
import {
  CANCEL_SCROLL_MAX_PX,
  CANCEL_SETTLE_MS,
  CANCEL_TAP_MAX_MOVE_PX,
  CANCEL_TAP_MAX_MS,
  TAP_MAX_MOVE_PX,
} from './tap-gesture';

export const ARTICLE_BRIDGE_NAME = 'riffechoArticle';

/**
 * Paragraph capture cap (#223): the probe and the Dịch/loa actions
 * scripts both truncate captured paragraph text at this length
 * (their inner `MAX_CHARS`), and the host paragraph speaker passes
 * the same value as its TTS cap — one source so the injected cap
 * and the host cap can never drift apart.
 */
export const ARTICLE_PARAGRAPH_CAPTURE_MAX_CHARS = 1000;

export type ArticleParagraph = { index: number; text: string };

const MAX_PARAGRAPHS = 500;
const MAX_PARAGRAPH_CHARS = 2000;

/**
 * Sanitize a native `paragraphs` payload (`{paragraphs: unknown}` or a
 * bare array) into ordered `{index, text}` pairs with sequential
 * indexes; junk entries drop out instead of poisoning later hooks.
 */
export function parseArticleParagraphs(value: unknown): ArticleParagraph[] {
  const list = Array.isArray(value)
    ? value
    : value !== null &&
        typeof value === 'object' &&
        Array.isArray((value as { paragraphs?: unknown }).paragraphs)
      ? ((value as { paragraphs: unknown[] }).paragraphs)
      : [];
  const paragraphs: ArticleParagraph[] = [];
  for (const entry of list) {
    if (paragraphs.length >= MAX_PARAGRAPHS) break;
    if (entry === null || typeof entry !== 'object') continue;
    const text = (entry as { text?: unknown }).text;
    if (typeof text !== 'string') continue;
    const trimmed = text.trim().slice(0, MAX_PARAGRAPH_CHARS);
    if (trimmed.length === 0) continue;
    paragraphs.push({ index: paragraphs.length, text: trimmed });
  }
  return paragraphs;
}

const POST_HELPER = `
  function postMessage(msg) {
    try {
      if (window.riffechoArticle && typeof window.riffechoArticle.postMessage === 'function') {
        window.riffechoArticle.postMessage(JSON.stringify(msg));
        return;
      }
      var h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.riffechoArticle;
      if (h && typeof h.postMessage === 'function') h.postMessage(msg);
    } catch (e) {}
  }
`;

/**
 * Tap-a-word + selection script: a short tap (or a browser-cancelled
 * drifted tap that did not scroll) on article text posts
 * `{type:'wordTap', word}`; a text selection that settles (no
 * `selectionchange` for SELECTION_SETTLE_MS, e.g. after the
 * magnifier handles stop moving) posts the selected phrase through
 * the same message (#220), whitespace-collapsed and capped at the
 * shared lookup length. Link/interactive taps and selections inside
 * links/controls post nothing so in-page navigation keeps working.
 * Installed once per page load.
 */
export function buildTapWordScript(): string {
  return `
(function () {
  if (window.__riffechoTapInstalled) return;
  window.__riffechoTapInstalled = true;
  var TAP_MAX_MOVE_PX = ${TAP_MAX_MOVE_PX};
  var CANCEL_TAP_MAX_MOVE_PX = ${CANCEL_TAP_MAX_MOVE_PX};
  var CANCEL_TAP_MAX_MS = ${CANCEL_TAP_MAX_MS};
  var CANCEL_SETTLE_MS = ${CANCEL_SETTLE_MS};
  var CANCEL_SCROLL_MAX_PX = ${CANCEL_SCROLL_MAX_PX};
  var WORD_AT_POINT_TOLERANCE_PX = 48;
${POST_HELPER}
  function isWordChar(ch) { return /[\\p{L}\\p{N}]/u.test(ch); }
  function expandWordAt(text, offset) {
    var at = Math.max(0, Math.min(offset, text.length));
    function isWordAt(i) { return i >= 0 && i < text.length && isWordChar(text[i]); }
    var i;
    if (isWordAt(at)) i = at;
    else if (isWordAt(at - 1)) i = at - 1;
    else return '';
    function isWordishAt(j) {
      if (j < 0 || j >= text.length) return false;
      var ch = text[j];
      if (isWordChar(ch)) return true;
      return (ch === "'" || ch === '\\u2019' || ch === '-') && isWordAt(j - 1) && j + 1 < text.length && isWordChar(text[j + 1]);
    }
    var start = i;
    while (start > 0 && isWordishAt(start - 1)) start -= 1;
    var end = i + 1;
    while (end < text.length && isWordishAt(end)) end += 1;
    return text.slice(start, end);
  }
  function wordAtPointInText(text, rects, x, y) {
    if (text.length === 0 || rects.length === 0) return '';
    var best = -1;
    var bestDistSq = Infinity;
    var count = Math.min(text.length, rects.length);
    for (var k = 0; k < count; k += 1) {
      var rect = rects[k];
      if (!rect) continue;
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) { best = k; break; }
      var dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
      var dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
      var d = dx * dx + dy * dy;
      if (d < bestDistSq) { bestDistSq = d; best = k; }
    }
    if (best < 0 || bestDistSq > WORD_AT_POINT_TOLERANCE_PX * WORD_AT_POINT_TOLERANCE_PX) return '';
    return expandWordAt(text, best);
  }
  function wordFromCaret(clientX, clientY) {
    var node = null;
    var offset = 0;
    try {
      if (typeof document.caretRangeFromPoint === 'function') {
        var range = document.caretRangeFromPoint(clientX, clientY);
        if (range) { node = range.startContainer; offset = range.startOffset; }
      } else if (typeof document.caretPositionFromPoint === 'function') {
        var pos = document.caretPositionFromPoint(clientX, clientY);
        if (pos) { node = pos.offsetNode; offset = pos.offset || 0; }
      }
    } catch (e) {}
    if (!node || node.nodeType !== 3) return '';
    return expandWordAt(node.textContent || '', offset);
  }
  function blockAncestor(el) {
    var n = el;
    for (var depth = 0; depth < 6 && n; depth += 1) {
      if (n.nodeType === 1) {
        var tag = n.tagName;
        if (tag === 'P' || tag === 'LI' || tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6' || tag === 'BLOCKQUOTE' || tag === 'TD') return n;
      }
      n = n.parentElement || n.parentNode;
    }
    return el;
  }
  function wordByGeometry(el, clientX, clientY) {
    var showText = window.NodeFilter ? window.NodeFilter.SHOW_TEXT : 4;
    var walker = document.createTreeWalker(el, showText);
    var text = '';
    var rects = [];
    var node;
    while ((node = walker.nextNode()) !== null) {
      var nodeText = node.textContent || '';
      var skip = !!(node.parentElement && node.parentElement.closest && node.parentElement.closest('script,style,noscript,textarea'));
      text += nodeText;
      for (var c = 0; c < nodeText.length; c += 1) {
        if (skip) { rects.push(null); continue; }
        var range = document.createRange();
        range.setStart(node, c);
        range.setEnd(node, c + 1);
        var rect = range.getBoundingClientRect();
        rects.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
      }
      if (text.length > 20000) return '';
    }
    return wordAtPointInText(text, rects, clientX, clientY);
  }
  function wordAtPoint(clientX, clientY, fallbackEl) {
    return wordFromCaret(clientX, clientY) || (fallbackEl ? wordByGeometry(fallbackEl, clientX, clientY) : '');
  }
  function hasTextSelection() {
    var selection = window.getSelection ? window.getSelection() : null;
    return !!(selection && !selection.isCollapsed && selection.toString().trim() !== '');
  }
  function isInteractive(el) {
    return !!(el && el.closest && el.closest('a,button,input,textarea,select,label,[role="button"],audio,video'));
  }
  var SELECTION_SETTLE_MS = 300;
  var MAX_SELECTION_CHARS = ${MAX_LOOKUP_LENGTH};
  var selectionTimer = null;
  var lastPostedSelection = '';
  function currentSelection() {
    return window.getSelection ? window.getSelection() : null;
  }
  function selectionInInteractive(sel) {
    var nodes = [sel.anchorNode, sel.focusNode];
    for (var i = 0; i < nodes.length; i += 1) {
      var node = nodes[i];
      var el = node && node.nodeType === 3 ? node.parentElement : node;
      if (el && el.closest && el.closest('a,button,input,textarea,select,label,[role="button"],audio,video,script,style,noscript')) return true;
    }
    return false;
  }
  function postSettledSelection() {
    selectionTimer = null;
    var sel = currentSelection();
    if (!sel || sel.isCollapsed) { lastPostedSelection = ''; return; }
    var text = (sel.toString() || '').replace(/\\s+/g, ' ').trim();
    if (text.length === 0) { lastPostedSelection = ''; return; }
    if (selectionInInteractive(sel)) return;
    if (text === lastPostedSelection) return;
    lastPostedSelection = text;
    postMessage({ type: 'wordTap', word: text.slice(0, MAX_SELECTION_CHARS) });
  }
  function scheduleSelectionPost() {
    if (selectionTimer !== null) clearTimeout(selectionTimer);
    var sel = currentSelection();
    if (!sel || sel.isCollapsed || (sel.toString() || '').trim() === '') lastPostedSelection = '';
    selectionTimer = setTimeout(postSettledSelection, SELECTION_SETTLE_MS);
  }
  function onSelectionChange() {
    scheduleSelectionPost();
  }
  function scrollTop() {
    var scroller = document.scrollingElement;
    if (scroller && scroller.scrollTop) return scroller.scrollTop;
    if (document.documentElement && document.documentElement.scrollTop) return document.documentElement.scrollTop;
    return window.scrollY || 0;
  }
  var gesture = null;
  function onPointerDown(event) {
    var target = event.target;
    if (!target || target.nodeType !== 1 || isInteractive(target)) { gesture = null; return; }
    if (target.closest && target.closest('script,style,noscript')) { gesture = null; return; }
    var el = blockAncestor(target);
    gesture = {
      x: event.clientX,
      y: event.clientY,
      t: Date.now(),
      el: el,
      word: wordAtPoint(event.clientX, event.clientY, el),
      scroll: scrollTop()
    };
  }
  function onPointerUp(event) {
    var start = gesture;
    gesture = null;
    if (!start) return;
    if (hasTextSelection()) { scheduleSelectionPost(); return; }
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= TAP_MAX_MOVE_PX) return;
    var word = start.word || wordAtPoint(event.clientX, event.clientY, start.el);
    if (word) postMessage({ type: 'wordTap', word: word });
  }
  function onPointerCancel(event) {
    var start = gesture;
    gesture = null;
    if (!start || !start.word) return;
    var movePx = typeof event.clientX === 'number' ? Math.hypot(event.clientX - start.x, event.clientY - start.y) : 0;
    var elapsedMs = Date.now() - start.t;
    var startScroll = start.scroll;
    setTimeout(function () {
      if (hasTextSelection()) return;
      var scrollDeltaPx = Math.abs(scrollTop() - startScroll);
      if (movePx <= CANCEL_TAP_MAX_MOVE_PX && elapsedMs <= CANCEL_TAP_MAX_MS && scrollDeltaPx <= CANCEL_SCROLL_MAX_PX) {
        postMessage({ type: 'wordTap', word: start.word });
      }
    }, CANCEL_SETTLE_MS);
  }
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('pointerup', onPointerUp, true);
  document.addEventListener('pointercancel', onPointerCancel, true);
  document.addEventListener('selectionchange', onSelectionChange);
})();
`;
}

/**
 * Paragraph probe: posts `{type:'pageBackground', color}` (the
 * page's own body/html background colour, so the host can paint the
 * bottom clearance strip in it) and `{type:'paragraphs',
 * paragraphs:[{index, text}]}` for every non-empty `<p>`
 * (whitespace-normalized, capped).
 * The matching index assignment is repeated by the Dịch actions
 * script below (same traversal, same caps), so index↔text stays the
 * source of truth across both scripts. A page with few/no paragraphs
 * simply has few/no paragraph actions; the probe result never
 * changes the surface (#220).
 */
export function buildParagraphProbeScript(): string {
  return `
(function () {
${POST_HELPER}
  var MAX_PARAGRAPHS = 200;
  var MAX_CHARS = ${ARTICLE_PARAGRAPH_CAPTURE_MAX_CHARS};
  function backgroundColorOf(el) {
    if (!el) return '';
    var value = window.getComputedStyle(el).backgroundColor || '';
    if (!value || value === 'transparent' || value === 'rgba(0, 0, 0, 0)') return '';
    return value;
  }
  var pageBackground = backgroundColorOf(document.body) || backgroundColorOf(document.documentElement) || 'rgb(255, 255, 255)';
  postMessage({ type: 'pageBackground', color: pageBackground });
  var nodes = document.querySelectorAll('p');
  var paragraphs = [];
  for (var i = 0; i < nodes.length && paragraphs.length < MAX_PARAGRAPHS; i += 1) {
    var text = (nodes[i].innerText || nodes[i].textContent || '').replace(/\\s+/g, ' ').trim();
    if (text.length === 0) continue;
    if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS);
    paragraphs.push({ index: paragraphs.length, text: text });
  }
  postMessage({ type: 'paragraphs', paragraphs: paragraphs });
})();
`;
}

export type ParagraphActionState =
  | 'loading'
  | 'done'
  | 'unavailable'
  | 'failed';

/** Host-driven loa chip state (#223): idle = ready to speak,
 * loading = AI voice request in flight (chip stays enabled with
 * `aria-busy` so a re-tap cancels instead of waiting out the TTS
 * timeout), playing = audio sounding (tap again stops). */
export type ParagraphSpeakState = 'idle' | 'loading' | 'playing';

export type ParagraphAction = {
  action: 'translate' | 'speak' | 'explain';
  index: number;
  text: string;
};

/**
 * Sanitize a native `paragraphAction` payload. The message carries
 * both the probe index and the exact paragraph text captured when
 * the button was installed: the index locates the button row/result
 * slot page-side, while the text lets the host detect a stale
 * mapping (DOM moved between probe and install) instead of
 * translating whatever paragraph now sits at that index. Only the
 * known actions (`translate` #221, `speak` #223, `explain` #236) and
 * non-empty text pass; anything else is dropped.
 */
export function parseParagraphAction(value: unknown): ParagraphAction | null {
  if (value === null || typeof value !== 'object') return null;
  const payload = value as {
    action?: unknown;
    index?: unknown;
    text?: unknown;
  };
  if (
    payload.action !== 'translate' &&
    payload.action !== 'speak' &&
    payload.action !== 'explain'
  ) {
    return null;
  }
  if (
    typeof payload.index !== 'number' ||
    !Number.isInteger(payload.index) ||
    payload.index < 0
  ) {
    return null;
  }
  if (typeof payload.text !== 'string') return null;
  const text = payload.text.trim().slice(0, MAX_PARAGRAPH_CHARS);
  if (text.length === 0) return null;
  return { action: payload.action, index: payload.index, text };
}

/**
 * Per-paragraph **Dịch** buttons (#221): walks the same `<p>` list as
 * the probe (same normalization/caps, so indexes line up), tags each
 * paragraph with `data-riffecho-index`, and inserts a button row
 * directly after it. Plain publisher-page CSS (no app tokens exist
 * there) with compact icon-only 34px chips (aria-label carries the
 * action; owner request 2026-12-14: icon buttons, tighter row) that
 * never cover text — they sit in normal flow after the paragraph. A
 * tap posts `{type:'paragraphAction', action:'translate', index,
 * text}`. Idempotent per paragraph (already-tagged nodes are
 * skipped), so a re-evaluation never duplicates rows; paragraphs
 * newly inserted before tagged ones continue after the highest
 * existing index instead of reusing a tagged index (#221). Buttons
 * are real `<button>`s, which the tap-word script already treats as
 * interactive (no word lookup fires from them).
 *
 * The same row carries the **loa** chip (#223, same compact metrics,
 * inline lucide `volume-2` SVG): every tap posts
 * `{type:'paragraphAction', action:'speak', index, text}` with the
 * text captured at install and lets the host arbitrate toggle/stop
 * (the page never re-reads a mutated DOM, and a tap never flips the
 * chip by itself — the host pushes the authoritative state). When
 * `options.explain` is true (host's no-network AI probe), the row
 * also carries the **Giải thích** chip (#236 reader surface) posting
 * `{action:'explain', index, text}`; the host re-checks config at tap
 * time and opens the shared explanation sheet.
 *
 * Also defines `window.__riffechoShowParagraphTranslation(index,
 * {state, text})`, the single render entry the host's result scripts
 * call; text is assigned via `textContent` only. Likewise
 * `window.__riffechoShowParagraphSpeaking(index, {state})` resets
 * every loa chip to idle and then applies the host-driven state to
 * the active paragraph's chip.
 */
export function buildParagraphActionsScript(options?: {
  /** Add the per-paragraph explain chip when AI is configured. */
  explain?: boolean;
}): string {
  return `
(function () {
${POST_HELPER}
  var MAX_PARAGRAPHS = 200;
  var MAX_CHARS = ${ARTICLE_PARAGRAPH_CAPTURE_MAX_CHARS};
  var EXPLAIN_ENABLED = ${options?.explain === true};
  if (!document.getElementById('riffecho-dich-style')) {
    var style = document.createElement('style');
    style.id = 'riffecho-dich-style';
    style.textContent = [
      '.riffecho-dich-row{margin:0 0 6px 0;padding-top:6px;}',
      '.riffecho-dich-btn{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;padding:0;border-radius:8px;border:1px solid #d4d4d8;background:#ffffff;color:#27272a;cursor:pointer;transition:background-color .15s ease,border-color .15s ease,color .15s ease;}',
      '.riffecho-dich-btn + .riffecho-dich-btn{margin-left:6px;}',
      '.riffecho-dich-btn:hover{background:#f4f4f5;border-color:#a1a1aa;}',
      '.riffecho-dich-btn:active{background:#e4e4e7;}',
      '.riffecho-dich-btn:focus-visible{outline:2px solid #2563eb;outline-offset:2px;}',
      '.riffecho-dich-btn:disabled{opacity:0.55;cursor:default;}',
      '.riffecho-dich-btn svg{flex-shrink:0;}',
      '.riffecho-dich-btn[data-translated="true"]{background:#eff6ff;border-color:#93c5fd;color:#1d4ed8;}',
      '.riffecho-loa-btn[data-speaking="true"]{background:#111827;color:#ffffff;border-color:#111827;}',
      '.riffecho-dich-btn[aria-busy="true"] svg{animation:riffecho-chip-pulse 1.1s ease-in-out infinite;}',
      '.riffecho-loa-btn .riffecho-loa-spinner{display:none;}',
      '.riffecho-loa-btn[aria-busy="true"] .riffecho-loa-icon{display:none;}',
      '.riffecho-loa-btn[aria-busy="true"] .riffecho-loa-spinner{display:inline;animation:riffecho-chip-spin .9s linear infinite;}',
      '.riffecho-loa-btn[data-speaking="true"] .riffecho-loa-icon{animation:riffecho-chip-pulse 1s ease-in-out infinite;}',
      '@keyframes riffecho-chip-pulse{0%,100%{opacity:1}50%{opacity:.45}}',
      '@keyframes riffecho-chip-spin{to{transform:rotate(360deg)}}',
      '@media (prefers-reduced-motion: reduce){.riffecho-dich-btn[aria-busy="true"] svg,.riffecho-loa-btn[aria-busy="true"] .riffecho-loa-spinner,.riffecho-loa-btn[data-speaking="true"] .riffecho-loa-icon{animation:none;}}',
      '.riffecho-dich-result{margin-top:2px;padding:10px 12px;border-radius:8px;border:1px solid #e4e4e7;border-left:3px solid #2563eb;background:#f8fafc;color:#1f2937;font:15px/1.6 system-ui,sans-serif;box-shadow:0 1px 2px rgba(15,23,42,.05);}',
      '.riffecho-dich-result[data-state="done"]{font-style:italic;}',
      '.riffecho-dich-result[data-state="done"]::before{content:"BẢN DỊCH";display:block;margin-bottom:4px;font:700 10px/1.2 system-ui,sans-serif;letter-spacing:.08em;color:#64748b;}',
      '.riffecho-dich-result[data-state="unavailable"],.riffecho-dich-result[data-state="failed"]{border-color:#fecaca;border-left-color:#dc2626;background:#fef2f2;color:#991b1b;}'
    ].join('\\n');
    (document.head || document.documentElement).appendChild(style);
  }
  window.__riffechoShowParagraphTranslation = function (index, payload) {
    var row = document.querySelector('[data-riffecho-dich-row="' + index + '"]');
    if (!row) return;
    var result = row.querySelector('.riffecho-dich-result');
    if (!result) {
      result = document.createElement('div');
      result.className = 'riffecho-dich-result';
      row.appendChild(result);
    }
    var state = (payload && payload.state) || 'done';
    result.setAttribute('data-state', state);
    result.textContent = (payload && payload.text) || '';
    result.style.display = result.textContent ? '' : 'none';
    var btn = row.querySelector('.riffecho-dich-btn');
    if (btn) {
      btn.disabled = state === 'loading';
      if (state === 'loading') btn.setAttribute('aria-busy', 'true');
      else btn.removeAttribute('aria-busy');
      if (state === 'done') {
        btn.setAttribute('data-translated', 'true');
        btn.setAttribute('aria-label', 'Đã dịch đoạn này');
      } else {
        btn.removeAttribute('data-translated');
        btn.setAttribute(
          'aria-label',
          state === 'loading' ? 'Đang dịch đoạn này' : 'Dịch đoạn này',
        );
      }
    }
  };
  function resetLoaChip(btn) {
    btn.disabled = false;
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-busy', 'false');
    btn.removeAttribute('data-speaking');
    btn.setAttribute('aria-label', 'Nghe đoạn này');
  }
  window.__riffechoShowParagraphSpeaking = function (index, payload) {
    var all = document.querySelectorAll('.riffecho-loa-btn');
    for (var j = 0; j < all.length; j += 1) resetLoaChip(all[j]);
    var state = (payload && payload.state) || 'idle';
    if (index === null || index === undefined || state === 'idle') return;
    var row = document.querySelector('[data-riffecho-dich-row="' + index + '"]');
    if (!row) return;
    var btn = row.querySelector('.riffecho-loa-btn');
    if (!btn) return;
    btn.setAttribute('aria-pressed', 'true');
    if (state === 'playing') {
      btn.setAttribute('data-speaking', 'true');
      btn.setAttribute('aria-busy', 'false');
      btn.setAttribute('aria-label', 'Dừng đọc đoạn này');
      btn.disabled = false;
    } else if (state === 'loading') {
      // AI voice request in flight: the chip stays enabled
      // (aria-busy) so a re-tap cancels the request host-side
      // (generation guard) instead of waiting out the TTS timeout;
      // navigation/unmount still stop it host-side too.
      btn.setAttribute('aria-busy', 'true');
      btn.setAttribute('aria-label', 'Đang tải giọng đọc');
      btn.disabled = false;
    }
  };
  var nodes = document.querySelectorAll('p');
  // Index counter (#221): already-tagged paragraphs keep their
  // existing data-riffecho-index; new paragraphs continue after
  // the highest index seen, so a paragraph inserted before tagged
  // ones on re-evaluation can never reuse their indexes. Every
  // non-empty <p> contributes to the counter — tagged ones via
  // their existing index (read back here), untagged ones as they
  // are assigned below in document order. First evaluation (nothing
  // tagged yet) starts at 0 and assigns in document order, exactly
  // as before.
  var index = 0;
  for (var s = 0; s < nodes.length; s += 1) {
    var sp = nodes[s];
    var existing = sp.getAttribute ? sp.getAttribute('data-riffecho-index') : null;
    if (existing === null) continue;
    var stext = (sp.innerText || sp.textContent || '').replace(/\\s+/g, ' ').trim();
    if (stext.length === 0) continue;
    var sval = parseInt(existing, 10);
    if (!isNaN(sval) && sval >= index) index = sval + 1;
  }
  for (var i = 0; i < nodes.length; i += 1) {
    var p = nodes[i];
    var text = (p.innerText || p.textContent || '').replace(/\\s+/g, ' ').trim();
    if (text.length === 0) continue;
    if (p.getAttribute && p.getAttribute('data-riffecho-index') !== null) continue;
    if (index >= MAX_PARAGRAPHS) continue;
    if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS);
    // Per-paragraph closure: the click handler must capture THIS
    // paragraph's index/text. Plain var bindings are function-
    // scoped, so every button would share the last paragraph's
    // values (the #221 dead-button bug: taps painted at the final
    // paragraph instead of the tapped one).
    (function (para, capturedIndex, capturedText) {
      para.setAttribute('data-riffecho-index', String(capturedIndex));
      var row = document.createElement('div');
      row.className = 'riffecho-dich-row';
      row.setAttribute('data-riffecho-dich-row', String(capturedIndex));
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'riffecho-dich-btn';
      // Compact icon-only chip: inline lucide languages SVG (16px,
      // currentColor), aria-label carries the action. Static markup
      // only — no external assets exist on a publisher page.
      btn.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>';
      btn.setAttribute('aria-label', 'Dịch đoạn này');
      btn.addEventListener('click', function (event) {
        if (event) { event.preventDefault(); event.stopPropagation(); }
        postMessage({ type: 'paragraphAction', action: 'translate', index: capturedIndex, text: capturedText });
      });
      row.appendChild(btn);
      // Explain chip (#236 reader surface): same compact icon-only
      // metrics, injected only while the host's no-network AI probe
      // says a provider is configured. One-word paragraphs (bylines,
      // labels) are not explainable, so they get no chip instead of a
      // button that silently no-ops. The host re-checks config at tap
      // time and owns the sheet/request.
      if (EXPLAIN_ENABLED && text.split(' ').length >= 2) {
        var explainBtn = document.createElement('button');
        explainBtn.type = 'button';
        explainBtn.className = 'riffecho-dich-btn riffecho-explain-btn';
        explainBtn.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/></svg>';
        explainBtn.setAttribute('aria-label', 'Giải thích đoạn này');
        explainBtn.addEventListener('click', function (event) {
          if (event) { event.preventDefault(); event.stopPropagation(); }
          postMessage({ type: 'paragraphAction', action: 'explain', index: capturedIndex, text: capturedText });
        });
        row.appendChild(explainBtn);
      }
      // Loa chip (#223): same compact icon-only metrics, inline
      // lucide volume-2 SVG. Every tap posts the captured text; the
      // host owns toggle/stop arbitration and pushes the chip state
      // back.
      var loaBtn = document.createElement('button');
      loaBtn.type = 'button';
      loaBtn.className = 'riffecho-dich-btn riffecho-loa-btn';
      // Two icons in the chip: the volume mark (playing pulses it) and a
      // spinner shown only while the host reports loading (CSS driven).
      loaBtn.innerHTML =
        '<svg class="riffecho-loa-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>' +
        '<svg class="riffecho-loa-spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';
      loaBtn.setAttribute('aria-label', 'Nghe đoạn này');
      loaBtn.setAttribute('aria-pressed', 'false');
      loaBtn.addEventListener('click', function (event) {
        if (event) { event.preventDefault(); event.stopPropagation(); }
        postMessage({ type: 'paragraphAction', action: 'speak', index: capturedIndex, text: capturedText });
      });
      row.appendChild(loaBtn);
      if (para.parentNode) para.parentNode.insertBefore(row, para.nextSibling);
    })(p, index, text);
    index += 1;
  }
})();
`;
}

/**
 * Render one paragraph translation outcome under its paragraph:
 * evaluates the show-helper the actions script installed. The
 * payload is JSON-encoded into the script string (never interpolated
 * raw), and the page helper assigns it via `textContent`.
 */
export function buildParagraphTranslationResultScript(input: {
  index: number;
  state: ParagraphActionState;
  text: string;
}): string {
  const payload = JSON.stringify({
    state: input.state,
    text: input.text.slice(0, MAX_PARAGRAPH_CHARS + 500),
  });
  return `
(function () {
  if (typeof window.__riffechoShowParagraphTranslation === 'function') {
    window.__riffechoShowParagraphTranslation(${input.index}, ${payload});
  }
})();
`;
}

/**
 * Push one loa chip state (#223) into the article page: evaluates
 * the show-helper the actions script installed, which resets every
 * loa chip to idle before applying `state` to `index` (so switching
 * paragraphs can never leave two chips pressed). `index: null` with
 * `state: 'idle'` is the stop-everything form. The payload is
 * JSON-encoded into the script string (never interpolated raw).
 */
export function buildParagraphSpeakStateScript(input: {
  index: number | null;
  state: ParagraphSpeakState;
}): string {
  const payload = JSON.stringify({ state: input.state });
  return `
(function () {
  if (typeof window.__riffechoShowParagraphSpeaking === 'function') {
    window.__riffechoShowParagraphSpeaking(${JSON.stringify(input.index)}, ${payload});
  }
})();
`;
}

/**
 * Cosmetic-only ad hiding (#227, spec #217 Further Notes): a plain
 * stylesheet injected into the publisher page hiding common ad
 * containers/sticky bars with `display:none !important`. This is
 * the owner-chosen light level — NO request blocking, no native or
 * plugin changes, no settings toggle; always on for article pages.
 * A missed ad is acceptable; hidden article content is not, so
 * selector discipline is deliberately conservative:
 *
 * - Explicit markers only: Google AdSense/GPT units
 *   (`ins.adsbygoogle`, `google_ads` tokens, `div-gpt-ad`
 *   ids, `[data-google-query-id]`), ad-network iframe `src` hosts
 *   (doubleclick/googlesyndication/amazon-adsystem/…), explicit
 *   `data-ad-*` attributes, the `<amp-ad>` element, and ad-network
 *   brand tokens (`taboola`/`outbrain`) that label only ad widgets.
 * - Class/id `ad`/`ads` as a *delimited segment* (start/middle/end
 *   of a `-`/`_`/space-separated token, or the exact bare token)
 *   for generic containers like `.ad-container`, `sticky-ad-bar`,
 *   `#div-gpt-ad-…`. Bare substring patterns are never used:
 *   `[class*="ad-"]` would also match `.load-more` (the "ad-" in
 *   "load-"), and `[class*="ad"]` would nuke `.site-header`,
 *   `.address-card`, `#advisory-box`, JWPlayer wrappers and
 *   related-article rails — all of which keep their content
 *   visible under this sheet.
 * - Irregular exact class names with no delimited segment
 *   (`.adbox`, `.advertisement`, …).
 *
 * The RiffEcho-injected Dịch names (`.riffecho-dich-*`,
 * `#riffecho-dich-style`) contain no delimited `ad` segment and
 * match nothing here. `#riffecho-cosmetic-ad-style` does self-match
 * `[id*="-ad-"]` (its own segments are riffecho|cosmetic|ad|style),
 * but that self-match is inert: `display:none` on a `<style>`
 * element does not disable its rules, so the sheet still applies —
 * verified by the fixture regression test. Like the Dịch style
 * block, injection is idempotent via the style element id; a
 * failed/absent match leaves the original page exactly as-is.
 */
const COSMETIC_AD_SELECTORS: readonly string[] = [
  // Google AdSense / GPT programmatic units.
  'ins.adsbygoogle',
  '[class*="adsbygoogle"]',
  '[id*="google_ads"]',
  '[class*="google_ads"]',
  '[id^="div-gpt-ad"]',
  '[data-google-query-id]',
  'iframe[id^="aswift_"]',
  // Ad-network iframes by src host.
  'iframe[src*="doubleclick.net"]',
  'iframe[src*="googlesyndication.com"]',
  'iframe[src*="adservice.google."]',
  'iframe[src*="adsbygoogle"]',
  'iframe[src*="amazon-adsystem.com"]',
  'iframe[src*="criteo.com"]',
  'iframe[src*="pubmatic.com"]',
  'iframe[src*="adsrvr.org"]',
  // Explicit data attributes.
  '[data-ad]',
  '[data-ad-slot]',
  '[data-ad-client]',
  '[data-ad-unit]',
  '[data-ad-id]',
  '[data-ad-format]',
  '[data-ad-position]',
  '[data-ad-placeholder]',
  '[data-advertisement]',
  // Bare ad/ads class tokens.
  '.ad',
  '[class^="ad "]',
  '[class*=" ad "]',
  '[class$=" ad"]',
  '.ads',
  '[class^="ads "]',
  '[class*=" ads "]',
  '[class$=" ads"]',
  // ad/ads as a delimited class segment (start / middle / end).
  '[class^="ad-"]',
  '[class*=" ad-"]',
  '[class*="-ad-"]',
  '[class*="-ad_"]',
  '[class$="-ad"]',
  '[class*="-ad "]',
  '[class^="ad_"]',
  '[class*=" ad_"]',
  '[class*="_ad-"]',
  '[class*="_ad_"]',
  '[class$="_ad"]',
  '[class*="_ad "]',
  '[class^="ads-"]',
  '[class*=" ads-"]',
  '[class*="-ads-"]',
  '[class*="-ads_"]',
  '[class$="-ads"]',
  '[class*="-ads "]',
  '[class^="ads_"]',
  '[class*=" ads_"]',
  '[class*="_ads-"]',
  '[class*="_ads_"]',
  '[class$="_ads"]',
  '[class*="_ads "]',
  // ad/ads as a delimited id segment.
  '[id^="ad-"]',
  '[id*="-ad-"]',
  '[id*="-ad_"]',
  '[id$="-ad"]',
  '[id^="ad_"]',
  '[id*="_ad-"]',
  '[id*="_ad_"]',
  '[id$="_ad"]',
  '[id^="ads-"]',
  '[id*="-ads-"]',
  '[id*="-ads_"]',
  '[id$="-ads"]',
  '[id^="ads_"]',
  '[id*="_ads-"]',
  '[id*="_ads_"]',
  '[id$="_ads"]',
  // Irregular exact class names without a delimited ad segment.
  '.adbox',
  '.adframe',
  '.advertisement',
  '.advertisement-container',
  // Sticky / bottom ad bars need no separate patterns: the
  // segmented rules above already catch `sticky-ad-bar`,
  // `ad-sticky`, `bottom-ad` (ad as a delimited segment).
  // Ad-network brand tokens that only label ad widgets.
  '[class*="taboola"]',
  '[id*="taboola"]',
  '[class*="outbrain"]',
  '[id*="outbrain"]',
  // AMP ad element.
  'amp-ad',
];

export function buildCosmeticAdHideScript(): string {
  const css = `${COSMETIC_AD_SELECTORS.join(',\n')}{display:none !important;}`;
  return `
(function () {
  if (document.getElementById('riffecho-cosmetic-ad-style')) return;
  var style = document.createElement('style');
  style.id = 'riffecho-cosmetic-ad-style';
  style.textContent = ${JSON.stringify(css)};
  (document.head || document.documentElement).appendChild(style);
})();
`;
}
