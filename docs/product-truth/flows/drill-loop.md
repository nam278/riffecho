---
title: RiffEcho Drill Flow
status: current
last_updated: 2027-01-02
document_type: flow
---

# RiffEcho Drill Flow

Luồng drill end-to-end của v1.33 (và lớp game Tây Du Ký v1.32 dùng chung Nghe chép + Luyện ở §3): từ video YouTube đến một lượt so giọng. **Luyện** dạy **Nhắc lại (repeat-after)**: riff phát **một lượt**, người học bấm **Nghe mẫu** khi cần; một **Guided drill card** một câu sticky với **Nghe mẫu / Ghi âm / Nghe giọng mình / Thử lại / Kiểm tra** + hàng **Câu trước / Câu sau / Bỏ qua** (không còn ba bước, A/B/A, take 2, Đạt/Luyện lại hay gate nghe trước). **Máy nghe** mặc định chạy Chrome/OS nhận dạng trên máy (audio không rời máy); bật **Dùng TinyASR** (khi **Ưu tiên AI** tắt) thì bước **Ghi âm** chạy TinyASR WASM trên máy với model ~35 MB tải một lần; bật **Ưu tiên AI** + có key Google Gemini thì bước **Ghi âm** stream audio của take lên Gemini Live; cả ba hiện đúng chữ engine nghe được (interim khi nói, final sau khi dừng) — transcript tự nó không chấm điểm. Sau khi transcript chốt, **Kiểm tra** so nó với câu đích bằng đúng word-level diff của Nghe chép — text-match của chữ engine nghe được, không phải điểm phát âm — và commit một lượt game trên cùng hành trình `game:dictation`; không lưu audio/transcript/diff. **Xem** phát video liên tục như YouTube, highlight câu đang phát và bấm câu để tua. **Mẫu câu** hiện bài học AI rút từ phụ đề (§1.10). Thanh **phụ đề trên trang** (v1.12) mặc định là row full-width dưới player; bật **Phụ đề trong video** (v1.17) để đưa nó vào player như caption YouTube, tự chạy kể cả khi panel đóng; chỉ đọc, không điều khiển, tra từ được trong thanh. Style EN/VI + nền chỉnh trong **Cài đặt → Hiển thị → Phụ đề**, áp cho cả hai surface. Bản dịch EN–VI là tuỳ chọn, mặc định tắt; nguồn AI là BYOK opt-in. Nói đuổi để sau.

```mermaid
sequenceDiagram
    participant U as Người dùng
    participant P as Side panel
    participant B as Background
    participant C as Content script (isolated)
    participant M as Content script (MAIN)
    participant Y as YouTube
    participant A as AI provider (OpenCode Go / Gemini)
    participant G as Gemini Live
    participant DG as useDictationGame (game:dictation)
    participant S as chrome.storage.local

    U->>P: mở side panel trên video
    P->>B: GET_VIDEO_STATE (tabId)
    B->>C: route
    C->>Y: đọc #movie_player video
    C-->>P: VideoState
    P->>B: FETCH_TRANSCRIPT(videoId)
    B->>C: route
    C->>M: lấy player response + getAudioTrack
    M-->>C: tracks / metadata
    C->>Y: fetch timedtext (srv3, same-origin)
    C-->>P: TranscriptResult
    P->>P: chọn riff / manual A/B
    opt Bản dịch bật
        P->>B: FETCH_TRANSCRIPT(videoId, translateTo=vi)
        B->>C: route
        C->>Y: fetch timedtext (track VI or tlang=vi)
        C-->>P: TranscriptResult (lang=vi)
    end
    opt Nguồn dịch = AI
        P->>S: đọc ai:key:opencode-go + Settings.ai*
        P->>A: chat/completions (system prompt + text riff, x-opencode-session)
        A-->>P: bản dịch VI
        P->>S: ai-translation:<videoId> (debounce 1s)
    end
    P->>B: PLAY_RIFF(start, end, rate, repeats=1, gap=0)
    B->>C: route
    C->>Y: seek + play + rAF loop
    C-->>P: LOOP_PHASE playing/gap/done
    U->>P: bấm Ghi âm
    P->>P: mic permission (nếu chưa có)
    P->>P: chờ video pause + 150ms
    P->>P: MediaRecorder take (thu ngay)
    P->>P: Máy nghe on-device (mặc định, hoặc TinyASR tuỳ chọn; audio không rời máy)
    opt Ưu tiên AI + key Gemini
        P->>B: LIVE_TRANSCRIBE_TOKEN
        B->>A: POST /v1beta/auth_tokens (x-goog-api-key)
        A-->>B: { token, modelId }
        B-->>P: { ok, token, modelId }
        P->>G: WSS BidiGenerateContentConstrained?access_token=… + setup model
        P->>G: PCM16 16 kHz ~100 ms/chunk từ take's MediaStream
        G-->>P: setupComplete, interim/final transcript
    end
    P->>P: Guided card: Nghe mẫu / Nghe giọng mình / Thử lại / Kiểm tra; hàng Câu trước / Câu sau / Bỏ qua; một take
    U->>P: Kiểm tra (khi transcript đã chốt, không rỗng/lỗi)
    P->>P: checkDictation(target, transcript) → word-level diff text-match
    opt Game bật và câu chưa tính trong phiên panel
        P->>DG: onChecked({ videoId, segment, result, bypass: null })
        DG->>S: applyDictationGameCheck → ghi game:dictation (một write chain)
        DG-->>P: reward + HUD/ngộ/trang
    end
    U->>P: Thử lại / Câu trước / Câu sau / Bỏ qua
    P->>S: progress:<videoId> (+1 attempts mỗi take lưu xong)
```

