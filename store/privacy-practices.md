# Chrome Web Store — RiffEcho privacy practices answers

Use these answers in **Developer Dashboard → Privacy practices**. Paste the text
inside each block as **plain text**; do not paste Markdown tables into the
1,000-character fields. They match `store/privacy-policy.md` and the 1.50.0
manifest/code.

## Single purpose

```text
RiffEcho helps people practise English with YouTube videos: captions become short speaking riffs; repeat-after (live transcription — Chrome/OS on-device by default, optional TinyASR or Gemini) with a text-match Check; watch with an on-device-graded 3-question quiz; dictation; bilingual subtitles; on-tap Mẫu câu lessons from the captions; lookup and AI sentence explanation; optional Google/Kitten pronunciation, AI translation and /btw chat (typed or spoken with the same Máy nghe engines); and, in the extension only, external subtitles on other HTML5 video pages (local file, online search, saved per-page tracks and offsets, popover settings, AI translation). The local Tây Du Ký game just presents the practice diffs. Subtitle styling, page-wide lookup, the toolbar popup and the optional in-page panel are part of that same experience.
```

## Permission justifications

### `storage`

```text
Saves settings, saved videos, progress, riff status, loop marks, transcript cache, Mẫu câu lessons, external-subtitle toggle, style, bottom position and Dịch AI provider/model/effort, the optional BYOK API keys (AI, SubDL, OpenSubtitles) and custom AI Base URL in chrome.storage.local (local only, no sync). TinyASR and Kitten TTS models and saved external subtitles + offsets (per page) stay in the browser's local IndexedDB, not chrome.storage. No RiffEcho account or remote copy.
```

### `sidePanel`

```text
RiffEcho's full learning UI runs in Chrome's side panel or, on a YouTube watch page, in the in-page panel docked beside the video. The toolbar action opens a Settings popup whose "Mở side panel" and "Hiện trên trang" buttons open the chosen surface. The popup also offers quick lookup and /btw chat without video context. The in-page panel is RiffEcho's own cross-origin iframe inside a closed shadow root; it mounts only after the learner chooses "Hiện trên trang" and adds no host permission or outbound path.
```

### `offscreen`

```text
Runs RiffEcho's bundled on-device Kitten TTS engine in a hidden extension document only when the learner presses the speaker button and the model is already downloaded. Synthesis is local (no network request), stores nothing, adds no host permission or remote code, and serves the same pronunciation feature as optional Google TTS.
```

### Host permission justification

Paste this as plain text. It is **999/1,000 characters**.

```text
youtube.com — captions/player/metadata for riffs/subtitle strip; in-page panel; lookup.
dictionaryapi.dev — English definitions (lookup).
opencode.ai — AI translation/gloss/explanation/quiz/btw/Mẫu câu, external-subtitle Dịch AI/model list, usage check.
generativelanguage.googleapis.com — same AI incl. external-subtitle Dịch AI/model list, Google TTS, live transcription.
api.subdl.com, dl.subdl.com — external subtitle search (optional key)/download on tap.
*.opensubtitles.com — external subtitle search/download (optional key) on tap.
mysubs.org — keyless external subtitle search/download on tap.
*.strem.io — keyless OpenSubtitles v3/Cinemeta search, IMDb lookup and download on tap.
optional_host_permissions (https://*/*, localhost, 127.0.0.1) — custom AI endpoint/TinyASR click-only.
huggingface.co — Kitten TTS download (click only, no host permission).
Content script on <all_urls> — page-wide lookup (selection only) + external subtitle button/overlay (non-YouTube; no page-title read).
```

RiffEcho requests no `tabs`, `webRequest`, `cookies`, `history`, `bookmarks`,
`downloads` or remote-code permissions.

## Remote code

Select **No**.

