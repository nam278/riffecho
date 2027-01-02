# RiffEcho — Chrome Web Store listing (English)

Vietnamese is the default/primary locale (`store/listing-vi.md`). This file is
the secondary English locale.

## Name

RiffEcho — English speaking practice

## Short description (122 / 132 characters)

Turn YouTube videos into English speaking drills with live transcript, bilingual subtitles, dictation, lookup and AI chat.

## Detailed description

```text
RiffEcho turns any YouTube video with English captions into short speaking practice, right on the page you are already watching.

Open a video, pick one sentence, hear it once, say it back; hear your take and press **Check** to compare what Máy nghe heard with the target using a word-level diff. Switch to Watch to play continuously with a highlighted transcript and click-to-seek. Dictation plays one sentence at a time and checks what you type with a word-level diff.

The full practice panel runs in Chrome's side panel or docks beside the YouTube video with **Hiện trên trang**. The compact toolbar popup is for quick word lookup and AI questions, with **Mở side panel** and **Hiện trên trang** buttons.

What RiffEcho does

• Repeat-after practice: play one 4–12 second riff, record yourself, hear your take, then press **Check** to compare what Máy nghe heard with the target using the same word-level diff as Dictation — a text match, not a pronunciation score. **Máy nghe** shows live text while you speak — Chrome's on-device recognition by default, so audio stays on your machine (download the English pack in Settings → Luyện tập); optionally turn on **TinyASR**, a downloadable on-device engine (~35 MB, one-time model download from GitHub, audio stays on your machine); or use Google Gemini when **Ưu tiên AI** is on and a key is configured (default `gemini-transcribe-live-1`). Long sentences add **pronunciation tips** and phrase-splitting chips to the Luyện card; the panel accepts Space/S/A/D/Q/R/Esc shortcuts when focused (hardware keyboard in mobile Luyện).
• Watch: play continuously like YouTube, highlight the current sentence, auto-scroll the transcript and click a sentence to seek. The **Quiz** button opens **Quiz hiểu bài**: one tap asks AI for 3 multiple-choice questions (4 options each) from up to 5 sentences you just watched; it grades locally by count only, never stores a score and never runs in the background.
• Dictation: hear one sentence, type it, and get a word-level diff with near-miss hints; the typed answer stays in the session and `[music]`/`♪…♪` annotations are ignored in the comparison.
• Mẫu câu (phrases and grammar): with your own AI provider, a tap turns part of the video's captions into up to 12 everyday phrases and 3 grammar points, and **Thêm câu** asks for more. A quote the captions do not contain is dropped. Hear the sentence, open it in Practice, copy it, or copy a ready-made prompt for another AI, which sends nothing.
• A local Tây Du Ký game shared by Dictation and Practice: checked dictation sentences and Practice Checks carry you through **3 volumes × 81 tribulations** (243 tribulations, 9 chapters per volume), a 400 HP boss on the ninth tribulation of each chapter, 243 ngộ cards and 30 scripture pages, XP that only goes up and three skills (Hộ Thể/Hỏa Nhãn/Phân Thân); no server or account.
• Bilingual EN–VI subtitles under the player, or inside the player with **Phụ đề trong video**, including fullscreen.
• External subtitles (extension only): on other sites with an HTML5 video (including inside iframes), the horizontal **Phụ đề** button (Captions icon + label, shown only on video hover, keyboard focus or while its popover is open) opens a ~480 px popover: load `.srt`/`.vtt`/`.zip` files, search SubDL/OpenSubtitles (optional keys) and keyless MySubs/OpenSubtitles v3 in parallel in per-provider tabs, type a movie title in the initially empty search box (no page-title auto-fill), pick the **Chính**/**Phụ** lines (max 2 lines), adjust each line's timing offset separately (0.1 s steps), turn on **Dịch AI** for the second line with its own provider/model/effort (defaults to the AI tab; explicit **Tải danh sách model** button), and use **Cài đặt phụ đề ngoài** right in the popover (toggle, independent style default 125% separate from YouTube subtitles, **Cách đáy video** 0–50%, SubDL/OpenSubtitles keys, **Xoá phụ đề đã lưu**); main Settings keeps only the **Phụ đề ngoài** switch. Chosen tracks and both offsets restore per normalized page URL. Opening the popover sends nothing; the page title is not read; local files are never uploaded.
• Lookup: select or double-click text in the transcript, subtitle strip or any website; in the popup, type the word or phrase into the quick lookup field. Single words include phonetics, definitions and examples; phrases up to 500 characters resolve the VI gloss without a pointless dictionary call. Selecting a phrase of two or more words with AI configured offers **Giải thích câu này**: four clear text sections, an optional self-declared CEFR level A1–C2 (prompt-only, never a score), AI cache and **Giải thích khác**. Pronunciation uses the system voice by default; you can turn on Google Gemini TTS with 30 voices, **Gemini 3.8 Flash-Lite TTS** by default (or the higher-quality **Gemini 3.8 Flash TTS**), or download the on-device Kitten TTS 2 Nano voice with 10 voices (~29 MB, one-time download from Hugging Face) — when downloaded it is used automatically if Google TTS is off or fails.
• /btw AI chat: continue a conversation about the current video in the panel, or ask a quick question in the popup without opening the side panel. The popup sends no video context; per-video chat lives in the panel. Speak a question with the mic button beside the composer — it uses the same Máy nghe engine as Practice (on-device by default, optional TinyASR, or Gemini when **Ưu tiên AI** is on), adds the words to the draft only, and never sends until you press Send. **Tạo context luyện nói** writes a ready-made text you can paste into another chat app to talk about that video.
• Google audio (opt-in): live Luyện (default `gemini-transcribe-live-1`, older `gemini-3.5-transcribe-live` still selectable) and /btw voice text through Gemini Live when **Ưu tiên AI** is on, and Google TTS for lookup with 30 voices, **Gemini 3.8 Flash-Lite TTS** by default or **Gemini 3.8 Flash TTS**. The default on-device engine and optional TinyASR send no audio, and audio/transcripts are not stored.

Make it yours

• Five visual skins: Sổ tay (default), Comic, Studio, Editorial, Cassette, plus Light/Dark/System.
• Subtitle styling for EN and VI separately: font, weight, italic, colour, size, character edge and a shared background.
• Four compact settings tabs: General, Display (Translation, Subtitles, Transcript), Practice, AI — shared by the panel and the popup.
• EN–VI translation from Auto, On-device, YouTube or AI. Auto prefers an existing Vietnamese track, then YouTube, then on-device; **Ưu tiên AI trong Tự động** can insert AI.

Local-first and free

• No RiffEcho account, no RiffEcho server, no analytics and no ads.
• Settings, saved videos, progress, transcripts and Mẫu câu lessons stay in Chrome local storage.
• The in-page panel is RiffEcho's cross-origin extension iframe on youtube.com; the page cannot read the panel or its storage.
• Outbound text paths are opt-in and mostly on a tap — AI translation sends the active sentence and its context only when you choose an AI source, or enable **Ưu tiên AI trong Tự động** while watching: word lookup (dictionaryapi.dev; the VI gloss runs on-device or through AI when you choose it), AI translation, sentence explanation, the comprehension quiz (up to 5 viewed sentences, graded on device, no score stored), /btw, Mẫu câu lessons, and Google TTS text when you enable it and press the speaker. The OpenCode Go key/usage check sends only the API key, no learner content, when Settings → AI opens on OpenCode Go with a key saved or when you press **Kiểm tra key**. External-subtitle search/download (extension only, other sites) sends only on **Tìm** or when you choose a result: the movie title you typed (the box starts empty; the page title is not read) and language filter to SubDL, OpenSubtitles, MySubs, OpenSubtitles v3 and Cinemeta (IMDb lookup), then downloads the chosen file from its source host; local files are never uploaded, and optional SubDL/OpenSubtitles keys stay local, unsynced and unlogged. External-subtitle **Dịch AI** is off every time a page loads and is never saved; while you turn it on, only the active cue and up to 3 following cues (with the immediate neighbouring cues as context, no page metadata or whole file) go to the AI provider chosen for external subtitles in the popover; answers use the shared AI cache and are cleared by **Xoá cache AI**; the model list is requested only when you press **Tải danh sách model** (the API key stays in the background worker). One opt-in audio path: microphone audio when **Ưu tiên AI** is on and you record a Luyện take or speak a /btw question; the default on-device engine and optional TinyASR never send audio. Two optional static model downloads, only when you press download and with no learner content: TinyASR (~35 MB from GitHub's raw file host) and Kitten TTS (~29 MB from Hugging Face); both are cached locally and can be removed in Settings → Luyện tập. Practice Check compares text on your device, and the game journey is stored locally in `game:dictation` and `game:play`. AI uses your own OpenCode Go key, Google Gemini key or an OpenAI-compatible endpoint you configure; the key stays on your device, unsynced and unlogged, and RiffEcho stores no audio, transcript or TTS output. Chosen external subtitles (**Chính**/**Phụ**) and both offsets stay locally per normalized page URL in the extension's IndexedDB and can be cleared in the popover or with **Xoá phụ đề đã lưu** in **Cài đặt phụ đề ngoài**.
• Mẫu câu sends only on your tap of **Tạo bài học**, **Thêm câu**, **Tạo lại** or **Thử lại**: the video title, channel and up to 12,000 characters of its captions, plus for **Thêm câu** the lines already in the lesson from that part, to the AI provider you chose for Mẫu câu, which may differ from the translation one. The lesson is stored on your device only (up to 50 videos, no expiry; removed with **Xoá bài học** or with the video, not by **Xoá cache AI**). Copying the prompt sends nothing.

RiffEcho is free, open source (MIT), and works in Chrome 114+ on youtube.com. It needs a video with English captions; videos without captions can still be practised manually with A/B points.
```

