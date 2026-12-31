# Chrome Web Store — RiffEcho privacy practices answers

Use these answers in **Developer Dashboard → Privacy practices**. Paste the text
inside each block as **plain text**; do not paste Markdown tables into the
1,000-character fields. They match `store/privacy-policy.md` and the 1.44.2
manifest/code.

## Single purpose

```text
RiffEcho helps people practise English with YouTube videos: it turns captions into short speaking riffs, supports repeat-after (with live transcription — Chrome on-device by default, optional Gemini) including an on-demand text-match Check against the target, watch and dictation practice, shows a bilingual subtitle strip, makes on tap an AI lesson of phrases and grammar from the captions (Mẫu câu), looks up selected words, and offers optional Google pronunciation, AI translation and /btw chat. The local Tây Du Ký game layer is presentation only over the practice diffs. Subtitle styling, page-wide lookup, the compact toolbar popup (settings plus quick lookup/chat) and the optional in-page panel (the same learning UI docked beside the video) are part of that same learning experience, not separate purposes.
```

## Permission justifications

### `storage`

```text
Saves settings, saved videos, progress, riff status, loop marks, transcript cache, Mẫu câu lessons, the optional BYOK API key and the custom AI Base URL in chrome.storage.local. No cloud sync, no RiffEcho account, no remote copy.
```

### `sidePanel`

```text
RiffEcho's full learning UI runs in Chrome's side panel or, on a YouTube watch page, in the in-page panel docked beside the video. The toolbar action opens a Settings popup whose "Mở side panel" and "Hiện trên trang" buttons open the chosen surface. The popup also offers quick lookup and /btw chat without video context. The in-page panel is RiffEcho's own cross-origin iframe inside a closed shadow root; it mounts only after the learner chooses "Hiện trên trang" and adds no host permission or outbound path.
```

### Host permission justification

Paste this as plain text. It is **998/1,000 characters**.

```text
youtube.com — reads the current video's captions, player state and metadata to build riffs and the read-only subtitle strip; hosts the optional in-page panel (RiffEcho's own panel iframe); supports page-wide lookup on YouTube.

dictionaryapi.dev — fetches English definitions/phonetics only for looked-up text.

opencode.ai — optional AI translation, lookup gloss, explanation, /btw chat, Mẫu câu lessons and key-only usage check with the learner's OpenCode Go key.

generativelanguage.googleapis.com — optional AI translation, lookup gloss, explanation, /btw, Mẫu câu lessons, Google TTS for lookup, and live Luyện transcription (Ưu tiên AI on), with the learner's Google Gemini key.

optional_host_permissions (https://*/*, localhost, 127.0.0.1) — only for a custom OpenAI-compatible endpoint. Requested only when the learner presses "Lưu endpoint".

Content script on <all_urls> — page-wide lookup only reacts to a text selection while enabled; it does not read or change page content otherwise.
```

RiffEcho requests no `tabs`, `webRequest`, `cookies`, `history`, `bookmarks`,
`downloads` or remote-code permissions.

## Remote code

Select **No**.

```text
No. All JavaScript is bundled in the extension package. AI responses are data, not code; RiffEcho never evaluates remote code.
```

## Data usage

Select **Yes — the extension collects user data**, then tick exactly these
categories:

### Authentication information — Yes

```text
Optional OpenCode Go or Google Gemini API key and optional key for a custom OpenAI-compatible endpoint. Stored locally, sent only to the configured provider origin, never logged or sent to RiffEcho.
```

### Personal communications — Yes

```text
Optional /btw questions and, in the panel, the video context the learner chooses. The popup variant sends only the question and its in-popup history. The "Tạo context luyện nói" button sends, on press, the video title, channel, link and transcript excerpts, or a built-in everyday situation when the chat has no video. When the learner turns on Ưu tiên AI and records Luyện, that take's microphone audio streams to Gemini Live for the current take only; with the default on-device engine, audio stays on the machine. The token request contains no learner content, and RiffEcho stores neither the audio nor the transcript. Practice Check compares the settled transcript with the target on the device; the diff is transient and never stored. Chat is kept in memory at most 12 turns; never persisted.
```

### User activity — Yes