```text
No. All JavaScript is bundled in the extension package. AI responses are data, not code; RiffEcho never evaluates remote code. The optional TinyASR and Kitten TTS speech engines run bundled WebAssembly/JavaScript; their downloaded model files are static data, not executable code.
```

## Data usage

Select **Yes — the extension collects user data**, then tick exactly these
categories:

### Authentication information — Yes

```text
Optional OpenCode Go, Google Gemini, SubDL or OpenSubtitles API keys and optional key for a custom OpenAI-compatible endpoint. Stored locally, unsynced and never logged; AI keys go only to the configured provider origin, SubDL/OpenSubtitles keys only to their own provider on a subtitle search/download.
```

### Personal communications — Yes

```text
Optional /btw questions and, in the panel, the video context the learner chooses. The popup variant sends only the question and its in-popup history. The "Tạo context luyện nói" button sends, on press, the video title, channel, link and transcript excerpts, or a built-in everyday situation when the chat has no video. When the learner turns on Ưu tiên AI and records Luyện or speaks a /btw question with the mic button, that microphone audio streams to Gemini Live for the current take or voice run only; with the default on-device engine or the optional TinyASR on-device engine, audio stays on the machine. Spoken /btw text is added to the chat draft only and is not sent until the learner presses Send; no audio or transcript is stored. The token request contains no learner content. Practice Check compares the settled transcript with the target on the device; the diff is transient and never stored. Chat is kept in memory at most 12 turns; never persisted.
```

### User activity — Yes

```text
Practice progress, riff status, loop marks, saved videos and the local game profile and play state (`game:dictation`, `game:play`) stored in Chrome storage. Attempts and check results otherwise stay in panel memory. Not transmitted.
```

### Website content — Yes

```text
YouTube captions/transcript; current sentence; prior/next sentence as context; ≤3 upcoming sentences for prefetched AI translation; ≤5 viewed sentences on a quiz tap; lookup text (Google TTS only when enabled and speaker pressed; Kitten/OS voices local); selected phrase/tapped reader paragraph on "Giải thích câu này"; panel /btw chosen video context; video title, channel, link and transcript excerpts on "Tạo context luyện nói"; Mẫu câu tap: video title, channel, ≤12,000 caption characters (+ existing lesson lines for "Thêm câu") — sent to the chosen AI provider. External subtitles (extension only): on "Tìm"/result choice, typed movie title + language filter go to SubDL, OpenSubtitles, MySubs, OpenSubtitles v3 and Cinemeta (IMDb lookup), then chosen file downloads from it; with Dịch AI on, active cue + ≤3 next cues (neighbour context, each cue/context ≤2,000 chars, no page metadata) go to the dedicated provider; model list only on "Tải danh sách model"; local files never uploaded; saved subtitles/offsets local.
```

Leave these **unticked**:

- Personally identifiable information
- Health information
- Financial and payment information
- Location
- Web history

## Data use certifications

Tick all three:

- RiffEcho does **not** sell or rent user data, or transfer it to third parties
  outside approved use cases.
- RiffEcho does **not** use or transfer user data for purposes unrelated to its
  single purpose.
- RiffEcho does **not** use or transfer user data to determine creditworthiness
  or for lending purposes.

RiffEcho also uses no analytics or telemetry, and allows no humans to read user
data except for support the learner asks for or security/legal compliance.

Data reaches third parties only to provide the feature the learner requested:
YouTube (captions/player), `dictionaryapi.dev` (definitions), the configured
AI provider (OpenCode Go, Google Gemini, or the custom OpenAI-compatible endpoint
the learner saved) for optional AI translation, lookup gloss, sentence
explanation, the three-question comprehension quiz (up to five viewed caption
sentences per tap; graded on device), `/btw` (panel or popup), Mẫu câu lessons
(their provider is chosen separately and may differ from the translation one),
Google TTS, and Gemini live Luyện and `/btw` voice transcription when Ưu tiên AI
is on, plus the external-subtitle Dịch AI cue text and explicit model-list
request when used; SubDL, OpenSubtitles, MySubs, OpenSubtitles v3 and Cinemeta
for online external-subtitle search/download when the learner presses **Tìm** or
chooses a result (extension only); `raw.githubusercontent.com`
(static TinyASR model files, no learner content) when the learner enables or
downloads the optional TinyASR engine; and `huggingface.co` (static Kitten TTS
model files, no learner content) when the learner presses **Tải model Kitten**.
Each has its own privacy policy.