## Category

Education

## Language

English (secondary locale). Vietnamese is the default/primary locale.

## Links

- Homepage: <https://github.com/nam278/riffecho>
- Support: <https://github.com/nam278/riffecho/issues>
- Privacy policy: <https://nam278.github.io/riffecho/store/privacy-policy.html>

## Graphics

Upload in this order (up to five 1280×800 screenshots):

1. `store/assets/screenshot-hero.png` — YouTube page, in-page panel and bilingual subtitles
2. `store/assets/screenshot-drill.png` — repeat-after drill, one-sentence card and navigation row
3. `store/assets/screenshot-dictation.png` — dictation and word-level diff
4. `store/assets/screenshot-lesson.png` — Mẫu câu: phrases quoted from the video
5. `store/assets/screenshot-popup.png` — popup lookup and /btw chat

Store icon: `public/icon/128.png` (128×128).

Small promo tile: `store/assets/promo-440x280.png`.

Extra README-only screenshots (not uploaded to the store): `store/assets/screenshot-style.png` (Settings → Hiển thị) and `store/assets/screenshot-quiz.png` (Quiz hiểu bài + Giải thích câu).

Asset source and template: `store/assets/source/`.

## Search terms (do not paste as a keyword list)

YouTube English learning, speaking practice, repeat after me, shadowing,
bilingual subtitles, dictation, Vietnamese, transcript, word lookup.
