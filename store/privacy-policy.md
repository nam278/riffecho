# RiffEcho Privacy Policy

**Last updated:** 2 January 2027

RiffEcho is a Chrome extension for practising English with YouTube videos. The
RiffEcho iOS/Android app shares the same learning features and this policy's
commitments; extension sections describe the Chrome extension, mobile-only
material is labelled `mobile app`, and the mobile app adds one reading feature the extension does not
have (**Trình duyệt dịch**, see "Mobile app — reading" below) and an opt-in local background-audio setting (see "Mobile app — local background audio" below). There is
no RiffEcho account and no RiffEcho server. This policy explains what data
RiffEcho handles, where it goes, and the choices you have.

## In short

- Learning data stays on your device.
- Online external-subtitle search runs only when you press **Tìm** in the
  **Phụ đề** popover on a non-YouTube page: the movie title you typed (the box
  starts empty; the page title is not read) and language filter go to SubDL,
  OpenSubtitles, MySubs and OpenSubtitles v3 (plus Cinemeta to look up an IMDb
  id); choosing a result downloads it from that source's host. Local subtitle
  files are never uploaded. Its optional **Dịch AI** is off every time a page
  loads: while you turn it on, only the active cue and up to 3 following cues
  (with the immediate neighbouring cues as context) go to the dedicated AI
  provider you chose — each cue and context text is capped at 2,000
  characters, no page metadata and never the whole file. The model
  list for a dynamic provider is requested only when you press **Tải danh sách
  model**.
- RiffEcho sends text off your device only for the features you choose: word
  lookup, AI translation, sentence explanation, the comprehension quiz,
  `/btw` chat (in the panel or the popup), **Mẫu câu** lessons, and optional
  Google pronunciation for lookup.
- If you turn on **Ưu tiên AI** for **Máy nghe** and record a Luyện take or
  speak a `/btw` question, microphone audio streams to Google Gemini while you
  speak so the words can appear. With the default on-device engine or optional
  TinyASR, audio stays on your machine. It is not stored in either case.
- The optional **TinyASR** on-device engine for **Máy nghe** downloads two
  static model files (about 35 MB) from GitHub's raw file host only when you
  turn it on or press its download button. Audio and transcripts stay on your
  device; the cached model can be removed in Settings → Luyện tập.
- The optional **Kitten TTS 2 Nano** on-device voice for lookup pronunciation
  downloads seven static model files (about 29 MB) from Hugging Face only when
  you press its download button in Settings → Luyện tập. Speech is synthesized
  on your device with no network request during playback; the cached model can
  be removed in Settings → Luyện tập (**Xoá model Kitten**).
- On the mobile app, **Trình duyệt dịch** loads publisher pages (and Google
  search-result pages for keywords you type) inside the app's own WebView when
  you open them, and sends a tapped paragraph for **Dịch**, or a selected phrase
  / tapped paragraph for **Giải thích**, to your configured AI provider only on
  your tap and only when AI is configured — never silently. Details in
  "Mobile app — reading" below.
- On the mobile app, Home's YouTube search sends the keywords you search and
  the channel or playlist you open to YouTube, when you ask; with **Tự chuyển
  video** on (off by default), or videos in your queue, it also asks YouTube for
  the next video by itself at the end of one. Details in "Mobile app — YouTube search, channels and
  playlists" below.
- On the mobile app, the opt-in **Phát nền ở Xem** setting (off by default)
  keeps audio playing locally in the background; it collects and sends no data.
- No analytics, no advertising, and no sale of data.
- RiffEcho does not read or change page content except to show its own UI and to
  read the text you select for lookup.

## Data stored on your device

RiffEcho uses `chrome.storage.local` (and `localStorage` for the theme mirror) to store:

- settings such as practice mode, translation source, lookup toggles, subtitle
  placement and style, visual skin and theme, and the optional TTS/live audio
  choices (TTS on/off, Gemini voice and TTS model, the Kitten on-device voice,
  whether **Máy nghe** prefers Google Gemini over the on-device engine, whether
  the optional TinyASR on-device engine is on, and the Gemini live model), the
  self-declared explanation level (A1–C2 or none), the provider, model and
  thinking level chosen for **Mẫu câu**, and the external-subtitle settings
  (the **Phụ đề ngoài** toggle, its independent subtitle style and bottom
  position, and the dedicated Dịch AI provider/model/effort);
- saved videos, progress, riff status, and loop marks;
- cached transcripts (up to 7 days) and the current video/transcript state used by
  the open panel;
- your own AI credentials, if you add them, in the extension's trusted local
  storage: the OpenCode Go or Google Gemini API key and, for a custom
  OpenAI-compatible endpoint, its Base URL and optional API key; if you add
  them for online external-subtitle search, your SubDL and OpenSubtitles API
  keys (`subdl:key`, `opensubtitles:key`, local only, never synced or logged);
- AI caches, cleared by **Xoá cache AI** in Settings: subtitle translations
  (up to 30 days, capped at 50 videos and 2,000 entries per video; on mobile
  up to 90 days, 100 videos and 10,000 entries per video) and answers for
  sentence explanations / reader paragraph translations (up to 30 days,
  500 answers; up to 90 days, 2,000 answers on mobile);