## 1. Các bước

### 1.1. Mở panel

Người dùng mở video YouTube và bấm icon RiffEcho. Panel global resolve tab đang active; nếu tab không phải YouTube hoặc chưa có `<video>` thì hiện EmptyState.

Side panel gửi `GET_VIDEO_STATE`; content script trả `tabId`, `videoId`, `currentTime`, `duration`, `paused`, `hasVideo`, `isLive`, `isAd`, `tabVisible`.

YouTube là SPA: content script phát `VIDEO_CHANGED` khi `yt-navigate-finish`, `loadedmetadata`, hoặc poll videoId; side panel reset và load transcript mới.

### 1.2. Lấy transcript

Content script (isolated) gọi MAIN-world để đọc `ytInitialPlayerResponse` + `#movie_player.getAudioTrack()?.captionTracks`.

- Video đã play: track có `pot`; fetch same-origin với `fmt=srv3`, `c=WEB`, giữ `pot`/`potc`.
- Video pause hoặc runtime fail: fallback `ANDROID` client 20.x; dùng `URL.searchParams`, không nối `&fmt=json3`.
- Page response chỉ lấy metadata/track list; URL `exp=xpe` có thể rỗng.
- Parse srv3 `<p>`; fallback json3 có dedupe; `end = next.t`.
- Chọn track `en` manual trước, `en` ASR sau; không có → `no-captions`.

**Thất bại:** trả `no-captions` / `blocked` / `login-required` / `live-unsupported` / `empty-track` / `parse-failed` / `fetch-failed`. Side panel vẫn cho drill bằng manual A/B. Bản dịch YouTube có thêm `not-translatable` (không fallback Android).

### 1.3. Chọn riff và phát một lượt

Side panel hiện danh sách câu (4–12 giây, target 4–8). Người dùng click một câu → gửi `PLAY_RIFF(startMs, endMs, rate, repeats: 1, gapMs: 0)`. Guided card một câu hiện **Nghe mẫu** + **Ghi âm**; **Ghi âm** luôn bấm được, không có gate nghe trước.

Content script:

1. Seek `startMs - 150ms`, play.
2. Khi `currentTime >= endMs + 200ms - safety` → pause, seek `startMs`, chờ `seeked`.
3. `gapMs: 0` → `done` ngay tick kế tiếp; pause tại `startMs`, phát `LOOP_PHASE done`.
4. Không tự lặp. Người học bấm **Phát lại** để chạy thêm một lượt; phát lại không khoá mic và không làm mất trạng thái arm.

Không dùng `playerVars.end`; rAF là cơ chế chính. Tab ẩn → pause cả video + loop; ads → pause loop; video đổi → `LOOP_STOPPED`.

### 1.4. Bản dịch EN–VI (tuỳ chọn)

Bật **Bản dịch** và chọn **Nguồn dịch** (`Tự động` / `On-device` / `YouTube` / `AI`) trong **Cài đặt → Hiển thị → Bản dịch**, lưu toàn cục; toggle **Ưu tiên phụ đề VI có sẵn** (mặc định bật) dùng track VI của video trước khi lấy bản dịch tự động, và toggle **Ưu tiên AI trong Tự động** (v1.21, mặc định tắt) chèn AI sau track VI có sẵn. Khi có trạng thái cần chú ý — hoặc khi `Tự động` cần nói rõ nguồn/fallback — thanh dịch mảnh nằm ngay dưới `VideoHeader` (ngoài vùng scroll); danh sách riff là nơi duy nhất hiện EN + VI, không còn card lặp câu.