```text
Practice progress, riff status, loop marks, saved videos and the local game profile and play state (`game:dictation`, `game:play`) stored in Chrome storage. Attempts and check results otherwise stay in panel memory. Not transmitted.
```

### Website content — Yes

```text
YouTube captions/transcript, the current sentence, the preceding sentence as AI context, up to 3 upcoming sentences for prefetched AI translation, text selected for lookup (including Google TTS text only when enabled and the speaker is pressed), the selected phrase or tapped reader paragraph when the learner taps "Giải thích câu này" (AI configured), (panel /btw only) the chosen video context, or the video title, channel, link and transcript excerpts when the learner presses "Tạo context luyện nói", and, on a Mẫu câu tap ("Tạo bài học", "Thêm câu", "Tạo lại", "Thử lại"), the video title, channel and up to 12,000 caption characters, plus for "Thêm câu" the lesson's lines from that part, to the AI provider chosen for Mẫu câu (may differ from translation). Lessons stay on the device (50 videos, no expiry). Sent only to the service the learner chose for that feature. The Practice Check diff itself is computed locally and is not sent anywhere.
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
YouTube (captions/player), `dictionaryapi.dev` (definitions), and the configured
AI provider (OpenCode Go, Google Gemini, or the custom OpenAI-compatible endpoint
the learner saved) for optional AI translation, lookup gloss, sentence
explanation, `/btw` (panel or popup), Mẫu câu lessons (their provider is chosen
separately and may differ from the translation one), Google TTS, and Gemini live
Luyện transcription when Ưu tiên AI is on.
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

1. Install RiffEcho and open <https://www.youtube.com/watch?v=H14bBuluwB8> (a
   TED talk with English captions). Click the RiffEcho toolbar icon. The popup
   shows the same five settings tabs and a quick lookup field. Choose **Mở side
   panel** for Chrome's side panel, or **Hiện trên trang** to dock the same panel
   beside the video; the in-page panel can be resized from its left edge and
   closed with its × button.
2. Try **Xem** (watch), **Luyện** (repeat-after), **Nghe chép** (dictation) and,
   with a configured provider, **Mẫu câu** (a lesson of phrases and grammar)
   in either surface. In Luyện, record one take and press **Kiểm tra** to see
   the word-level text-match diff; it is not a pronunciation score, and the
   diff is not stored. For recording, click **Ghi âm**; Chrome asks for
   microphone permission from the extension's own page. Audio stays on the
   device by default: Chrome's on-device recognition needs the English pack,
   which the reviewer can download from Settings → Luyện tập only by pressing **Tải
   gói tiếng Anh**. If the reviewer turns on **Ưu tiên AI** and configures a
   Gemini key, a Luyện take streams its audio to Gemini Live for that take only,
   and the transcript is not stored. If YouTube's Permissions-Policy blocks the
   mic in the in-page panel, RiffEcho offers **Ghi trong side panel Chrome**
   instead.
3. Select a word in the transcript, the page subtitle row, or type it in the
   popup lookup field to open the lookup card. Lookup is on by default and can
   be disabled in **Cài đặt → Thiết lập chung**. Google pronunciation is off by
   default; without it the card uses on-device speech synthesis.
4. AI translation, sentence explanation, `/btw` chat, Mẫu câu lessons, Google TTS
   and Gemini live transcription require a configured provider: a reviewer
   OpenCode Go or Google Gemini API key, or any
   OpenAI-compatible endpoint (Base URL + Model ID, key optional); they are not
   needed to verify the core learning features. On-device **Máy nghe** works
   without a key once the English pack is installed. The popup `/btw` variant
   never attaches video context. Without a provider, Mẫu câu still offers **Chép
   prompt cho AI khác**, which is built on the device and sends nothing.
   On-device translation inside the in-page panel is available when the browser
   supports the Translator API.
5. No account, login, payment or invite code is required. The default visual
   skin is Sổ tay; the five skins and five tabs live under **Cài đặt**.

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
playlist row, with its next pages, are sent to YouTube on their tap. With the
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
the device until deleted (up to 200 videos / 30 MB, the oldest removed first;
the 50 most recent are listed). A video studied only inside a playlist has no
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