- **Mẫu câu** lessons: the phrases and grammar points written for a video,
  where they are said in it, and the name of the provider and model that wrote
  them. They stay on this device only, for up to 50 videos (100 on the mobile
  app). At the limit, or when storage is full, the lesson opened longest ago is
  removed first; none expires by date. **Xoá bài học** removes one, and so does
  removing its video, including when the app drops the saved video opened
  longest ago to make room; **Xoá cache AI** does not;
- the local Tây Du Ký game profile (`game:dictation`): level, XP, streak,
  journey progress, opened ngộ lines and scripture pages, shared by Dictation
  and Practice;
- the local game play state (`game:play`): rage, damage on the current boss
  and card tiers;
- the optional TinyASR model (two compressed files, about 35 MB total) in the
  browser's local IndexedDB store, only after you enable TinyASR or press
  **Tải model TinyASR**. It is not learner data; **Xoá model TinyASR** removes
  it;
- the optional Kitten TTS 2 Nano model (seven static files, about 29 MB total)
  in the browser's local IndexedDB store (`riffecho-kitten-tts`), only after you
  press **Tải model Kitten**. It is not learner data; **Xoá model Kitten**
  removes it;
- external subtitles you choose to load or download for a non-YouTube page —
  both the **Chính** and **Phụ** tracks and both timing offsets — in the
  extension's own local IndexedDB store (`riffecho-external-subtitle`), keyed
  by the normalized page URL (hash, tracking and volatile query parameters
  dropped; meaningful ids kept). The store holds at most 20 pages, 10,000 cues
  per track, 5 MB per saved page and 25 MB in total (least recently used pages
  dropped first). Clear one page from the subtitle popover or all pages with
  **Xoá phụ đề đã lưu** in the popover's **Cài đặt phụ đề ngoài**.

Dictation sessions stay in the panel's memory. Practice takes, live transcripts,
Check diffs and attempts also stay in panel memory; they are not written to
storage. The game profile and play state are the only game-related records saved locally. Panel `/btw` conversations stay in
panel memory and popup `/btw` conversations stay in popup memory; neither is
written to storage, and closing the popup aborts its request. You can delete saved
videos/progress and lessons in the extension, clear the AI cache in Settings,
remove the API key, clear saved external subtitles in the **Phụ đề** popover, or
uninstall the extension to remove its local data.

On the mobile app, learning data is stored in the app's on-device storage
(settings, saved videos/progress, game profile, AI keys in the system
keychain/keystore), including the ids of video and playlist rows pinned on the
Học page (`mobile:pins`; at most 300 videos and 10 playlists; deleting a row
clears its pin). The optional TinyASR model, when downloaded, is cached in
the app's WebView IndexedDB on the device and removed by **Xoá model TinyASR**;
the optional Kitten TTS model is cached the same way and removed by **Xoá model
Kitten**; no audio or transcript is stored. The mobile reading feature additionally stores a local
reading history (`mobile:reader-history`): for each article opened
successfully, its title, final URL, source hostname and the time opened —
at most 30 entries, newest first. No article text and no paragraph
translations are stored. You can delete entries one at a time or all at
once in **Trình duyệt dịch**, and **Xoá toàn bộ dữ liệu** in Settings
removes every local key including this history and the pins.

## Data sent off your device

RiffEcho does not send data to a RiffEcho server. It sends data only to the
services needed for the features you use:

- **YouTube.** RiffEcho runs on `youtube.com`, reads the current video's caption track,
  player state, and metadata to build riffs and show the subtitle strip. These
  requests use your YouTube session; YouTube's privacy policy applies.
- **Word lookup.** When you select text or type a query in the panel or popup and
  use lookup, the selected word or phrase (up to 500 characters) is sent to
  `dictionaryapi.dev` for English definitions. Multi-word selections skip the
  dictionary and resolve only the Vietnamese gloss. The Vietnamese gloss runs on-device when the language pack
  is already available, or through the AI provider only when the effective
  translation source is AI or `auto` + Ưu tiên AI. Lookup never downloads a
  language pack and never calls AI silently. The page-wide lookup is optional; it
  is enabled by default and can be turned off in **Settings → Chung**.
  Lookup results are cached in the page/panel/popup session only.
  Selecting a multi-word phrase in the panel transcript, in the page
  subtitle strip, or on a page where page-wide lookup is on may instead
  offer an optional AI explanation: only that phrase is sent to your
  configured AI provider, only when you tap “Giải thích câu này” and
  AI is configured; the explanation is cached locally for reuse while
  the session is open and in the bounded AI cache (up to 30 days on the
  extension, 90 days on mobile; at most 500 / 2,000 answers), cleared by
  **Xoá cache AI**.
- **AI translation (optional).** When you choose the AI source and configure a
  provider, the active riff or current sentence is sent to that provider,
  together with the immediately preceding and immediately following
  sentences as context (never translated or displayed). In the panel and
  on the page subtitle, up to 3 upcoming sentences are translated ahead of time
  in one batch request to reduce latency. The provider is either OpenCode Go
  (`opencode.ai`) with your key, Google Gemini (`generativelanguage.googleapis.com`)
  with your AI Studio key, or a custom OpenAI-compatible endpoint you save in
  Settings (Base URL + Model ID, API key optional), reachable only after you
  grant that origin. Credentials are stored locally and sent only to the provider
  you configured; they are not sent to RiffEcho. AI translations are cached
  locally per video.