- **Tự động:** mặc định YouTube trước (track VI có sẵn nếu bật ưu tiên, ngược lại `tlang=vi`); YouTube lỗi hoặc thiếu cue mới fallback on-device nếu `available`. Bật **Ưu tiên AI trong Tự động** thì thứ tự là track VI có sẵn → AI → `tlang=vi` → on-device; AI lỗi/không key fallback có hint. Trong list, track VI có sẵn luôn thắng; câu không có cue native đi qua AI rồi mới `tlang`/on-device. Không tự chọn AI khi toggle tắt, không tự tải gói.
- **On-device:** dịch text của riff trong side panel; gói cần tải chỉ tải khi người học chọn/bấm nút, có tiến độ; không gửi text/audio ra ngoài.
- **YouTube:** nếu **Ưu tiên phụ đề VI có sẵn** bật và video có track VI (manual trước, ASR sau), fetch track VI đó; không có hoặc tải lỗi mới fetch track EN đã chọn với `tlang=vi`, ghép cue theo ô thời gian của từng câu (mỗi cue đúng một câu, design spec §6.6); không ghi đè transcript/cache/drill tiếng Anh.
- **AI:** gọi AI adapter dùng chung tới provider BYOK đã cấu hình trong **Cài đặt → AI**. Chỉ text của từng riff cùng câu EN ngay trước làm ngữ cảnh được gửi, không gửi title/transcript xung quanh. Active riff request trước; sau khi active xong, panel gửi thêm **một batch** tối đa 3 câu kế tiếp (kể cả ngoài viewport; batch lỗi fallback từng câu); hàng đợi visible vẫn chạy và bỏ qua id đã prefetch; cache theo `provider|model|effort|baseUrl|fnv1a(context + separator + text)`. Lỗi có copy riêng + **Thử lại**, không tự fallback.
- Đổi riff/video → câu active và hàng đợi đổi theo; cache session giữ kết quả đã dịch. Bản dịch AI có thêm cache bền theo video (`ai-translation:<videoId>`, TTL 30 ngày, 50 video/2.000 entry) nên mở lại panel không gọi API.
- Lỗi nguồn → hint + Thử lại trên thanh dịch; nguồn tường minh không tự đổi, `Tự động` chuyển bước theo thứ tự đã chọn (track VI có sẵn → AI nếu bật → `tlang` → on-device) và hint nói rõ nguồn/fallback. `Tự động` chỉ chọn AI khi bật **Ưu tiên AI trong Tự động**.

#### 1.4.1. Cấu hình AI (BYOK)

**Cài đặt → AI** có provider (Google Gemini mặc định, OpenCode Go, Tự cấu hình), API key (masked; lưu/xoá), model kèm giá input/output, effort theo model, usage Go và disclosure. Key lưu riêng ở `ai:key:<providerId>` trong `chrome.storage.local`, không sync, không log; storage đặt `TRUSTED_CONTEXTS` để content script không đọc key. Catalog lỗi/rỗng vẫn cho nhập model ID thủ công; catalog/usage timeout 15s. Mặc định provider **Gemini**, model `gemini-3.5-flash-lite`, effort `low`; OpenCode vẫn mặc định `deepseek-v4.1-flash`. Gemini dùng catalog tĩnh `gemini-3.5-flash-lite` / `gemini-3.8-flash` / `gemini-4-hydrogen`, không có usage card.

- Chưa có key → không gọi API; thanh dịch/hint mở **Cài đặt → AI**.
- Key sai/hết hạn mức/rate limit → copy riêng + **Thử lại**; không tự fallback.
- Nút **Xoá cache** xoá toàn bộ `ai-translation:*` và session cache; xoá video cũng xoá cache của video đó.
- OpenCode Go dành cho traffic coding-agent; dịch nhiều có thể chạm giới hạn. Google Gemini đi trực tiếp tới `generativelanguage.googleapis.com` bằng key AI Studio. Thêm provider mới là thêm preset trong `lib/ai/providers.ts`, không fork client.

#### 1.4.2. `/btw` chat hỏi AI nối tiếp

Toggle **Bật /btw hỏi AI** trong **Cài đặt → AI**, mặc định tắt. Khi bật, bấm nút **Hỏi AI** cạnh ô tra từ, hoặc gõ `/btw` / `/btw <câu hỏi>` trong ô rồi Enter → chat **Hỏi AI** (bottom drawer ở panel hẹp dưới 768px, dialog ở panel rộng), chữ đang gõ (bỏ `/btw`) nằm sẵn trong ô chat và chưa gửi gì; ô trống hay `/btw` một mình giữ câu đang gõ trong chat nếu có. Chat đang chờ trả lời thì chỉ mở lại, chữ vẫn nằm ở ô tra từ. `/btwfoo` không phải lệnh; toggle tắt thì text đi theo đường tra từ bình thường.

