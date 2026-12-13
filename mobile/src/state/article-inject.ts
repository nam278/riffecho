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
 * elements; later tickets hook per-paragraph Dịch/loa buttons onto
 * that index/text list — see the probe script's hook comment. The
 * probe never switches surfaces (#220: the original page is the
 * only reading surface).
 */
import {
  CANCEL_SCROLL_MAX_PX,
  CANCEL_SETTLE_MS,
  CANCEL_TAP_MAX_MOVE_PX,
  CANCEL_TAP_MAX_MS,
  TAP_MAX_MOVE_PX,
} from './tap-gesture';

export const ARTICLE_BRIDGE_NAME = 'riffechoArticle';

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
  var MAX_SELECTION_CHARS = 500;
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
 * Paragraph probe: posts `{type:'paragraphs', paragraphs:[{index,
 * text}]}` for every non-empty `<p>` (whitespace-normalized, capped).
 * HOOK (#221+): per-paragraph Dịch/loa buttons attach per index —
 * tag each `<p>` with its probe index before injecting buttons so a
 * button always posts back the exact paragraph it sits on. A page
 * with few/no paragraphs simply has few/no paragraph actions; the
 * probe result never changes the surface (#220).
 */
export function buildParagraphProbeScript(): string {
  return `
(function () {
${POST_HELPER}
  var MAX_PARAGRAPHS = 200;
  var MAX_CHARS = 1000;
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