- **AI provider usage check (optional).** When OpenCode Go is the selected AI
  provider and you have saved its key, opening **Settings → AI** (extension or
  mobile app) or pressing **Kiểm tra key** sends that API key to
  `opencode.ai/inference/go/v1/usage` to fetch the remaining 5-hour, weekly and
  monthly usage limits. No learner text, audio, transcript or other content is
  included. The usage numbers are shown in memory and are not stored. In the
  mobile app, closing the AI tab aborts any request in flight.
- **`/btw` chat (optional).** In the panel, when enabled and configured, your
  question, the context you choose (current sentence or full transcript,
  truncated), and an optional custom system prompt are sent to the configured AI
  provider (OpenCode Go, Google Gemini or your custom endpoint). The popup
  variant sends only your question and its popup conversation history, with no
  video context and the fixed quick-chat prompt. The **Tạo context luyện nói**
  button sends, only when you press it, the video's title, channel, link and
  excerpts of its transcript (at most 12,000 characters) whatever context is
  selected, or a built-in everyday situation in a chat without a video. If you
  press it in a new chat, later questions in that chat are sent with the
  whole-video context (title, channel and transcript, truncated). Panel
  conversations stay in panel memory; popup conversations stay in popup memory
  and are aborted when the popup closes. Neither is stored. The mic button beside
  the composer lets you speak the question instead of typing it: it uses the same
  **Máy nghe** engine and rules described under "Live Luyện transcription" below,
  and the spoken text is added to the draft only — nothing is sent until you
  press Send.
- **Comprehension quiz (optional).** Tapping **Hỏi tôi 3 câu** (or **Hỏi bộ khác**)
  in the **Xem** screen sends at most five English caption sentences you have
  just viewed to your configured AI provider (OpenCode Go, Google Gemini, or
  your custom endpoint with your key) to write three multiple-choice questions.
  The prompt asks only for those questions; no video title, channel,
  translation, chat history or other captions are included. Answers are graded
  on your device by count only, the quiz is not stored, and opening **Xem** or
  switching video sends nothing. The self-declared explanation level is never
  sent with the quiz.
- **Mẫu câu lessons (optional).** Sent only when you tap **Tạo bài học**,
  **Thêm câu**, **Tạo lại** or **Thử lại**: the video's title, channel and up
  to 12,000 characters of its captions, with the app's own fixed request. They
  go to the AI provider chosen for Mẫu câu in **Settings → Luyện tập** (OpenCode
  Go, Google Gemini or your custom endpoint, with your key for it). By default
  that is the provider of the AI tab, but it may differ from the one that
  translates. **Thêm câu** (and **Thử lại** after it) also sends the phrases and
  grammar patterns the lesson already has from that part of the captions, so
  they are not repeated. No video link is sent, and your `/btw` system prompt is
  not used. Opening the tab or changing video sends nothing. The reply is
  checked against the captions on your device, and the lesson is stored on the
  device only. **Chép prompt cho AI khác** builds a prompt on the device (title,
  channel, video link and caption excerpts) and copies it to your clipboard; it
  sends nothing.