- **System prompt** sửa trong **Cài đặt → AI**: mặc định là prompt tiếng Việt hiện tại, tối đa 4.000 ký tự, có **Lưu** + **Khôi phục mặc định**; để trống = mặc định. Prompt lưu local ở `Settings.aiBtwSystemPrompt`, gửi làm system message đầu mỗi request và đóng băng ở lượt gửi đầu; chat đã có câu trả lời không đổi, **Cuộc trò chuyện mới** mới nhận prompt mới. Lượt gửi lỗi/bị huỷ trước câu trả lời không khoá prompt. Không áp dụng cho bản dịch.
- Chat gắn theo từng video, sống trong phiên panel (Map tối đa 10 video gần nhất): đóng chat hoặc chuyển video rồi quay lại vẫn còn; đóng panel/reload mất. **Cuộc trò chuyện mới** xoá chat + ngữ cảnh của video hiện tại.
- Ngữ cảnh **Không / Câu này / Cả video**, chọn một lần cho cả cuộc chat. **Câu này** đóng băng câu đang học lúc mở chat; **Cả video** gửi transcript đã join, cắt còn 12.000 ký tự kèm ghi chú. Ngữ cảnh khoá sau câu trả lời đầu tiên, hiện badge; New chat mở lại chip. Context block gửi kèm mọi request; các lượt sau chỉ gửi lịch sử + câu mới, tối đa 12 lượt gần nhất.
- Dùng đúng provider/key/model/effort của AI hiện tại; chưa có key → lỗi `not-configured`, không gọi mạng. Request có **Dừng**; Dừng, New chat, đổi video hoặc đóng panel thì abort; đóng chat không abort, câu trả lời vẫn vào chat của video đó.
- **Nhập bằng giọng nói (2027-01-01):** nút mic cạnh ô nhập ở panel/in-page/popup (và mobile Player/Home) dùng đúng engine **Máy nghe** (`gemini > tinyasr > device`), disclosure “Khi nói”, quyền micro và không fallback ngầm như Luyện. Bấm nói → chữ ghép dần vào draft (tối đa 2.000 ký tự), không tự gửi, tự dừng sau 30 giây; đang nói thì ô nhập read-only và Gửi/Thử lại/ngữ cảnh/Tạo context/Giải thích bị khoá; đóng/New chat/ẩn/unmount/đổi engine huỷ và nhả mic/worker/socket; không lưu audio/transcript.
- Nút **Tạo context luyện nói** trong chat (panel, in-page, popup) và nút chép từng tin: design spec §18.
- Bong bóng **Bạn** / **AI**, text thuần, cuộn được; Enter gửi, Shift+Enter xuống dòng, tôn trọng IME tiếng Việt. Lỗi trả câu hỏi về ô nhập + **Thử lại**, không thêm lượt lỗi vào lịch sử; không streaming, không markdown.
- Không lưu câu hỏi/trả lời vào storage, không cache, không đụng stack tra từ hay cache bản dịch/drill. Ô nhập vẫn hiện khi tra từ tắt nhưng `/btw` bật: chỉ có nút **Hỏi AI**, Enter mở chat với chữ đang gõ, không cần `/btw`.

### 1.5. Ghi âm

Chế độ mặc định `repeat-after`: video đã pause trước khi thu, nên không bleed.

- Lần đầu: nếu quyền mic `prompt`, mở `mic-permission.html`; user grant; đóng tab, chờ tab YouTube active lại, rồi thu ngay — không cần bấm Ghi âm lần nữa.
- Tắt `echoCancellation`, `noiseSuppression`, `autoGainControl`.
- Đợi `pause` + 150ms; pre-warm stream; `MediaRecorder.start(1000)`; đợi `onstart` rồi thu ngay, không countdown.
- Auto-stop `min(15s, max(6s, segmentDuration + 2s))`.
- Giữ một take trong session; **Thử lại** ghi lại cùng câu và **giữ take cũ tới khi take mới lưu xong** (mic/permission/hardware lỗi giữa chừng không làm mất bản ghi cũ), **Câu trước**/**Câu sau**/**Bỏ qua** luôn có sau khi có range; rời câu xoá take/diff và không commit game; không persist audio.
- **Máy nghe (v1.30; engine v1.33; TinyASR 2027-01-01):** ưu tiên `gemini > tinyasr > device`. Mặc định Chrome on-device (`processLocally = true`, `en-US`, quality `dictation`) tự mở micro, audio không rời máy, cần gói tiếng Anh tải từ Cài đặt → Luyện tập. Khi bật **Dùng TinyASR** và **Ưu tiên AI** tắt, panel chạy TinyASR WASM trong worker từ chính `MediaStream` của take (worklet PCM16 16 kHz; model ~35 MB tải một lần từ `raw.githubusercontent.com` pin commit, lưu IndexedDB, xoá trong Cài đặt); audio/transcript không rời máy, không lưu. Khi bật **Ưu tiên AI** và có key Gemini, panel xin background mint token ngắn hạn (`LIVE_TRANSCRIBE_TOKEN`; key chỉ nằm trong header `x-goog-api-key`, không vào URL WebSocket), mở phiên Gemini Live constrained bằng chính `MediaStream` của take, stream PCM16 mono 16 kHz ~100 ms/chunk và hiện `Đang kết nối…` → interim text → final text sau khi dừng. Dừng/huỷ/đổi riff/đổi video/đóng panel abort socket/recognition/worker + audio graph; lỗi provider/model chỉ hiện một hint ngắn, không chặn, không làm mất bản ghi local, không fallback ngầm giữa ba engine. Transcript chỉ thuộc lần ghi hiện tại, không vào storage. Cùng engine/disclosure đó chạy nút mic nhập câu hỏi `/btw` (§1.4.2): audio chỉ gửi Gemini khi **Ưu tiên AI** bật + có key; on-device/TinyASR ở lại máy.

### 1.6. Nghe lại, Kiểm tra và đi tiếp

Thu xong, card **không tự phát**. Người học chọn:

- **Nghe giọng mình** — phát riêng take hiện tại qua `<audio>`, không trộn với video.
- **Nghe mẫu** — phát lại câu gốc một lượt.
- **Thử lại** — ghi lại cùng câu; giữ take cũ tới khi take mới lưu xong, nên mic/permission lỗi giữa chừng không làm mất bản ghi cũ. Take mới +1 `attempts`; diff của lần Kiểm tra trước bị xoá khi ghi lại nhưng game không cộng thêm cho cùng câu.
- **Kiểm tra** — chỉ bấm được khi đã có take, câu đích là segment có ≥1 từ, engine đã load và usable, transcript không ở `connecting`/`listening`, không `error`, và có ít nhất một từ; nếu không, nút disabled + hint ngắn. Handler gọi `buildDrillCheckResult` → `checkDictation(target, transcript, { ignoreEdgeExtras })`, đúng tokenizer/căn từ/near-miss và toggle **Bỏ qua từ lệch đầu/cuối** của Nghe chép; kết quả hiện khối **Máy nghe nghe được** + word diff dùng chung `DictationResultView`/`WordDiff`, kèm câu nói rõ đây là chữ engine nghe được, không phải điểm phát âm. Không auto-commit khi dừng ghi; text rỗng không commit.
- **Câu trước** / **Câu sau** / **Bỏ qua** — luôn có sau khi có range; chỉ chọn câu (focus), không auto-play; rời câu xoá take/diff và không commit game.
- **Bỏ qua** — chỉ có trước khi ghi; sang câu kế và không ghi progress.

**Game dùng chung (v1.33).** **Kiểm tra** commit đúng một lần qua `dictationGame.onChecked({ videoId, segment, result, bypass: null })` trên instance `useDictationGame` của panel; key `videoId|segmentId` đã dedupe trong phiên panel, nên câu đã tính ở Nghe chép không tính lại ở Luyện và ngược lại. **Thử lại** trước/sau Kiểm tra, **Câu trước**/**Câu sau**/**Bỏ qua**, STT trống/lỗi/unavailable và manual A/B không commit. Game tắt vẫn cho **Kiểm tra** + diff; chỉ HUD/reward ẩn, Tàng Kinh Các vẫn đọc. Diff bị xoá khi ghi lại/đổi câu/đổi mode/video.

Mỗi lệnh phát có **Dừng**; chỉ một nguồn audio tại một thời điểm.

- `good`/`again` cũ vẫn đọc/hiển thị; riff chưa chấm là **Mới** nên không hiện tag.
- Progress bar tính theo số riff đã có ít nhất 1 take, không theo `good`; mỗi take (kể cả Thử lại) +1 `attempts`.

Side panel ghi `progress:<videoId>` vào `chrome.storage.local`, debounce 500ms, flush khi `pagehide`/`visibilitychange`/click riff.

### 1.7. Chế độ Xem

**Xem** là chế độ mặc định; người dùng chuyển segmented control ở header sang **Luyện** khi muốn drill. Khi ở Xem, panel đã dừng sạch loop/ghi âm, giữ nguyên vị trí video và câu đang chọn.

- Video chạy liên tục bằng control của YouTube; panel poll `GET_VIDEO_STATE` thích ứng: 1s khi đang phát và tab hiển thị, 2s khi pause, 5s khi tab YouTube hoặc panel ẩn.
- `playingSegmentId(segments, currentTime)` highlight câu đang phát; ở khoảng lặng giữ câu vừa đi qua.
- Khi câu đang phát đổi, danh sách tự cuộn mượt để neo hàng ở giữa viewport; nếu hàng đã ở giữa thì không cuộn. Toggle **Tự cuộn** ở **Cài đặt → Chung**, mặc định bật, lưu `Settings.autoScroll`; tắt thì danh sách đứng yên.
- Bấm một câu → chọn câu + lưu progress, gửi `SEEK_TO { timeMs: startMs, play: true }`; content script dừng loop cũ (nếu còn), tua và phát. Không dùng `PLAY_RIFF`.
- Ẩn Guided drill card, Ghi âm, manual A/B và take hiện tại; danh sách + thanh dịch vẫn hiện.
- Không transcript → notice “Xem cần phụ đề”, gợi ý chuyển Luyện để dùng A/B.
- Quay lại **Luyện**: video pause tại chỗ, giữ câu đang chọn, không tự phát riff.

### 1.8. Tra từ/cụm từ

**Cài đặt → Chung** bật/tắt và chọn trigger. Mặc định cả bôi đen và click đúp đều bật; cả hai có thể bật cùng lúc. **Tra từ trên mọi trang** mặc định bật: content script riêng dựng card trong Shadow DOM trên bất kỳ trang web nào, bỏ qua input/contenteditable. Popup chỉ tra từ ô nhập nhanh, không bật selection/click đúp.