## Privacy policy URL

```text
https://nam278.github.io/riffecho/store/privacy-policy.html
```

`store/privacy-policy.html` is the public page; `store/privacy-policy.md` is the
source. The Markdown fallback is
<https://github.com/nam278/riffecho/blob/main/store/privacy-policy.md>.

## Support and homepage URLs

```text
Support: https://github.com/nam278/riffecho/issues
Homepage: https://github.com/nam278/riffecho
```

## Reviewer instructions

1. Install RiffEcho and open <https://www.youtube.com/watch?v=pPt-u983hPU> (Learn
   English with AVENGERS: Endgame, with English captions). Click the RiffEcho
   toolbar icon. The popup shows the same four settings tabs and a quick lookup
   field. Choose **Mở side
   panel** for Chrome's side panel, or **Hiện trên trang** to dock the same panel
   beside the video; the in-page panel can be resized from its left edge and
   closed with its × button.
2. Try **Xem** (watch; its **Quiz** button sends up to 5 viewed sentences and
   grades on device), **Luyện** (repeat-after), **Nghe chép** (dictation) and,
   with a configured provider, **Mẫu câu** (a lesson of phrases and grammar)
   in either surface. Selecting a phrase offers **Giải thích câu này** only
   when AI is configured. In Luyện, record one take and press **Kiểm tra** to see
   the word-level text-match diff; it is not a pronunciation score, and the
   diff is not stored. For recording, click **Ghi âm**; Chrome asks for
   microphone permission from the extension's own page. Audio stays on the
   device by default: Chrome's on-device recognition needs the English pack,
   which the reviewer can download from Settings → Luyện tập only by pressing **Tải
   gói tiếng Anh**. The optional **Dùng TinyASR** engine downloads two static
   model files (about 35 MB) from GitHub's raw host only from its toggle or
   download button, verifies them, caches them in IndexedDB and recognises on
   the device; **Xoá model TinyASR** removes them. If the reviewer turns on
   **Ưu tiên AI** and configures a Gemini key, a Luyện take or a spoken /btw
   question streams its audio to Gemini Live for that take/voice run only, and
   the transcript is not stored. The mic button in /btw (panel, in-page, popup
   and mobile Player/Home) uses the same Máy nghe engine and disclosure; spoken
   text goes into the draft only and is not sent until Send. If YouTube's
   Permissions-Policy blocks the mic in the in-page panel, RiffEcho offers
   **Ghi trong side panel Chrome** instead.