- **External subtitles (extension only, on a tap).** On a non-YouTube page with
  an HTML5 `<video>`, opening the **Phụ đề** popover, viewing its **Cài đặt
  phụ đề ngoài** or loading a local file sends nothing, and no page title is
  read. When you press **Tìm** in the popover's initially empty search box, the
  movie title you typed and the selected language filter are sent to the
  online sources: SubDL (`api.subdl.com`, with your saved SubDL key when you
  added one), OpenSubtitles official (`api.opensubtitles.com`, with your saved
  OpenSubtitles key when you added one), MySubs (`mysubs.org`) and
  OpenSubtitles v3 (`opensubtitles-v3.strem.io`); the last one first asks
  Cinemeta (`v3-cinemeta.strem.io`) to find the IMDb id for that title. When
  you choose a search result, RiffEcho downloads the subtitle file from the
  source's download host (`dl.subdl.com`, `*.opensubtitles.com`, `mysubs.org`,
  `*.strem.io`); OpenSubtitles official also exchanges the chosen file id at
  `api.opensubtitles.com/api/v1/download` for a temporary link using your key.
  No page content, page metadata, local subtitle file, video or audio is sent
  by this feature. The chosen **Chính**/**Phụ** tracks and both timing offsets
  are stored locally (see above) and are never uploaded.
- **External-subtitle Dịch AI and model list (extension only, optional).** A
  **Dịch AI** switch in the **Phụ đề** popover is off each time a page loads
  and is never saved. While you turn it on, RiffEcho sends only the active
  cue, up to 3 following cues for prefetching, and the immediately preceding
  and following cues as context (never displayed or stored as such) to the AI
  provider, model and effort chosen for external subtitles in the popover's
  **Cài đặt phụ đề ngoài** (by default the AI tab's provider; manual model
  only if the AI tab is a custom endpoint). No page metadata, page text or
  whole subtitle file is sent. Answers are cached in the same `ai-answer`
  store (30 days, 500 answers on the extension; shared cap with explanation
  answers, cleared by **Xoá cache AI**) and failed requests are not cached.
  Pressing **Tải danh sách model** in that settings view is the only request
  that fetches a dynamic provider's model catalog; it carries no learner text,
  the API key stays in the background worker.
- **TinyASR model download (optional).** When you turn on **Dùng TinyASR** or
  press **Tải model TinyASR** in Settings → Luyện tập (extension or mobile),
  RiffEcho requests two static files from
  `raw.githubusercontent.com/dkaraush/tinyasr/<pinned commit>/models/` — the
  English TinyASR pack `en-ru-uk.tzf.gz` and `silero_vad.onnx.gz` (about 35 MB
  total). The request contains no audio, transcript, or other learner content;
  as with any web request, GitHub receives standard connection metadata such as
  IP address and user agent. The files are verified by SHA-256 and cached
  locally; **Xoá model TinyASR** removes the cached files. No audio is uploaded
  for recognition: the bundled TinyASR WebAssembly runtime runs on your device.
- **Kitten TTS model download (optional).** When you press **Tải model Kitten**
  in Settings → Luyện tập (extension or mobile), RiffEcho requests seven static
  files from `huggingface.co/KittenML/kitten-tts-2-nano` at a pinned revision
  (`config.json`, `kitten_tts_2_nano_en.onnx`, `voices_en.npz`, `vocab.json`
  and three G2P data files, about 29 MB total). The request contains no audio,
  transcript, or other learner content; as with any web request, Hugging Face
  receives standard connection metadata such as IP address and user agent. The
  files are verified by exact byte length and SHA-256 and cached in IndexedDB;
  **Xoá model Kitten** removes them. The bundled Kitten TTS runtime
  (JavaScript/WebAssembly and G2P data shipped in the app) then synthesizes
  speech on your device with no network request.
- **Live Luyện transcription and `/btw` voice input — Máy nghe (optional).** By
  default the transcript uses the system's on-device speech recognition
  (Chrome's Web Speech on the extension, the OS recognizer on the mobile app):
  audio never leaves your machine, and the extension asks Chrome to download the
  English pack only when you press **Tải gói tiếng Anh** in Settings → Luyện tập.
  You may instead turn on the optional **Dùng TinyASR** on-device engine (both
  apps): it uses the downloaded model described above and its bundled WebAssembly
  runtime, so audio stays on your machine too. If you turn on **Ưu tiên AI** and a
  Google Gemini key is configured, the microphone audio for that take or `/btw`
  voice input is streamed to `generativelanguage.googleapis.com` (Gemini Live
  API) so the text can appear while you speak. The extension asks its background
  worker for a short-lived access token; the token request carries only
  model/session configuration, never your audio, transcript, or other learner
  content. The Gemini key stays in trusted local storage and is not placed in the
  WebSocket URL. RiffEcho stores neither the audio nor the transcript; Luyện text
  lives in panel memory for the current recording only (cleared on a new take,
  sentence/video change, or panel close), and `/btw` voice text is added to the
  chat draft in memory only and is discarded when the chat closes, is hidden or
  starts a new chat. If the on-device pack, TinyASR model or Gemini key is
  missing, or the connection fails, audio is not uploaded and the local
  recording / draft still works.
- **Lookup pronunciation (optional).** Pressing the speaker button in a lookup
  card or article paragraph creates speech in this order: (1) if Google TTS is
  enabled, a voice/model is selected and a Google Gemini key is configured,
  the selected text (up to 500 characters in lookup, up to 1,000 captured
  characters for a reader paragraph) is sent to Gemini's native text-to-speech
  endpoint to return audio; (2) otherwise, or if that request fails, the
  downloaded **Kitten TTS** model synthesizes the text on your device with no
  network request; (3) otherwise the browser's or OS's on-device speech
  synthesis is used. With the Google TTS toggle off there is no TTS network
  request at all (not even a key lookup). Lookup itself never waits for TTS,
  and neither audio nor text is stored.
- **Practice Check.** Pressing **Kiểm tra** in Practice compares the settled
  transcript with the target sentence using the same local word-level diff as
  Dictation. This is a text match of what the speech engine heard, not a
  pronunciation score; the diff is computed on your device and is not sent to
  RiffEcho or any AI provider.
- **On-device translation and speech.** Translation through Chrome's Translator API,
  pronunciation through the browser's speech synthesis, and the optional Kitten
  TTS and TinyASR engines stay on your device, subject to Chrome's
  implementation. Kitten TTS runs locally from bundled JavaScript/WebAssembly
  and the downloaded static model files; TinyASR runs in bundled WebAssembly;
  only their model files are downloaded as described above. YouTube translation
  reuses YouTube's caption track.

RiffEcho does not use analytics, telemetry, or advertising. RiffEcho does not sell
data, use it for creditworthiness or lending, or allow humans to read it except as
needed for security, legal compliance, or with your consent.

## Mobile app — YouTube search, channels and playlists

The mobile app's Home screen can search YouTube and open a channel or a
playlist. It is
mobile-only, and every request is started by your tap, except those of **Tự
chuyển video** and the queue below:

- **Keywords** you submit (again when you choose **Kênh** or **Playlist**) are
  sent to YouTube.
- **A channel you open** — from the results or from a channel link you paste —
  is sent to YouTube as its channel id or `@handle`, as is **Xem thêm** for
  more of its videos, and when you tap previous, next or the list under the
  video in the Player. Nothing else of a pasted link is sent.
- **A playlist you open** — from the results, from a playlist link you paste or
  from its row in your recents — is sent to YouTube as its playlist id, as is
  **Xem thêm**, and when you tap previous, next or the list under the video.
  Nothing else of a pasted link is sent.
- Thumbnails and channel pictures load from YouTube's image servers.
- **Tự chuyển video** (Cài đặt, off by default). While it is on, when a video
  ends in **Xem** the app asks YouTube by itself for the list of the playlist
  you are in, or else of the video's channel, with its next pages, and for the
  captions of the next video. Queued videos (below) play first; after them the
  list is that of the video you were watching before them. When the app does not
  yet know which channel that video is from, it first asks YouTube about it by
  its id. While it is off, no list is asked for by itself.
- **The queue** (**Thêm vào hàng chờ**, kept only while the app runs). Queueing a
  video sends nothing. When a video ends in **Xem**, the app loads the next
  queued video by itself (its captions and player reply, by its id), also while
  **Tự chuyển video** is off.

Results are kept in memory while the app runs and are never stored; RiffEcho
keeps no search history. A video you open is kept in **Gần đây** on the device
(title, channel, thumbnail address and where you are in it) until you delete
it. The device keeps up to 200 videos with their captions and progress (30 MB);
at the limit the one opened longest ago is removed. **Gần đây** lists the 50
most recent; older ones are listed again as you delete newer rows.

A playlist you study is remembered on the device as one entry: its id, title,
channel and video count, the video you are on (id, title, thumbnail address and
place in the list) and when you last opened it, up to 10 playlists. The list of
its videos is not stored. Delete the entry from its row, or use **Xoá toàn bộ
dữ liệu**.

A video you only studied inside a playlist is kept on the device (captions and
progress) without a row of its own. Deleting the playlist's row does not remove
it: **Xoá toàn bộ dữ liệu** does, or the limit above once it is the oldest.

## Mobile app — reading (Trình duyệt dịch)

The mobile app's **Trình duyệt** tab (full title **Trình duyệt dịch**) lets
you read English news inside the app. It is mobile-only; the Chrome
extension has no equivalent surface and none of the paths below exist in
the extension. Every path is started by something you type, open or tap;
nothing goes to a RiffEcho server, and RiffEcho has no search API and no
search key.

- **Search keywords.** When you type a keyword (rather than an address)
  into the reading tab's address box and press **Mở**, the app loads
  `www.google.com/search?q=…` as a normal web page inside the app's
  WebView — the same thing opening Google Search in a browser does. No
  search API is called. Tapping a result navigates inside the same
  WebView.
- **Article pages.** When you open an address, a preset source, a search
  result or a history entry, that publisher's page loads inside the app's
  WebView, including the page's own embedded resources, as in any browser.
  The app shows the original page as published; its cosmetic ad hiding
  only sets matched ad containers to `display:none` after loading — it
  does not block requests, so the page's requests still happen. A page
  that fails to load inside the app offers a button that hands the same
  URL to your system browser, only when you tap it.
- **Word lookup.** Tapping a word or selecting text on a reading page uses
  the same lookup as elsewhere in the mobile app: the selected word or
  phrase (up to 500 characters) goes to `dictionaryapi.dev`, and the
  Vietnamese gloss runs through your configured AI provider only when
  the effective translation source is AI (see "Word lookup" above). No
  other page text is sent.
- **Per-paragraph translation.** Pressing a paragraph's **Dịch** button
  sends exactly that paragraph to your configured AI provider (OpenCode
  Go, Google Gemini, or your custom endpoint, with your key) **only**
  when the effective translation source is AI under the same rule as AI
  translation above: you selected the AI source, or **Tự động** with
  **Ưu tiên AI** turned on — and a provider is configured. In every
  other case the button explains why on the page and nothing is sent.
  No neighbouring paragraphs are sent. Paragraph translations are kept
  in the reading session's memory for reuse and, once finished, in the
  same local AI cache as subtitle translations (up to 90 days on mobile,
  at most 2,000 answers); they are cleared by **Xoá cache AI**.
- **Sentence explanation.** Selecting a multi-word phrase in the extension
  panel, the page subtitle strip, page-wide lookup or a reading page, or
  tapping **Giải thích** on the sentence being learned in the practice
  screens or on a paragraph in the mobile reader, may offer
  **Giải thích câu này**. Only when AI is configured and you tap that
  button is exactly that text (the selection, up to 500 characters, or the
  paragraph captured when its chip was installed, up to 1,000 characters;
  whitespace-collapsed) sent to your configured AI provider for a short
  four-section explanation. If you chose a self-declared CEFR level (A1–C2)
  in Settings, it is included only as an instruction in the prompt. Nothing
  else (no article or page text, no neighbouring sentences) is sent, the
  answer is cached locally for reuse for the same text, model and level (in
  the bounded AI cache: up to 30 days on the extension, 90 days on mobile, at
  most 500 / 2,000 answers, cleared by **Xoá cache AI**), and there is no
  conversation history. **Giải thích khác** asks again without reading or
  overwriting the cached answer.
- **Quick `/btw` chat.** In the mobile app's **Trình duyệt dịch** reader, the
  header **Hỏi AI** button (and typing `/btw …` in the lookup sheet) opens
  the same quick chat as the popup: no video or article context, the fixed
  quick-chat prompt, and only your question and that in-memory conversation
  history are sent to your configured AI provider, only when you press Send.
  The conversation stays in the screen's memory and nothing is stored; when
  `/btw` is off or no provider is configured the button only shows a hint and
  sends nothing.
- **Paragraph pronunciation.** Pressing a paragraph's speaker chip reads
  that paragraph through the same choice as lookup pronunciation above:
  only if Google TTS is enabled in Settings → Luyện tập (with a configured
  Gemini key and voice/model) is the paragraph text (captured up to
  1,000 characters) sent to Gemini's text-to-speech endpoint; with the
  toggle off, no TTS request is made at all (not even a key lookup) and
  the on-device voice reads it instead. Any AI failure also falls back
  to the on-device voice. Speech is tap-to-play/tap-to-stop only, and
  neither the audio nor the paragraph text is stored.

Publisher and Google pages have their own privacy policies; what they
receive is what any browser visit to those pages would send them.

## Mobile app — local background audio (opt-in)

On the mobile app only, **Cài đặt → Chung → Phát nền ở Xem** is
off by default. When you turn it on and watch a video in **Xem**, the app
keeps the YouTube player's audio playing while the app is in the
background or the screen is locked: iOS uses the app's audio background
mode (`AVAudioSession` playback), and Android runs a local media-playback
foreground service with an ongoing notification showing the video title
and **Mở ứng dụng** / **Dừng** actions (Android 13+ asks for notification
permission when you enable the setting). This is local playback only: no
audio or usage data is sent to RiffEcho or any third party, and no audio
is stored. The next video's list and captions are asked for while the app
is in the background too: see **Tự chuyển video** and the queue under
"Mobile app — YouTube search, channels and playlists". Turning the setting off, pausing, leaving the player,
switching to Luyện/Nghe chép or closing the app stops it; those other
modes and the default setting still stop audio in the background.

## Permissions

- **`storage`** — save settings (including the external-subtitle toggle,
  independent style, bottom position and dedicated Dịch AI provider/model/
  effort), saved videos, progress, and local caches; the optional
  SubDL/OpenSubtitles external-subtitle keys stay local, unsynced, and only in
  the background worker.
- **`sidePanel`** — show RiffEcho's main UI in Chrome's side panel. On a YouTube
  watch page you can instead dock the same panel beside the video from the
  toolbar popup (**Hiện trên trang**); only one panel runs at a time. The popup
  itself offers settings plus quick lookup and `/btw` chat.
- **`offscreen`** — run the bundled Kitten TTS runtime in a hidden extension
  document when you press the speaker and its model is already downloaded.
  Synthesis is local, sends no network request, stores nothing, and adds no
  host permission.
- **`sidepanel.html` as a web-accessible resource on `youtube.com`** — lets the
  in-page panel host load RiffEcho's own panel document as a cross-origin iframe.
  The page cannot read the iframe's contents or RiffEcho's extension storage; the
  host uses a closed shadow root and mounts only after you choose **Hiện trên
  trang**. This adds no host permission and no outbound data path.
- **`youtube.com`** — read captions and player state and show the subtitle strip.
- **`dictionaryapi.dev`** — look up English definitions for text you select.
- **`opencode.ai`** — AI translation, lookup gloss, sentence explanation,
  the comprehension quiz, `/btw` (panel or popup), Mẫu câu lessons,
  external-subtitle Dịch AI and its explicit model-list request, and the
  optional OpenCode Go usage check (key only) with your own OpenCode Go key.
- **`generativelanguage.googleapis.com`** — optional AI translation, lookup
  gloss, sentence explanation, the comprehension quiz, `/btw` (chat and voice
  input), Mẫu câu lessons, external-subtitle Dịch AI and its explicit
  model-list request, Google TTS for lookup, and live Luyện and `/btw` voice
  transcription with your own Google Gemini (AI Studio) key. Live audio and
  TTS output are not stored. Practice Check runs its word-level diff locally
  and sends nothing.
- **`api.subdl.com` / `dl.subdl.com`** — online external-subtitle search (with
  your optional SubDL key) and subtitle file downloads when you choose a SubDL
  result.
- **`*.opensubtitles.com`** — online external-subtitle search/download with
  your optional OpenSubtitles API key when you choose that source.
- **`mysubs.org`** — keyless MySubs subtitle search and file download when you
  choose a MySubs result.
- **`*.strem.io`** (`opensubtitles-v3.strem.io`, `v3-cinemeta.strem.io` and
  subtitle download shards such as `subs5.strem.io`) — keyless OpenSubtitles v3
  subtitle search, Cinemeta IMDb lookup and file download when you choose a
  result.
- **Custom OpenAI-compatible endpoint (optional)** — declared through
  `optional_host_permissions` for HTTPS hosts and local HTTP (`localhost`,
  `127.0.0.1`). RiffEcho asks for one origin when you press **Lưu endpoint**; the
  permission is not granted until you approve it, and requests go only to that
  saved origin.
- **Content script on all sites** — optional page-wide lookup and the
  extension-only external subtitle button/overlay on non-YouTube pages (the
  script is excluded from YouTube and runs in frames). On a page with an HTML5
  video it reads only the video's position/clock and frame URL (normalized for
  the saved-subtitle key) to offer subtitles — never the page title or page
  content; page-wide lookup reacts only to your text selection when enabled;
  otherwise it does not read or modify page content. Turn page-wide lookup off
  in **Settings → Chung**; turn the external-subtitle button off in the
  popover's **Cài đặt phụ đề ngoài** (main Settings → Hiển thị → Phụ đề also
  has a **Phụ đề ngoài** recovery switch).
- **No remote code.** All JavaScript is bundled in the extension package. AI
  responses are data, not code.

## Third parties

YouTube (Google), `dictionaryapi.dev`, Google Gemini, Hugging Face (Kitten TTS
model download), SubDL, OpenSubtitles, MySubs, Stremio (OpenSubtitles v3 and
Cinemeta), your configured AI provider and — in the mobile app only —
Google Search and the news publishers whose pages you open have their own
privacy policies. RiffEcho does not control them. If you use AI features,
your text and credentials are processed by that provider (OpenCode Go or Google
Gemini under your account, or the endpoint you chose) to return the result you
requested; online subtitle providers receive only the search/download requests
you trigger.

## Children

RiffEcho is not directed to children under 13 (or the minimum age in your
country). Do not use it to process children's data.

## Changes

We may update this policy when the extension changes. The "last updated" date will
change; continued use after an update means you accept the revised policy.

## Contact

Questions: <https://github.com/nam278/riffecho/issues>

## Chrome Web Store Limited Use

RiffEcho's use of data is limited to the single purpose of helping you practise
English with YouTube. RiffEcho does not sell data, use it for advertising, or
transfer it except to the service providers described above to provide the feature
you requested. RiffEcho complies with the Chrome Web Store User Data Policy,
including the Limited Use requirements.

## Tóm tắt tiếng Việt

RiffEcho không có tài khoản hay server RiffEcho. Dữ liệu học tập (settings, video
đã lưu, progress, cache, API key) nằm trên máy. RiffEcho chỉ gửi text ra ngoài khi
bạn chủ động dùng: tra từ (`dictionaryapi.dev`; nghĩa VI chạy on-device hoặc qua
AI khi bật), dịch AI, giải thích câu, quiz hiểu bài, `/btw`, hoặc phát âm Google TTS khi bật toggle và bấm loa
(OpenCode Go hoặc Google Gemini bằng key của bạn, hoặc endpoint
OpenAI-compatible bạn tự cấu hình và cấp quyền). **Máy nghe** mặc định dùng
nhận dạng trên máy của hệ thống/Chrome: audio không rời máy và gói tiếng Anh chỉ
được tải khi bạn bấm **Tải gói tiếng Anh** trong Cài đặt → Luyện tập. Bật thêm
**Dùng TinyASR** (tuỳ chọn, cả extension lẫn mobile) sẽ tải một lần hai file model
tĩnh (~35 MB) từ `raw.githubusercontent.com` về lưu trên máy (xoá được bằng
**Xoá model TinyASR**), rồi nhận dạng hoàn toàn trên máy bằng WebAssembly đi kèm
app; không gửi audio hay văn bản học. Khi bạn bật **Ưu tiên AI**, có
key Google Gemini và ghi âm trong **Luyện** hoặc nói câu hỏi `/btw` bằng nút
mic, audio được gửi trực tiếp tới Google Gemini Live để hiện chữ trong lúc nói;
RiffEcho không lưu audio hay transcript, chữ Luyện chỉ sống trong bộ nhớ panel
cho lần ghi hiện tại còn chữ `/btw` chỉ ghép vào bản nháp và không tự gửi. **Kiểm tra** ở
Luyện so chữ Máy nghe nghe được với câu đích bằng word-level diff trên máy — chỉ
là text-match, không phải điểm phát âm, không gửi đi và không lưu; hành trình game
Tây Du Ký lưu local ở `game:dictation` và `game:play`. Chat `/btw`
trong panel giữ
trong bộ nhớ panel; bản trong popup chỉ gửi câu hỏi + lịch sử chat, không kèm bối
cảnh video, giữ trong bộ nhớ popup và dừng khi đóng popup. Nút mic trong chat
nhập câu hỏi bằng giọng bằng đúng engine Máy nghe và disclosure trên, chữ chỉ vào
bản nháp, không tự gửi, không lưu. Nút **Tạo context
luyện nói** chỉ gửi khi bạn bấm: trong panel gửi tiêu đề, kênh, link và trích
phụ đề của video dù đang chọn ngữ cảnh nào; ở popup và khi không có video thì
gửi một tình huống có sẵn. **Mẫu câu** chỉ gửi khi
bạn bấm **Tạo bài học**, **Thêm câu**, **Tạo lại** hoặc **Thử lại**: tên video,
kênh và tối đa 12.000 ký tự phụ đề, riêng **Thêm câu** kèm câu và mẫu ngữ pháp
bài đã có ở phần đó, tới provider AI chọn cho Mẫu câu (có thể khác provider
dịch). **Quiz hiểu bài** chỉ gửi tối đa 5 câu tiếng Anh bạn vừa xem trong Xem
khi bạn bấm **Hỏi tôi 3 câu** / **Hỏi bộ khác** tới provider AI đã cấu hình; câu
hỏi trả về được chấm trên máy (chỉ đếm số đúng), không lưu, không gửi tiêu đề,
kênh, bản dịch hay lịch sử. **Giải thích câu** chỉ gửi đúng cụm/câu đã chọn tới
AI khi bạn bấm **Giải thích câu này** / **Giải thích khác**; mức tự khai A1–C2
(nếu có) chỉ là chỉ dẫn trong prompt, **Giải thích khác** không ghi đè câu trả
lời đã cache. Bài học chỉ lưu trên máy (tối đa 50 video, mobile 100; không hết hạn;
xoá bằng **Xoá bài học** hoặc khi xoá video, kể cả khi app bỏ video đã lưu
lâu không mở nhất để lấy chỗ, **Xoá cache AI** không xoá).
**Chép prompt cho AI khác** không gửi gì. **Phụ đề ngoài** (chỉ extension, trang
không phải YouTube): mở popover **Phụ đề** hay xem **Cài đặt phụ đề ngoài** không
gửi gì và không đọc tiêu đề trang; chỉ khi bạn bấm **Tìm** (ô bắt đầu trống) hoặc
chọn kết quả thì tên phim bạn nhập + lọc ngôn ngữ mới tới SubDL, OpenSubtitles,
MySubs, OpenSubtitles v3 và Cinemeta (dò IMDb), rồi tải file từ host nguồn; file
trong máy không bao giờ bị gửi lên. **Dịch AI** cho dòng phụ mặc định tắt mỗi lần
mở trang và không lưu; khi bật, chỉ câu đang hiện + tối đa 3 câu kế (kèm câu liền
trước/sau làm ngữ cảnh, không gửi metadata trang hay cả file) tới provider/model/
effort chọn riêng trong popover; câu dịch lưu trong cache `ai-answer` dùng chung
và xoá bằng **Xoá cache AI**; nút **Tải danh sách model** mới xin catalog model,
key vẫn ở background. Phụ đề đã chọn (Chính/Phụ) cùng cả hai offset lưu local theo
URL trang đã chuẩn hoá trong IndexedDB `riffecho-external-subtitle` (tối đa 20
trang, 10.000 cue, 5 MB/trang, 25 MB tổng; xoá từng trang hoặc bằng **Xoá phụ đề
đã lưu** trong popover). Không analytics, không
quảng cáo, không bán dữ liệu. Tra từ toàn trang bật mặc định và có thể tắt trong
**Cài đặt → Chung**. Trên app mobile, tìm YouTube ở Home gửi từ khoá và
kênh (mã kênh hoặc `@handle`) hay playlist (mã playlist) bạn mở tới YouTube, khi
bạn bấm; nút video trước, video kế và danh sách dưới video trong Player cũng
đọc playlist hoặc kênh đó khi bạn bấm; riêng **Tự chuyển video** (mặc định tắt), khi bật, lúc hết video ở Xem
app tự hỏi YouTube danh sách playlist hoặc kênh và phụ đề video kế tiếp (kèm mã
video đang xem nếu chưa biết kênh của nó; sau hàng chờ thì là video xem trước
hàng chờ). Video bạn **Thêm vào hàng chờ** (chỉ giữ khi app đang mở, lúc thêm
không gửi gì) thì hết video ở Xem app tự tải video kế trong hàng (phụ đề theo mã
video), cả khi công tắc tắt. Kết quả chỉ nằm trong bộ nhớ app. Playlist đang học được nhớ trên
máy (mã, tên, kênh, số video, video đang học, lần mở cuối; tối đa 10, không lưu
danh sách video) và xoá được. Trên app mobile, tính năng **Trình duyệt dịch**
chỉ có ở mobile: từ khoá bạn gõ tải trang kết quả Google trong WebView của app
(không gọi API tìm kiếm nào), trang báo tải từ nhà xuất bản trong WebView khi
bạn mở (ẩn quảng cáo chỉ là `display:none` sau khi tải, không chặn request),
đoạn bạn bấm **Dịch** chỉ gửi tới AI đã cấu hình khi nguồn hiệu lực là AI theo
rule 11, cụm bạn bôi chọn hoặc đoạn bạn bấm nút **Giải thích** chỉ gửi tới AI khi AI đã cấu hình, quick chat **Hỏi AI** ở header (và `/btw …` gõ trong ô tra từ) chỉ gửi câu hỏi + lịch sử chat trong phiên (không kèm video/bài) tới AI khi bạn bấm gửi, và
đoạn bạn bấm loa chỉ gửi tới Gemini TTS khi đã bật Google TTS trong Cài đặt → Luyện tập
(tắt thì giọng trên máy đọc, không gửi gì). Trên mobile, mã dòng đã ghim trên
trang Học (`mobile:pins`) lưu trên máy, bỏ ghim/xoá dòng thì mất và **Xoá toàn
bộ dữ liệu** xoá sạch. Lịch sử đọc (tiêu đề, URL, nguồn,
thời điểm mở; tối đa 30) lưu trên máy, xoá được từng mục/toàn bộ; không lưu
toàn văn bài, bản dịch hay audio. Trên mobile, tùy chọn **Phát nền ở Xem**
(mặc định tắt) chỉ giữ audio local qua audio session iOS hoặc foreground
service + thông báo Android (xin quyền thông báo khi bật); không gửi dữ liệu đi
và không lưu audio. Danh sách và phụ đề của video kế được hỏi YouTube cả khi app ở nền: xem
**Tự chuyển video** và hàng chờ.