- Bôi đen text tiếng Anh trong câu hoặc trên trang (selection phải bắt đầu trong vùng chữ EN với panel) → card neo dưới/trên vùng chọn. `lookupAutoOpen` bật thì mở ngay; tắt thì hiện nút **Tra** nhỏ.
- Từ đơn: nghĩa VI + phiên âm/audio + definition/ví dụ. Cụm/câu (nhiều hơn một từ, tối đa **500 ký tự**): chỉ nghĩa VI, bỏ qua `dictionaryapi.dev`. Quá 500 ký tự → copy nêu giới hạn. Nguồn definition: `dictionaryapi.dev`; gloss VI: AI tường minh → `auto` + Ưu tiên AI → on-device `available` → hint; cache session.
- Click thường hoặc nút **Phát** trên row vẫn phát/chọn câu; drag chọn chữ không phát. Khi click đúp bật, click chọn câu trễ ~220ms để riff không phát trước khi card mở.
- Card đóng khi click ra ngoài, Escape, nút đóng, đổi video/mode/navigation; cuộn trang/transcript không đóng card và card bám theo đúng vị trí chữ/ô nhập khi cuộn hoặc resize; auto-scroll tạm dừng khi card mở. Phát âm khi bấm loa: Google TTS khi `aiTtsEnabled` bật + có key → Kitten TTS 2 Nano on-device khi đã tải model → `speechSynthesis` hệ thống, kèm hint khi fallback; tắt Google TTS thì không có request TTS nào; lookup không chờ TTS. Không gọi audio CDN, không lưu audio.
- API lỗi → card có lỗi + Thử lại; dictionary lỗi vẫn giữ nghĩa VI, translation lỗi vẫn giữ definition.

### 1.9. Thanh phụ đề trên trang

Khi `Settings.pageSubtitle` bật, content script `page-subtitle.content.tsx` tự chạy trên watch page — không cần panel mở. Nó xin settings slice từ background (`GET_PAGE_SUBTITLE_SETTINGS`, broadcast `PAGE_SUBTITLE_SETTINGS_CHANGED`), tự fetch caption qua `PAGE_SUBTITLE_TRANSCRIPT`, theo dõi `#movie_player video`, và dựng strip Shadow DOM với EN và (nếu bản dịch sẵn sàng) VI. `Settings.pageSubtitleInVideo` mặc định `false` cho profile mới/thiếu field: host là first child của `#below` — row full-width ngay dưới player, trên tiêu đề, theo theme YouTube. Bật **Phụ đề trong video** (opt-in) đưa host vào `#movie_player` neo sát đáy player (`bottom: 0`, padding trong 4px — chủ app 2026-12-15), z 58 dưới thanh điều khiển YouTube (59), chữ trắng, bóng đen mềm; profile v1.16 đã lưu `true` giữ overlay, không bị migration lật. Cả hai toggle nằm trong **Cài đặt → Hiển thị → Phụ đề**.

- Xem/Luyện/Mẫu câu: câu theo player clock. Nghe chép: không có bar vì mode ẩn đáp án. Manual A/B/không transcript: không có câu nên bar ẩn.
- Dịch: YouTube dùng track VI có sẵn nếu bật ưu tiên và có track, ngược lại map cue `tlang=vi`; on-device dùng `Translator` API trong trang; AI gửi `PAGE_SUBTITLE_TRANSLATE_AI` cho câu đang hiện rồi `PAGE_SUBTITLE_TRANSLATE_AI_BATCH` cho tối đa 3 câu kế tiếp (key/cache ở background, mỗi câu có câu trước làm context; batch lỗi fallback từng câu). Background dedup request in-flight theo v2 cache key giữa các tab cùng câu; panel↔subtitle không dedup vì panel gọi provider trực tiếp. `Tự động` chỉ dùng AI khi bật **Ưu tiên AI trong Tự động**, và chỉ prefetch khi track VI không phải nguồn chính. Đổi câu nhanh được debounce 250ms; prefetch bắt đầu sau 500ms.
- Row dưới (mặc định): theme sáng/tối của YouTube (`--yt-spec-*` + `<html dark>`), EN primary ink đầy đủ, VI 75% sáng / 85% tối của primary ink (`#4b4b4b`/`#cfcfcf` — đồng bộ mặc định transcript, 2027-01-02), weight EN 700 / VI 500, VI nghiêng; font Nunito mặc định (preset YouTube/Roboto/Inter/Bangers/Serif/Mono vẫn có; profile đã lưu font khác giữ nguyên), full-width, cỡ 18/14px (16/14px dưới 700px, lớn hơn transcript 14/13px), viền dưới 1px; fullscreen ẩn vì host ngoài player. Overlay (khi bật **Phụ đề trong video**): chữ trắng, bóng đen mềm, không nền; host/bar `pointer-events: none`, chỉ dòng EN nhận chuột để bôi đen, vùng trống click xuyên qua play/pause; fullscreen vẫn thấy.
- Bôi đen/click đúp dòng EN mở card tra từ ngay trong bar; page-wide lookup bỏ qua gesture trong bar. Không click-to-seek, không điều khiển player.
- Style đọc từ `Settings.pageSubtitleStyle` (toàn cục): nhóm **Phụ đề** trong **Cài đặt → Hiển thị** có toggle **Vị trí** (**Trong video / Dưới video**) và preview đi theo đúng vị trí đang chọn (không còn switch preview riêng); card EN/VI/Nền thu gọn (font, weight, italic, màu, cỡ, kiểu viền + độ đậm, shadow; nền auto/custom) có dòng tóm tắt; preview đổi ngay, page đổi sau debounce ~150ms. Custom background áp cả hai surface, chữ auto thành trắng, row mất viền; màu dòng đã chọn vẫn thắng. **Khôi phục mặc định** từng dòng / **Khôi phục tất cả** không đổi master/placement. Style giữ qua reload panel và đổi video.
- Transcript trong cùng tab **Hiển thị**: nhóm **Transcript** chỉnh typography EN/VI (`Settings.transcriptStyle`, mặc định EN Inter 700/Thường/100%, VI Inter 500/Nghiêng/100%; preview + card thu gọn + reset), áp cho mọi danh sách câu ở Xem/Luyện/Nghe chép.
- Tắt **Phụ đề trên trang** hoặc **Phụ đề trong video** trong **Cài đặt → Hiển thị → Phụ đề**, hoặc chuyển sang Nghe chép → broadcast làm content script remove/reparent bar; đóng panel không ảnh hưởng. Ad → bar ẩn, giữ script sống.
- Đổi video SPA → content script clear + fetch lại; `matches: *://*.youtube.com/*` + gate `/watch` để bắt được navigation không reload.

