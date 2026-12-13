# RiffEcho Privacy Policy

**Last updated:** 10 December 2026

RiffEcho is a Chrome extension for practising English with YouTube videos. There is
no RiffEcho account and no RiffEcho server. This policy explains what data
RiffEcho handles, where it goes, and the choices you have.

## In short

- Learning data stays on your device.
- RiffEcho sends text off your device only for the features you choose: word
  lookup, AI translation, `/btw` chat (in the panel or the popup), and optional
  Google pronunciation for lookup.
- If you turn on **Ưu tiên AI** for **Máy nghe** and record a Luyện take,
  microphone audio streams to Google Gemini while you record so the words can
  appear. With the default on-device engine, audio stays on your machine. It is
  not stored in either case.
- No analytics, no advertising, and no sale of data.
- RiffEcho does not read or change page content except to show its own UI and to
  read the text you select for lookup.

## Data stored on your device

RiffEcho uses `chrome.storage.local` (and `localStorage` for the theme mirror) to store:

- settings such as practice mode, translation source, lookup toggles, subtitle
  placement and style, visual skin and theme, and the optional TTS/live audio
  choices (TTS on/off, voice, TTS model, whether **Máy nghe** prefers Google
  Gemini over the on-device engine, and the Gemini live model);
- saved videos, progress, riff status, and loop marks;
- cached transcripts (up to 7 days) and the current video/transcript state used by
  the open panel;
- your own AI credentials, if you add them, in the extension's trusted local
  storage: the OpenCode Go or Google Gemini API key and, for a custom
  OpenAI-compatible endpoint, its Base URL and optional API key;
- AI translation cache (up to 30 days, capped at 50 videos and 2,000 entries per
  video);
- the local Tây Du Ký game profile (`game:dictation`): level, XP, streak,
  journey progress, opened ngộ lines and scripture pages, shared by Dictation
  and Practice.

Dictation sessions stay in the panel's memory. Practice takes, live transcripts,
Check diffs and attempts also stay in panel memory; they are not written to
storage. The game profile is the only game-related record saved locally. Panel `/btw` conversations stay in
panel memory and popup `/btw` conversations stay in popup memory; neither is
written to storage, and closing the popup aborts its request. You can delete saved
videos/progress in the extension, clear the AI cache in Settings, remove the API
key, or uninstall the extension to remove its local data.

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
  is enabled by default and can be turned off in **Settings → Thiết lập chung**.
  Lookup results are cached in the page/panel/popup session only.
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
- **`/btw` chat (optional).** In the panel, when enabled and configured, your
  question, the context you choose (current sentence or full transcript,
  truncated), and an optional custom system prompt are sent to the configured AI
  provider (OpenCode Go, Google Gemini or your custom endpoint). The popup
  variant sends only your question and its popup conversation history, with no
  video context and the fixed quick-chat prompt. Panel conversations stay in
  panel memory; popup conversations stay in popup memory and are aborted when
  the popup closes. Neither is stored.
- **Live Luyện transcription — Máy nghe (optional).** By default the transcript
  uses Chrome's on-device speech recognition: audio never leaves your machine,
  and RiffEcho asks Chrome to download the English pack only when you press
  **Tải gói tiếng Anh** in Settings → Nói. If you turn on **Ưu tiên AI** and a
  Google Gemini key is configured, the microphone audio for that take is
  streamed to `generativelanguage.googleapis.com` (Gemini Live API) so the text
  can appear while you speak. The extension asks its background worker for a
  short-lived access token; the token request carries only model/session
  configuration, never your audio, transcript, or other learner content. The
  Gemini key stays in trusted local storage and is not placed in the WebSocket
  URL. RiffEcho stores neither the audio nor the transcript; the text lives in
  panel memory for the current recording only and is cleared on a new take,
  sentence/video change, or panel close. If the on-device pack or Gemini key is
  missing, or the connection fails, audio is not uploaded and the local
  recording still works.
- **Lookup pronunciation (optional).** Google TTS is off by default. When you
  enable it, select a voice/model, configure Google Gemini and press the speaker
  button in a lookup card, the selected lookup text is sent to Gemini's native
  text-to-speech endpoint to return audio. If the toggle is off, the key is
  missing, or the request fails, RiffEcho uses the browser's on-device speech
  synthesis instead. Lookup itself never waits for TTS.