3. Select a word in the transcript, the page subtitle row, or type it in the
   popup lookup field to open the lookup card. Lookup is on by default and can
   be disabled in **Cài đặt → Chung**. Google pronunciation is off by
   default; without it the card uses on-device speech synthesis. Settings →
   Luyện tập also offers the optional on-device **Kitten TTS** model: download
   its seven static files (about 29 MB) from Hugging Face only from that button,
   pick one of its ten voices, press the speaker (synthesis stays local, inside
   the extension's offscreen document, with no network request), and remove it
   with **Xoá model Kitten**.
4. AI translation, sentence explanation, the comprehension quiz, `/btw` chat,
   Mẫu câu lessons, Google TTS and Gemini live transcription require a configured provider: a reviewer
   OpenCode Go or Google Gemini API key, or any
   OpenAI-compatible endpoint (Base URL + Model ID, key optional); they are not
   needed to verify the core learning features. On-device **Máy nghe** works
   without a key once the English pack is installed. The popup `/btw` variant
   never attaches video context. Without a provider, Mẫu câu still offers **Chép
   prompt cho AI khác**, which is built on the device and sends nothing.
   On-device translation inside the in-page panel is available when the browser
   supports the Translator API. The optional TinyASR and Kitten TTS engines work
   without a key once their models are downloaded in Settings → Luyện tập; model
   files carry Apache-2.0 (TinyASR, Kitten TTS) and MIT (Silero VAD, ONNX
   Runtime) notices bundled with the app. The
   /btw mic button works with the same engine choices; in the popup, if the
   microphone permission has not been granted yet, it points the learner to the
   side panel to grant it.
5. No account, login, payment or invite code is required. The default visual
   skin is Sổ tay; the five skins and four tabs (Chung, Hiển thị, Luyện tập, AI) live under **Cài đặt**.
6. External subtitles (extension only): open any non-YouTube page with an
   HTML5 video, hover the video to show the **Phụ đề** button, click it, pick a
   local `.srt`/`.vtt`/`.zip` file or type a movie title and press **Tìm** in the
   popover (MySubs and OpenSubtitles v3 work without any key; optional
   SubDL/OpenSubtitles keys and the style/bottom/clear controls live in the
   popover's gear **Cài đặt phụ đề ngoài**; main Settings has only a **Phụ đề
   ngoài** recovery switch). Opening the popover sends no request; only **Tìm**
   and choosing a result do. Saved subtitles and both offsets stay local in the
   extension's IndexedDB and clear per page in the popover or for all pages
   with **Xoá phụ đề đã lưu**.

## Mobile app (iOS/Android) — separate declarations, not Chrome answers

Everything above is for the **Chrome extension** only; do not paste the
blocks below into the Chrome dashboard fields or change the ticked
categories above for them. The mobile app is declared separately (Apple
App Store / Google Play) under the same public policy
(`store/privacy-policy.md`, section "Mobile app — reading"). The mobile-only
feature is **Trình duyệt dịch** (tab label **Trình duyệt**, #217–#227): the
extension has no equivalent and none of these paths exist in the extension.
**Mẫu câu** is in both apps and sends the same data on the same taps, to the
provider chosen for it; mobile keeps up to 100 lessons on the device and adds
no permission.
Mobile also has an opt-in **Phát nền ở Xem** setting (default off, mobile
spec §8.8) using iOS `UIBackgroundModes: audio` + `AVAudioSession` playback
and an Android `mediaPlayback` foreground service + ongoing notification
(`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `WAKE_LOCK`, and
`POST_NOTIFICATIONS` requested on Android 13+ only when the setting is
turned on). It only keeps the local YouTube player audio running in Xem; no
data is collected or transmitted by it. The next video's list and captions are
asked for while the app is in the background too: see **Tự chuyển video** and
the queue below.

Mobile Home also searches YouTube (InnerTube over the native HTTP bridge): the
keywords the learner submits, and the channel (channel id or `@handle`) or
playlist (playlist id) they open, from a result, a pasted link or a saved
playlist row, with its next pages, are sent to YouTube on their tap. The
Học-page pins (video/playlist ids in `mobile:pins`) stay on the device and are
cleared by unpinning, deleting the row or Xoá toàn bộ dữ liệu. With the
opt-in **Tự chuyển video** setting (default off) the app also asks by itself, at
the end of a video in Xem, for that playlist's or channel's list, the next
video's captions and, if it does not know the current video's channel, that
video's player reply; off, no list is read by itself. Videos the learner queued
with **Thêm vào hàng chờ** (app-session memory only; queueing sends nothing)
play first, and after them the list is that of the video watched before them;
the next queued video (captions, player reply) is loaded by itself at the end of
a video in Xem, also while the setting is off. Previous, next and the list under
the video read the open playlist or channel on the learner's tap. Thumbnails
and channel avatars load from YouTube's image servers. Results are memory-only;
no search history is stored. A video the learner opens is kept in **Gần đây** on
the device until deleted (up to 100 videos / 30 MB, the oldest removed first;
the kept videos are listed in pages of ten, **Tiếp tục học** on top). A video studied only inside a playlist has no
row of its own: deleting the playlist row keeps it, **Xoá toàn bộ dữ liệu**
removes it, and so does the limit. A studied playlist is kept on the device as one
entry (id, title, channel, video count, current video with its title, thumbnail
address and place, last opened; at most 10, never its video list).

Ready-to-paste declaration text for the mobile stores:

```text
Single purpose (mobile): practise English reading with real news inside the app, alongside the YouTube video drills. The Trình duyệt dịch tab opens an address or a Google search-results page in an in-app WebView, shows the publisher's original page, and adds per-paragraph translation, tap/selection word lookup, optional AI sentence explanation and tap-to-play paragraph pronunciation on that page. A local reading history (title, URL, source hostname, time opened; at most 30 entries) is stored only on the device and can be deleted per entry or in full. No RiffEcho account, no RiffEcho server, no analytics.
```

```text
Website content sent off the device (mobile reading only, all user-initiated): (1) a typed search keyword loads a google.com/search page inside the app's WebView — no search API is called and there is no search key; (2) an opened article page (including its embedded resources) loads from the publisher inside the app's WebView — cosmetic ad hiding only hides matched containers with display:none after load and does not block requests; (3) a tapped paragraph is sent to the learner's configured AI provider only when the effective translation source is AI (explicit AI source, or Auto + Ưu tiên AI) and a provider is configured — otherwise nothing is sent; finished paragraph translations are cached locally (reading-session memory plus the bounded AI cache: up to 90 days on mobile, capped at 2,000 answers, cleared by Xoá cache AI); (4) a selected phrase (up to 500 characters) or a tapped reader paragraph (captured at install, up to 1,000 characters) is sent to the configured AI provider only when the learner taps "Giải thích câu này" with AI configured — exactly that text, with the answer cached locally for reuse under the same bounded AI cache (up to 90 days on mobile, 2,000 answers; up to 30 days, 500 answers on the extension) and cleared by Xoá cache AI; (5) a tapped paragraph is sent to Gemini text-to-speech only while the learner's Google TTS toggle is on — off means zero TTS network calls and the on-device voice is used; no audio is stored. Word lookup on reading pages reuses the app's existing lookup declaration (dictionaryapi.dev plus AI gloss only when the effective source is AI).
```

```text
Local-only mobile reading data: reading-history metadata (title, final URL, source hostname, opened-at time; max 30) in on-device app storage. No article full text and no audio are persisted; finished paragraph translations and explanation answers live only in the bounded AI answer cache described above (up to 90 days on mobile, at most 2,000 answers, cleared by Xoá cache AI). Deleting the history entries (or Xoá toàn bộ dữ liệu in Settings) removes them.
```

```text
Optional TinyASR on-device speech model (mobile and extension): when the learner turns on Dùng TinyASR or presses its download button in Settings → Luyện tập, the app downloads two static model files (about 35 MB) from raw.githubusercontent.com at a pinned commit. The request sends no audio, transcript, or other learner content (standard connection metadata such as IP address and user agent reaches GitHub). Files are verified by SHA-256 and cached in the app's local IndexedDB store; Xoá model TinyASR removes them. Speech recognition then runs locally in bundled WebAssembly; no audio is uploaded and no audio or transcript is stored. The /btw mic button uses the same speech-engine choices: with the default on-device engine or TinyASR, audio stays on the device; only with Ưu tiên AI on and a Gemini key configured does a /btw voice run stream audio to Gemini Live (for that run only), and the spoken words go into the chat draft only — nothing is sent until Send. No /btw audio or transcript is stored.
```