### 1.10. Chế độ Mẫu câu

Chọn **Mẫu câu** thì video dừng tại chỗ, mọi lượt đang phát hoặc đang thu dừng theo, không tua. Panel hiện bài học thay transcript. Mở tab, đổi video hay mở lại app không gọi AI.

- **Tạo bài học** (cần cấu hình AI cho Mẫu câu) gửi một phần phụ đề; **Thêm câu** gửi phần kế tiếp; **Tạo lại** thay bài cũ chỉ khi có bài mới; **Dừng** huỷ yêu cầu đang chạy, bài cũ còn nguyên. Đổi video thì yêu cầu bị huỷ; chuyển tab trong cùng video thì không.
- **Nghe** phát đúng câu một lượt theo tốc độ của Luyện; **Luyện nói** mở câu đó trong Luyện, không tự phát, không tự ghi; **Chép** chép câu.
- **Chép prompt cho AI khác** chép một prompt do app ghép (tên, kênh, link, trích phụ đề), không gửi gì; dùng được khi chưa cài AI. Video không có phụ đề chỉ còn nút này.
- **Xoá bài học** hỏi lại rồi mới xoá.

Chi tiết: design spec §23.

## 2. Đường lui và trạng thái lỗi

| Tình huống | Hành vi |
| --- | --- |
| Video không có caption | Manual A/B: đặt A/B, nudge ±0,1s, loop, lưu mark; vẫn record/Thử lại/Câu trước/Câu sau; **Kiểm tra** disabled vì không có câu đích |
| Fetch transcript lỗi/200 rỗng | Như trên; thông báo đúng lý do, không chặn drill |
| Máy nghe trống/lỗi/unavailable | **Kiểm tra** disabled + hint ngắn; bản ghi, **Thử lại**, **Câu trước**/**Câu sau**, **Bỏ qua** vẫn chạy |
| Bản dịch YouTube lỗi/không có | Danh sách vẫn hiện EN; thanh dịch hiện hint; `not-translatable` không fallback Android |
| On-device không hỗ trợ | Hint chuyển sang YouTube hoặc tắt bản dịch; không crash |
| AI chưa có key | Không gọi API; hint mở **Cài đặt → AI**, giữ EN |
| AI key sai/hết hạn mức/rate limit | Copy riêng + **Thử lại**; giữ EN, không fallback sang nguồn khác |
| Cache AI hỏng/quá quota | Bỏ entry hỏng hoặc evict cache cũ; dịch live vẫn chạy, lỗi cache không chặn UI |
| Xem không có transcript | Notice “Xem cần phụ đề”; chuyển Luyện để dùng A/B |
| Xem bị chặn autoplay | Toast hướng dẫn bấm Play trên YouTube; câu đã chọn vẫn giữ |
| Ads | Dừng loop, báo “Đang quảng cáo”; sau ad seek lại start |
| Tab ẩn | Pause video + loop; báo “loop tạm dừng vì tab ẩn” |
| Video đổi (SPA) | Reset panel, load transcript mới; nếu đang thu thì huỷ take |
| Mic denied | Hướng dẫn mở settings; không loop prompt |
| Live | `live-unsupported`; manual A/B nếu có DVR |
| Shorts | Best-effort; nếu không chắc thì báo chưa hỗ trợ |
| Storage đầy | Thông báo + xoá video cũ/LRU |
| Đóng panel khi đang thu | Cảnh báo trước; take có thể mất (v1) |
| Đóng/mở panel | Khôi phục `activeSegmentId` + status từ `progress:<videoId>` |

## 3. Lớp game Tây Du Ký dùng chung (v1.32; Luyện từ v1.33)

Game là **lớp trình bày + lưu local** trên diff Nghe chép và diff Luyện **Kiểm tra**; §1–§2 vẫn đúng nguyên vẹn. Nó không đọc lại text, không đổi accuracy, reveal/retry/skip, card Luyện, translation, playback hay lookup, và không thêm server/account/PvP/permission/host/outbound path.

```mermaid
sequenceDiagram
    participant U as Người học
    participant P as Side panel (Nghe chép / Luyện)
    participant E as lib/dictation-game (thuần)
    participant S as chrome.storage.local (game:dictation + game:play)

    U->>P: Nghe chép check (Enter / RIFFECHO / RIFFECHO_PERFECT / RIFFECHO_BOSS / RIFFECHO_QUYEN) hoặc Luyện Kiểm tra
    P->>P: diff word-level + entry checked (nguồn sự thật)
    P->>E: onChecked(videoId, segment, result, bypass)
    alt key video+segment đã có trong counted set của game
        E-->>P: không thưởng lại
    else lần đầu trong phiên (hoặc sau Xoá hành trình)
        E-->>P: profile + play + reward (XP, combo, nộ, đòn/boss, thẻ, ngộ/scripture)
        P->>S: đọc lại, áp check, ghi hai key một lần (Web Lock)
        P->>P: HUD/stage/banner + reward line
        opt Boss chặng gục
            P->>P: mở dialog trang chân kinh / trang tổng kết (đã persist trước)
        end
    end
    U->>P: mở Hành trình / Tàng Kinh Các
    P->>S: đọc profile read-only
    U->>P: Thỉnh Kinh (ở 81) hoặc Xoá hành trình
    P->>S: ghi hai key (giữ hoặc xoá collection)
    U->>P: Chia sẻ trang/dòng ngộ
    P->>P: canvas 1080×1350 → tải PNG local (không network)
```

1. **Check → kiếp nạn/XP.** Sau một check thành công, `useDictation` gọi `onChecked` một lần (listener chạy cuối); reveal/skip/check rỗng/check trên câu đã reveal không gọi. Ở Luyện, chỉ **Kiểm tra** gọi `onChecked` với cùng diff vừa hiện; **Thử lại** trước/sau Kiểm tra, **Câu trước**/**Câu sau**/**Bỏ qua** và STT trống/lỗi/unavailable không gọi. Store trong `lib/dictation-game` dedupe theo `videoId|segmentId` trong phiên panel — dùng chung cho cả hai mode — rồi áp `applyDictationGameCheck` lên bản vừa đọc từ storage: XP chỉ tăng, combo, nộ, đòn vào boss, thẻ; ở kiếp tiểu yêu `tribulation + 1`, ở kiếp boss chỉ tăng khi boss gục; mở dòng ngộ **của quyển đang chơi** (`min(runs + 1, số quyển)`) và trả reward cho HUD/stage.
2. **Boss và trang.** Kiếp nạn 9, 18, …, 81 là boss chặng, 400 HP cộng dồn qua câu/video/lần mở lại. Boss gục → mở trang `chapter-N` của quyển đang chơi (`q2-chapter-N` / `q3-chapter-N` ở Quyển 2 / 3); boss còn đứng thì chưa đi tiếp, không trừ gì. Hạ boss 81 mở `final` / `q2-final` / `q3-final` (full/partial theo trang của quyển đó) và dừng hành trình tới khi Thỉnh Kinh.
3. **Bảng trận đấu.** Trên card pinned (Nghe chép và cả card Luyện): Tề Thiên kèm số cấp, địch kế với máu hoặc `Kiếp n/9`, combo, nộ và ba chiêu; sau khi kiểm tra là đòn đánh (con dấu `−N` / **Hạ!** / **Chạy!**) rồi thẻ ngộ. Extension thêm hàng chặng và banner chặng/boss. Hình `aria-hidden`, tên/số là text thật, một vùng `role="status"`, reduced motion hiện thẳng trạng thái cuối. Trang hạ boss mở toàn màn hình một lần sau đòn đánh, đã persist trước khi mở.
4. **Tàng Kinh Các.** Mở từ HUD, Hành trình hoặc Cài đặt; hai tab Trang kinh/Ngộ, bộ chọn quyển (mặc định quyển đang chơi; quyển chưa mở không lộ chữ), reader chỉ trang đã mở theo thứ tự quyển → chặng → tổng kết, read-only; đọc profile trực tiếp nên vẫn mở khi game tắt. Không cộng XP, không đụng phiên Nghe chép/Luyện.
5. **Hành trình → Thỉnh Kinh/reset.** Drawer hiện 9 chặng + boss + companion + stats của quyển đang chơi. Ở 81, **Thỉnh Kinh** đưa `tribulation` về 0, `runs + 1` (mở quyển kế, hoặc chơi lại quyển cuối là Quyển 3), giữ level/XP/streak/scriptures/ngộ của mọi quyển và counted set phiên panel; **Xoá hành trình** xoá sạch hai key game, không đụng phiên Nghe chép/Luyện/draft/video progress.
6. **Share.** Share card render local 1080×1350 rồi tải PNG; không URL, không tên video, không server/permission.
7. **Lỗi.** Đọc storage lỗi giữ HUD chưa tải và thao tác nằm chờ (không ghi default); ghi lỗi vẫn hiện phần vừa đạt và chạy lại cùng lần ghi sau; `game:dictation` hỏng bị drop và lần đọc sau trả `null`; `game:play` hỏng chỉ về mặc định, không đụng hành trình. Hai panel mở cùng lúc đọc lại trước mỗi lần ghi và cập nhật qua `storage.onChanged`. Không lỗi game nào chặn việc kiểm tra câu.