- **Practice Check.** Pressing **Kiểm tra** in Practice compares the settled
  transcript with the target sentence using the same local word-level diff as
  Dictation. This is a text match of what the speech engine heard, not a
  pronunciation score; the diff is computed on your device and is not sent to
  RiffEcho or any AI provider.
- **On-device translation and speech.** Translation through Chrome's Translator API
  and pronunciation through the browser's speech synthesis stay on your device,
  subject to Chrome's implementation. YouTube translation reuses YouTube's caption
  track.

RiffEcho does not use analytics, telemetry, or advertising. RiffEcho does not sell
data, use it for creditworthiness or lending, or allow humans to read it except as
needed for security, legal compliance, or with your consent.

## Permissions

- **`storage`** — save settings, saved videos, progress, and local caches.
- **`sidePanel`** — show RiffEcho's main UI in Chrome's side panel. On a YouTube
  watch page you can instead dock the same panel beside the video from the
  toolbar popup (**Hiện trên trang**); only one panel runs at a time. The popup
  itself offers settings plus quick lookup and `/btw` chat.
- **`sidepanel.html` as a web-accessible resource on `youtube.com`** — lets the
  in-page panel host load RiffEcho's own panel document as a cross-origin iframe.
  The page cannot read the iframe's contents or RiffEcho's extension storage; the
  host uses a closed shadow root and mounts only after you choose **Hiện trên
  trang**. This adds no host permission and no outbound data path.
- **`youtube.com`** — read captions and player state and show the subtitle strip.
- **`dictionaryapi.dev`** — look up English definitions for text you select.
- **`opencode.ai`** — AI translation, lookup gloss and `/btw` (panel or popup)
  with your own OpenCode Go key.
- **`generativelanguage.googleapis.com`** — optional AI translation, lookup
  gloss, `/btw`, Google TTS for lookup, and live Luyện transcription with your
  own Google Gemini (AI Studio) key. Live audio and TTS output are not stored.
- **Custom OpenAI-compatible endpoint (optional)** — declared through
  `optional_host_permissions` for HTTPS hosts and local HTTP (`localhost`,
  `127.0.0.1`). RiffEcho asks for one origin when you press **Lưu endpoint**; the
  permission is not granted until you approve it, and requests go only to that
  saved origin.
- **Content script on all sites** — optional page-wide lookup. It reacts only to
  your text selection when the feature is enabled and does not read or modify page
  content otherwise. Turn it off in **Settings → Thiết lập chung**.
- **No remote code.** All JavaScript is bundled in the extension package. AI
  responses are data, not code.

## Third parties

YouTube (Google), `dictionaryapi.dev`, Google Gemini, and your configured AI
provider have their own privacy policies. RiffEcho does not control them. If you use AI features,
your text and credentials are processed by that provider (OpenCode Go or Google
Gemini under your account, or the endpoint you chose) to return the result you
requested.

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
AI khi bật), dịch AI, `/btw`, hoặc phát âm Google TTS khi bật toggle và bấm loa
(OpenCode Go hoặc Google Gemini bằng key của bạn, hoặc endpoint
OpenAI-compatible bạn tự cấu hình và cấp quyền). **Máy nghe** mặc định dùng
Chrome nhận dạng trên máy: audio không rời máy và gói tiếng Anh chỉ được tải khi
bạn bấm **Tải gói tiếng Anh** trong Cài đặt → Nói. Khi bạn bật **Ưu tiên AI**, có
key Google Gemini và ghi âm trong **Luyện**, audio của take được gửi trực tiếp
tới Google Gemini Live để hiện chữ trong lúc nói; RiffEcho không lưu audio hay
transcript, chữ chỉ sống trong bộ nhớ panel cho lần ghi hiện tại. **Kiểm tra** ở
Luyện so chữ Máy nghe nghe được với câu đích bằng word-level diff trên máy — chỉ
là text-match, không phải điểm phát âm, không gửi đi và không lưu; hành trình game
Tây Du Ký lưu local ở `game:dictation`. Chat `/btw`
trong panel giữ
trong bộ nhớ panel; bản trong popup chỉ gửi câu hỏi + lịch sử chat, không kèm bối
cảnh video, giữ trong bộ nhớ popup và dừng khi đóng popup. Không analytics, không
quảng cáo, không bán dữ liệu. Tra từ toàn trang bật mặc định và có thể tắt trong
**Cài đặt → Thiết lập chung**.
