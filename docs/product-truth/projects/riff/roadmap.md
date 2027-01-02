---
title: RiffEcho Roadmap
status: current
last_updated: 2027-01-02
document_type: roadmap
---

# RiffEcho Roadmap

## 1. V1 — Nhắc lại (repeat-after)

Mục tiêu: cài unpacked là drill được một riff trên video YouTube watch page có caption tiếng Anh, hoàn toàn local; không caption vẫn drill được bằng manual A/B.

| # | Hạng mục | Trạng thái |
| --- | --- | --- |
| 1 | Spike WXT + Tailwind v4 + shadcn, chốt cách dùng shadcn | xong (2026-12-01) |
| 2 | Rà soát spec + patch v1.1: gap, caption pipeline, storage, mic, UI states | xong (2026-12-01) |
| 3 | **Spike caption 20–30 video** — runtime `getAudioTrack` + pot + `c=WEB`, ANDROID 20.x, srv3, manual A/B | xong (2026-12-01) — **GO** |
| 4 | `lib/messages.ts`, `lib/format.ts` — contract, format thuần | xong (2026-12-02) |
| 5 | `lib/youtube.ts` — URL 6 dạng, track selection, srv3/json3 parse, merge 4–12s, error taxonomy; fixture manual + ASR | xong (2026-12-02) |
| 6 | `lib/loop.ts` — state machine `idle/playing/gap/done`, một lượt `gapMs: 0`, engine vẫn giữ repeats/gap; test | xong (2026-12-02) |
| 7 | `lib/drill.ts`, `lib/cues.ts` — drill state machine + cue đuôi/trọng âm/nối; test | xong (2026-12-02) |
| 8 | `entrypoints/youtube-main.content.ts` — MAIN world đọc player response + `getAudioTrack`, postMessage | xong (2026-12-02) |
| 9 | `entrypoints/content.ts` — video controller, loop, `#movie_player video`, SPA/ads/visibility | xong (2026-12-02) |
| 10 | `entrypoints/background.ts` — message router, tab resolution, fallback fetch | xong (2026-12-02) |
| 11 | `entrypoints/mic-permission/` — xin quyền micro một lần, disclosure | xong (2026-12-02) |
| 12 | Side panel shell — EmptyState/loading/no-caption/manual A/B, header gọn, sticky transport, shadcn components | xong (2026-12-02) |
| 13 | Drill UI — riff list, phát một lượt + Phát lại, rate, manual A/B | xong (2026-12-02) |
| 14 | Recorder — 2 take, A/B/A, duration delta, Đạt/Chưa | xong (2026-12-02) |
| 15 | Storage — `video:<id>` / `progress:<id>` / `index`, status, parser version, cache/quota | xong (2026-12-02) |
| 16 | Kiểm thử tay theo checklist design spec §12 | planned — trước phát hành |

**Điều kiện xong v1:** checklist ở [`design-spec.md`](design-spec.md) §14 xanh toàn bộ; `pnpm test` xanh; build ra `.output/chrome-mv3/`.

**Thứ tự bắt buộc:** làm #3 trước #5–#15. Nếu spike caption < 70–80% video lấy được, dừng lại và chốt lại chiến lược (A/B-first hoặc transcript là bonus) trước khi build UI.

## 2. V1.2 — riff một lượt + bản dịch EN–VI

- Riff phát đúng một lượt, dừng ở cuối; phát lại thủ công; bỏ repeats/gap/badge ×N khỏi flow chính.
- Toggle **Bản dịch** mặc định tắt; card “Câu đang luyện” EN+VI dưới video header (v1.3 bỏ card, thay bằng thanh dịch mảnh + VI trong danh sách).
- Nguồn dịch `Tự động` / `On-device` / `YouTube`, lưu toàn cục; YouTube dùng `tlang=vi`, on-device dùng Chrome Translator; từ v1.14 ưu tiên track phụ đề VI có sẵn trước khi fallback `tlang`; từ v1.21 toggle `Ưu tiên AI trong Tự động` chèn AI sau track VI có sẵn và trước `tlang`/on-device.
- Không IPA, không scoring, không persist bản dịch.

## 3. V1.3 — chế độ Luyện / Xem

- Thêm segmented **Xem / Luyện** ở header (Xem đứng đầu), lưu `Settings.practiceMode`, mặc định Xem.
- **Xem:** video phát liên tục bằng control YouTube; side panel highlight câu đang phát, tự cuộn theo câu (toggle trong Cài đặt, mặc định bật), bấm câu để tua + phát; ẩn ghi âm/rating/A-B/take.
- Chuyển mode dừng sạch loop/ghi âm/A-B/A, giữ vị trí video và câu đang chọn.
- Bỏ card “Câu đang luyện” lặp câu; thay bằng thanh dịch mảnh (nguồn + trạng thái + tải/thử lại); danh sách là nơi duy nhất hiện EN+VI.
- Panel fluid width theo Chrome; thêm license MIT.
- Registry `lib/modes.ts` để thêm shadowing sau này.

## 4. V1.4 — Cài đặt + tra từ/cụm từ

- Gom theme, tự cuộn, bản dịch và trigger tra từ vào **dialog Cài đặt** trong panel; bỏ icon theme/translation khỏi header.
- Bôi đen từ/cụm tiếng Anh trong transcript → card tra từ; click đúp một từ là trigger tuỳ chọn.
- Từ đơn: nghĩa VI + phiên âm + definition/ví dụ từ `dictionaryapi.dev`; cụm từ: nghĩa VI. Không key/backend, cache session. Phát âm bằng TTS trên máy (audio CDN của dictionary trả 404).
- Trigger, tự mở card và bật/tắt tra từ lưu toàn cục; card đóng khi click ngoài/scroll/Escape/đổi video/mode.
- Ghi rõ privacy: lookup gửi chữ đã chọn ra API ngoài; bản dịch transcript vẫn local/YouTube.

## 5. V1.5 — Tra từ toàn trang + kiểu giao diện

- Thêm kiểu **Comic** (mặc định) và **Gọn** (neutral, border mảnh, shadow mềm), độc lập với Sáng/Tối/Hệ thống; lưu `Settings.themeStyle`, mirror localStorage.
- Content script `lookup.content.tsx` chạy trên mọi trang, dựng card trong Shadow DOM; bỏ qua input/contenteditable; đóng khi click ngoài/scroll/Escape/navigation.
- Cùng trigger, card, API và cache session với panel; toggle **Tra từ trên mọi trang** (mặc định bật) trong Cài đặt.
- Row transcript có nút **Phát** riêng; click row/nút đều phát, drag chọn chữ không phát.
- Cập nhật privacy: chữ bôi đen trên bất kỳ trang nào có thể rời máy khi người học chủ động tra.

## 6. V1.6 — AI adapter dùng chung + nguồn dịch AI

- `lib/ai/` là adapter OpenAI-compatible dùng chung: provider preset, model catalog/usage, request/response, failure mapping; không `chrome.*`/React/type translation.
- Preset đầu tiên **OpenCode Go**; **Cài đặt → AI** nhập key (masked, lưu/xoá), chọn model + giá, effort, xem usage và disclosure.
- Nguồn dịch **AI** opt-in cho riff active + các hàng đang thấy; lỗi AI tường minh không fallback. Từ v1.21, `Tự động` + `Ưu tiên AI trong Tự động` dùng AI sau track VI có sẵn và trước `tlang`/on-device, với fallback có hint.
- Cache bản dịch AI theo video (`ai-translation:<videoId>`, TTL 30 ngày, 50 video/2.000 entry), nút xoá trong Cài đặt; xoá video xoá cache.
- Privacy: chỉ text của riff rời máy khi chọn AI; key lưu local, không sync/log; OpenCode Go dành cho coding-agent traffic, có thể chạm rate limit.

## 7. V1.7 — Tra từ nhập tay + lồng nhau

- Panel có ô nhập cố định ngay dưới header để tra từ/cụm bất kỳ; submit fetch ngay, không cần selection, ẩn khi tắt lookup.
- Card có ô nhập query tại chỗ; sửa + Enter thay query card đó, đóng card con, giữ card cha.
- Bôi đen/click đúp trong definition/example mở card con; dùng lại trigger settings hiện có, không thêm setting.
- Panel giữ card cha dưới card con (đè lên, lệch 12px/lớp); page cũng xếp chuỗi card, tối đa 3 card, quá 3 thì thay card trên cùng.
- Stack chỉ trong session, tối đa 3; async generation chặn request cũ mở lại card đã đóng; không đổi API/cache/privacy/quyền.

## 8. V1.8 — `/btw` chat nối tiếp theo video

- Toggle **Bật /btw hỏi AI** trong Cài đặt → AI, mặc định tắt; dùng chung key/model/effort với bản dịch AI.
- Gõ `/btw` hoặc `/btw <câu hỏi>` trong ô tra từ để mở chat (bottom drawer ở panel hẹp, dialog ở panel rộng); `/btw` một mình giữ câu đang gõ, `/btwfoo` không phải lệnh.
- Chat gắn theo từng video, sống trong phiên panel (Map tối đa 10 video): đóng chat hoặc chuyển video rồi quay lại vẫn còn; đóng panel/reload mất. Không lưu storage.
- Ngữ cảnh **Không / Câu này / Cả video** chọn một lần, khoá sau câu trả lời đầu; transcript cắt còn 12.000 ký tự kèm ghi chú; **Cuộc trò chuyện mới** để đổi ngữ cảnh.
- Hỏi nối tiếp tối đa 12 lượt gần nhất; context block gửi kèm mọi request, các lượt sau không lặp transcript.
- Bong bóng Bạn/AI, Enter gửi, Shift+Enter xuống dòng; đang chờ có Dừng, lỗi có Thử lại. Đóng chat không huỷ request; Dừng, New chat hoặc đổi video thì huỷ.
- Không lưu câu hỏi/trả lời vào storage, không cache, không markdown/streaming; không đụng tra từ/bản dịch/drill.
- Ô nhập vẫn hiện khi tra từ tắt nhưng `/btw` bật; submit thường bị bỏ.

## 9. V1.9 — System prompt tuỳ chỉnh cho `/btw`

- Ô **System prompt /btw** trong **Cài đặt → AI**, mặc định là prompt tiếng Việt hiện tại, tối đa 4.000 ký tự, có **Lưu** + **Khôi phục mặc định**; để trống = mặc định.
- Prompt lưu local ở `Index.settings.aiBtwSystemPrompt`, gửi làm system message đầu mỗi request; đóng băng ở lượt gửi đầu, **Cuộc trò chuyện mới** mới nhận prompt mới.
- Chỉ áp dụng `/btw`; prompt dịch, cache bản dịch và lịch sử chat (panel memory) không đổi.

## 10. V1.10 — Nghe chép (dictation)

- Thêm mode thứ ba **Nghe chép** vào picker **Xem / Luyện / Nghe chép**; capability + `Settings.practiceMode`, giữ mode khi video không caption với empty state và nút chuyển sang Luyện (#47).
- Hàng đợi tuần tự theo video trong bộ nhớ panel (LRU 10), một lượt phát tự động, Phát lại, 0.75x/1x local, Câu trước/Câu sau/Bỏ qua; hàng đợi ẩn chữ/bản dịch/lookup hook (#48).
- Engine thuần: chuẩn hoá, tokenize, LCS, near-miss, diff từ; textarea cả câu, Enter kiểm tra (tôn trọng IME), đếm từ, Thử lại; kết quả chỉ trong phiên (#49).
- Xem đáp án không tính accuracy; bản dịch/tra từ chỉ mở sau khi kiểm tra/xem; summary cuối queue + Làm lại; resume theo video qua Xem/Luyện; không lưu storage (#50).
- Docs product truth v1.10: design spec §19, roadmap, glossary, README (#51).
- Follow-up #52: toggle **Bỏ qua từ thừa đầu/cuối** mặc định bật, chỉ bỏ qua từ thừa hai đầu, từ thừa giữa câu vẫn strict.
- Không lưu lịch sử/kết quả, không chấm phát âm, không AI grading, không auto-advance/streak.

## 11. V1.11 — Thanh phụ đề trên trang (bản đầu, được v1.12 thay thế)

- Content script riêng `page-subtitle.content.tsx` dựng row đọc-only trong Shadow DOM ở đầu `#below`, ngay dưới player và trên tiêu đề; bám theme YouTube, không bind class layout.
- Side panel mở port `riff-page-subtitle` tới tab và đẩy `displayActiveSegment` + bản dịch; EN luôn, VI khi bản dịch sẵn sàng; Xem dùng câu đang phát, Luyện dùng câu đang chọn.
- Ẩn ở Nghe chép/ads/không caption; tắt bằng **Cài đặt → Học** (`Settings.pageSubtitle`, mặc định bật); đóng panel → port disconnect → bar remove; đổi video SPA không sót câu cũ.
- Không click-to-seek, không lookup, không overlay điều khiển, không fullscreen bar; không lưu câu/bản dịch vào storage.

## 12. V1.12 — Thanh phụ đề độc lập

- Content script `page-subtitle.content.tsx` tự chạy theo `Settings.pageSubtitle`, không cần panel mở: tự fetch caption qua background (`PAGE_SUBTITLE_TRANSCRIPT`), theo dõi `#movie_player video` mỗi 250ms, đổi/đóng video SPA không sót câu cũ.
- Dịch đủ nguồn: YouTube (từ v1.14 ưu tiên track VI có sẵn, fallback `tlang=vi`), on-device (`Translator` API trong trang), AI qua background (`PAGE_SUBTITLE_TRANSLATE_AI` cho câu đang hiện + `PAGE_SUBTITLE_TRANSLATE_AI_BATCH` cho tối đa 3 câu kế tiếp, key/cache ở background, mỗi câu có câu trước và câu sau làm context); từ v1.21 `Tự động` + `Ưu tiên AI trong Tự động` chen AI giữa track VI có sẵn và `tlang`/on-device. Debounce 250ms khi seek nhanh; prefetch bắt đầu sau 500ms.
- Style theo theme YouTube: đọc `<html dark>` + `--yt-spec-*`, font Roboto/YouTube Sans, full-width row trong `#below`, EN 18px/VI 14px, không dùng theme/skin panel cho bar (card tra từ vẫn dùng token extension).
- Tra từ ngay trong thanh: bôi đen/click đúp dòng EN mở `PageLookupOverlay` trong Shadow DOM; page-wide lookup bỏ qua gesture trong bar (`data-riff-page-subtitle`).
- SPA an toàn nhờ `matches: *://*.youtube.com/*` + gate `/watch`; vẫn ẩn ở Nghe chép/ads/không caption/fullscreen, không click-to-seek, không lưu câu/bản dịch.

## 12.1. V1.16 — Phụ đề trong video (lịch sử; v1.17 đổi mặc định)

- Thêm `Settings.pageSubtitleInVideo` (khi đó mặc định bật) và toggle con **Phụ đề trong video** trong **Cài đặt → Học**. v1.17 đổi current default sang row dưới, đưa overlay thành opt-in và chuyển toggle sang tab **Phụ đề**; mục này giữ để truy nguyên.
- Bật: host Shadow DOM nằm trong `#movie_player`, absolute full-width, canh giữa, cách đáy 64px, chữ EN/VI trắng, bóng đen mềm, không nền; tự hiện trong fullscreen.
- Tắt: host về first child của `#below` — row full-width theo theme YouTube như v1.12.
- Chỉ dòng EN nhận pointer events để bôi đen/tra từ; vùng trống và dòng VI click xuyên qua play/pause. Ads/Nghe chép/không câu vẫn ẩn.
- Mount thủ công + keep-alive 1s reparent host khi YouTube xoá/di chuyển; đổi setting reparent ngay.
- Không chỉnh offset/kích thước, không tự né YouTube CC, không miniplayer/Shorts riêng, không lưu câu/bản dịch.

## 12.2. V1.17 — Style phụ đề EN/VI + placement mặc định dưới video

- Đổi **mặc định placement** về row dưới player cho profile mới/thiếu `Settings.pageSubtitleInVideo`; overlay trong video thành opt-in. Profile v1.16 đã lưu `true` được giữ nguyên, không migration lật; v1.16 overlay là lịch sử, không còn là current default.
- Thêm tab **Phụ đề** (Cài đặt còn sáu tab): preview **Trong video / Dưới video**, master **Phụ đề trên trang** + placement **Phụ đề trong video**, card EN/VI, nền auto/custom, **Khôi phục mặc định** từng dòng và **Khôi phục tất cả**. Tab **Học** chỉ còn **Tự cuộn transcript**.
- Style toàn cục `Settings.pageSubtitleStyle` (không theo video): font preset YouTube/Nunito/Bangers/Serif/Mono, weight 300–900, italic, màu auto/custom (picker + hex), size 75–160%, shadow auto/custom 0–100, background auto/custom + màu + opacity. Auto giữ look v1.16 (overlay trắng/shadow 60/trong suốt; row text-primary/text-secondary/không shadow/nền YouTube); custom áp cả hai surface, background custom ép auto text trắng và bỏ viền row; màu dòng đã chọn thắng.
- Preview thanh dưới theo theme Sáng/Tối của Cài đặt, khởi tạo theo placement hiện tại; style ghi debounce ~150ms, flush khi đóng Cài đặt, panel ẩn (`pagehide`/`visibilitychange`) hoặc unmount, click thắng lần đọc index chậm; reset không đổi master/placement; Bangers chỉ có weight 400 thật (hint).
- Thanh tab cuộn ngang ở panel ~280px và giữ tab active trong tầm nhìn; không thêm permission, outbound text hay storage per-video. Version `1.17.0`.


## 12.3. V1.26–V1.34 — Lookup gọn, provider tự cấu hình, RiffEcho, Gemini, audio, game Tây Du Ký

- **V1.26 (issue #93):** lookup chỉ còn host `dictionaryapi.dev` cho definition/phát âm; nghĩa VI chạy on-device khi gói sẵn có, hoặc qua provider AI theo nguồn dịch hiệu lực; cache page/panel/popup theo chữ ký AI; không tải gói từ lookup và không gọi AI ngầm.
- **V1.27 (issue #94, version 1.27.0):** thêm preset AI **manual** OpenAI-compatible — Base URL + Model ID, API key tuỳ chọn, optional host permission theo từng origin (HTTPS, hoặc HTTP trên localhost/127.0.0.1), không catalog/usage/effort; cache bản dịch key thêm `baseUrl`; đổi endpoint thì xoá key cũ.
- **V1.28 (issue #95, version 1.28.0):** rebrand sản phẩm thành **RiffEcho**; gộp Cài đặt còn **bốn tab** Thiết lập chung → Dịch → Phụ đề → AI (Giao diện + Học + Tra từ vào Thiết lập chung), mặc định tab Thiết lập chung; **Sổ tay** thành skin mặc định và đứng đầu danh sách; popup có thêm ô tra từ nhanh + `/btw` chat không context (chỉ câu hỏi + lịch sử, prompt cố định, bộ nhớ popup); icon mới là chữ R viết tay trên giấy Sổ tay; store assets/listing/privacy/README làm lại theo tiếng Việt-first. Cài đặt Dịch chỉ probe readiness khi tab đó được mở; mở popup/lookup/chat không đọc player/caption.
- **V1.29 (version 1.29.0):** thêm provider **Google Gemini** làm provider mặc định qua surface OpenAI-compatible `generativelanguage.googleapis.com/v1beta/openai`; catalog tĩnh `gemini-3.5-flash-lite` (mặc định), `gemini-3.8-flash`, `gemini-4-hydrogen`; effort Thấp/Vừa/Cao, không có **Tắt**, không card usage; key riêng `ai:key:gemini`; host permission `generativelanguage.googleapis.com`; giá catalog để trống vì Gemini không trả giá.
- **V1.30 (version 1.30.0, #106/#107/#109/#111/#112/#113/#114):** thay **Chấm điểm take** bằng **Máy nghe** live: background mint ephemeral token qua host Gemini, panel stream PCM16 16 kHz lên Gemini Live (`gemini-3.5-transcribe-live`) từ đúng take, hiện interim/final text, không score/percentage/word diff/so câu đích, không lưu audio/transcript; Cài đặt → AI → Âm thanh có provider/model live và Google TTS opt-in (30 giọng, `gemini-3.8-flash-lite-tts` mặc định / `gemini-3.8-flash-tts`, fallback on-device); lookup tới 500 ký tự, cụm/câu bỏ dictionary; Nghe chép bỏ qua `[music]`/`♪…♪`. Không thêm host/permission.
- **V1.32 (version 1.32.0, spec #118, tickets #119–#126):** thêm **lớp game Tây Du Ký** cho Nghe chép — mỗi câu đã tính là một trong **81 kiếp nạn / 9 chặng**, boss mỗi 9 kiếp nạn (sống thì counterattack và không mở trang, gục thì mở trang chân kinh), **81 dòng ngộ**, 9 trang chân kinh + trang tổng kết full/partial trong **Tàng Kinh Các** read-only, **Hành trình** với 4 companion, **Thỉnh Kinh** ở 81 giữ cấp/XP/chuỗi/trang/ngộ, **Xoá hành trình**, HUD/stage/banner CSS tôn trọng reduced motion, share PNG 1080×1350 local. Profile toàn cục `game:dictation`, `Settings.dictationGame` mặc định bật; game chỉ đọc diff Nghe chép, không re-check/đổi accuracy/reveal/retry/skip; không server/account/PvP, không thêm permission/host/outbound path.
- **V1.33 (version 1.33.0, spec #128, tickets #129–#132/#135–#136):** đơn giản hoá Luyện thành **card một câu** (**Nghe mẫu / Ghi âm / Nghe giọng mình / Thử lại / Kiểm tra** + hàng **Câu trước / Câu sau / Bỏ qua**), bỏ ba bước/A-B-A/take 2/Đạt-Luyện lại/gate nghe/duration delta; **Máy nghe** mặc định là Chrome on-device (audio không rời máy, gói tiếng Anh chỉ tải từ tab **Nói** (nay là Luyện tập)) với Gemini là opt-in **Ưu tiên AI**; thêm tab **Nói** thứ năm; **Kiểm tra** so transcript đã chốt với câu đích bằng word-level diff dùng chung Nghe chép (text-match, không phải điểm phát âm) và commit một lượt game Tây Du Ký trên cùng hành trình `game:dictation`, dedupe theo video+câu mỗi phiên panel giữa hai mode; game tắt vẫn hiện diff. Content pass #135 viết lại 81 ngộ ≤110 ký tự + 9 trang kinh, đổi `Kinh Hạn Chót` / `Vua Hạn Chót` / `Tiểu Yêu Hạn Chót`; không thêm permission/host/storage key/outbound path.
- **V1.33.1 (version 1.33.1, PR #138):** đổi chủ đề 9 chặng sang công sở / họ hàng / giao tiếp / làm người lớn (Kinh Thử Việc, Để Mai, Bao Giờ Cưới, Đã Xem, Deadline, Họ Hàng, Giả Trân, Chữa Lành, Làm Người Lớn) cùng danh hiệu/taunt boss; viết lại 81 ngộ (≤110 ký tự) bằng giọng tự nhiên mượn slang trend; mỗi trang chân kinh và trang `final` thành **truyện ngắn** 4–6 đoạn kết bằng dòng **Tâm pháp** (`moral`), share PNG dùng Tâm pháp; bỏ guard từ tiếng Anh (deadline/OT được phép), guard IP mở rộng sang chuỗi chặng/boss. Không đổi storage/permission/outbound.
- **V1.34 (target version 1.34.0, spec #139, tickets #140–#146) — Quyển 2 "Hậu Thỉnh Kinh" · trạng thái: đã merge vào `main` qua PR #147 (2026-12-12, merge commit `7e40345`), phát hành cùng version 1.35.0 với Quyển 3**: thêm khái niệm **quyển** — Quyển 1 giữ nguyên, **Quyển 2** có 9 chặng/boss mới (Bình Đỉnh Sơn → Thông Thiên Hà: lên làm sếp, sau cưới, làm cha mẹ, mua nhà, bố mẹ lên mạng, AI vào công ty, hưu non, họp lớp, tuổi 40), 9 truyện + 81 ngộ + trang tổng kết *Chân Kinh Đủ Chỉ Tiêu*, 9 portrait vector gốc, companion có mặt từ đầu; quyển đang chơi = `min(runs+1, số quyển)` (lúc ship v1.34 ván 3+ chơi lại Quyển 2; từ v1.35 quyển cuối là Quyển 3); Tàng Kinh Các chọn theo quyển, share PNG Quyển 2 có tên file/stamp riêng; `RIFFECHO_PERFECT` mở mọi quyển, thêm `RIFFECHO_QUYEN`; schema `game:dictation` vẫn `version: 1`, id có tiền tố `q2-`, cap 20 trang / 162 ngộ (từ v1.35: 30 / 243). Quyển 3 được làm ở V1.35. Không thêm permission, host, storage key hay outbound path.
- **V1.35 (version 1.35.0, spec #148, tickets #149–#151) — Quyển 3 "Truyền Kinh" · trạng thái: đã merge vào `main` qua PR #152 (2026-12-12, merge commit `c6d7efa`), phát hành version 1.35.0**: thêm **Quyển 3** — phần đời 41→62 tuổi của bần tăng, từ mắt lão tới về hưu — với 9 chặng/boss mới hoàn toàn (Hoàng Phong Lĩnh → Kinh Cức Lĩnh: dấu hiệu tuổi, bố lên mạng, mùa thi, con vào đại học, khám sức khỏe/hội thảo, tour trung niên, đám cưới con, trông cháu, về hưu), 9 truyện + 81 ngộ + trang tổng kết *Chân Kinh Truyền Lại* (nhại hồi 100), 9 portrait vector gốc, bốn companion có danh hiệu mới (Sư Phụ Lên Chức Ông, Chiến Mã Chở Cháu, Chủ Quán Ham Vui, Bạn Già Trầm Tính) có mặt từ đầu; luật quyển giữ nguyên nhưng quyển cuối giờ là Quyển 3 — ván 3 chơi Quyển 3, ván 4+ chơi lại Quyển 3 và vẫn mở id Quyển 3 còn thiếu; người chơi cũ `runs ≥ 2` vào thẳng Quyển 3, giữ mọi thứ đã có nhưng id `q2-…` còn thiếu không còn nhặt được khi chơi bình thường; thẻ Thỉnh Kinh đếm `x/27 trang · y/243 ngộ`; schema `game:dictation` vẫn `version: 1`, id `q3-…`, cap 30 trang / 243 ngộ, `q4-…` bị từ chối, rủi ro hạ phiên bản như v1.34; thêm Quyển 3 chỉ là data + art + một dòng đăng ký, không sửa engine; bundle background/lookup/page-subtitle không đổi kích thước. Quyển 4 trở đi để sau. Không thêm permission, host, storage key hay outbound path.

## 12.4. V1.36–V1.43 và app mobile

Từ đây extension và mobile phát hành riêng, số phiên bản không đi cùng nhau. Chi tiết từng bản nằm ở [GitHub Releases](https://github.com/nam278/riffecho/releases).

- **V1.36–V1.37 (2026-12-13):** tra từ trên phụ đề ở trang YouTube thì video dừng, đóng ô tra thì phát tiếp; dịch AI kèm thêm câu liền sau làm ngữ cảnh.
- **V1.38–V1.39 (2026-12-14):** phát âm khi tra từ dùng Gemini độc lập với provider ở tab AI, cấu hình ở tab **Nghe & Nói** (nay là **Luyện tập**).
- **V1.40 (2026-12-14):** **Giải thích câu này** từ chữ đang chọn; câu trả lời AI lưu trong cache trên máy. V1.40.1: phụ đề trong video neo sát đáy, dòng VI nghiêng theo mặc định.
- **V1.41 (2026-12-24):** phụ đề tự động gộp thành câu trọn ý, chấm nới lỏng, giữ bản ghi khi đổi tab; Tây Du Ký có trận đấu mới (boss 400 HP, combo, nộ, ba chiêu, XP chỉ tăng) và bộ sưu tập thẻ ngộ, bỏ nhiệm vụ ngày. V1.41.1: popup gọn một dòng, tốc độ nghe giống nhau ở Luyện và Nghe chép.
- **V1.42 (2026-12-24):** `/btw` có nút chép từng tin nhắn và **Tạo context luyện nói** để mang sang app chat khác.
- **V1.43 (2026-12-25, spec #261):** chế độ thứ tư **Mẫu câu**, có provider, model và mức suy nghĩ riêng; tab cài đặt thứ tư đổi tên thành **Luyện tập**.
- **V1.44–1.45 (2026-12-25 → 2027-01-01):** nút **Hỏi AI** cạnh ô tra từ; engine **TinyASR** on-device tuỳ chọn (~35 MB từ GitHub raw) và nhập câu hỏi `/btw` bằng giọng ở mọi surface; mobile 1.10.0.
- **V1.46 + mobile 1.11.0 (2027-01-01):** **Kitten TTS 2 Nano** on-device cho phát âm lookup với 10 giọng, model ~29 MB tải một lần từ Hugging Face, ưu tiên `Gemini → Kitten → hệ thống`, extension chạy trong `offscreen` document; font UI đổi sang **Inter**, đặt Inter làm mặc định phụ đề và thêm vào preset (vẫn giữ YouTube/Nunito; profile cũ đã lưu `youtube` giữ nguyên); lookup/giải thích không đóng khi cuộn; sửa card giải thích câu, Select mobile tránh safe-area và độ phản ứng settings Máy nghe/TinyASR.
- **V1.46.1 + mobile 1.11.1 (2027-01-01):** card lookup/giải thích bám theo vị trí chữ hoặc ô nhập khi cuộn trang/transcript hoặc resize; mobile đưa hai nút **Giải thích câu này** / **Tra từ cụm này** về cùng một hàng hai cột; không thêm permission, schema hay outbound path.
- **V1.47.0 + mobile 1.12.0 (2027-01-02):** mobile Xem có thêm **thanh phụ đề dưới video** (mặc định) cạnh overlay trong video, giữ câu qua khoảng lặng; phụ đề mặc định đồng bộ màu/weight transcript, font **Nunito**, VI nghiêng, cỡ dưới video trên mobile bằng transcript (16/14px), overlay giảm nhẹ (mobile 16/13px tại ~360px; extension `clamp(16px,1.5vw,26px)` / `clamp(13px,1.1vw,18px)`); thêm `Settings.transcriptStyle` cho typography transcript; Cài đặt bốn tab đồng bộ extension/mobile (nhóm chung, card Phụ đề/Transcript thu gọn, `/btw` prompt ẩn khi tắt, nhóm Dữ liệu AI); nút phát âm mobile có spinner/pulse và nút loa **Giải thích câu** nằm trong hàng câu; không thêm permission, storage key hay outbound path.
- **Mobile 1.13.0 (build 38, 2027-01-02):** phụ đề Xem chạm từ tra từ ở cả thanh dưới và overlay; thanh dưới trong suốt theo nền theme/skin app, EN/VI/border theo token app; video 16:9 đầy chiều ngang, chặn 45dvh ở landscape thấp; Focus ở Player ẩn chrome (giữ hàng Dịch/Giải thích/AI/hẹn giờ ở Xem), chạm mép hiện lại, nút nổi **Thoát tập trung** góc dưới phải; **Trình duyệt dịch** thêm **Tra từ** + **Hỏi AI** nhanh (`/btw`, không ngữ cảnh video) ở header, bỏ nút mở trình duyệt ngoài ở header (giữ ở màn lỗi), ẩn thanh tab dưới và không có Focus; dịch VI hiện ở hàng Luyện và thẻ Nghe chép sau khi kiểm tra/lộ đáp án (không gửi thêm ngữ cảnh ẩn). Không thêm permission hay đổi schema; đường text opt-in mới là `/btw` nhanh ở màn bài.
- **V1.49.0 + mobile 1.15.0 (build 40, 2027-01-02):** nâng cấp **Giải thích câu** (4 mục, mức tự khai A1–C2 trong Cài đặt → AI, cache v2, **Giải thích khác** không ghi đè cache), thêm **Quiz hiểu bài** (`Hỏi tôi 3 câu` cố định ở Xem cả hai app, tối đa 5 câu, chấm local, không lưu), **RiffExtras** (mẹo phát âm, phrase chips >10s) + phím tắt Luyện (extension + bàn phím cứng mobile), cập nhật catalog Gemini (`gemini-transcribe-live-1` mặc định, giữ model cũ, giá + note tăng giá 01/01/2027, Mẫu câu mặc định `gemini-3.5-flash-lite`); mobile-only ghim dòng Học (`mobile:pins`); thêm đường text quiz (≤5 câu) vào privacy/README; nhảy chương chưa làm (thiếu metadata).
- **V1.50.0 extension-only (#281–#291, 2027-01-02):** thêm **phụ đề ngoài** trên trang HTML5 `<video>` ngoài YouTube (kể cả iframe): nút ngang **Phụ đề** + popover ~480px + overlay 2 dòng, file `.srt`/`.vtt`/`.zip`, tìm online song song SubDL/OpenSubtitles (key tuỳ chọn) + MySubs/OpenSubtitles v3 (keyless qua Cinemeta), Chính/Phụ + lệch thời gian riêng, lưu theo URL trang đã chuẩn hoá trong IndexedDB `riffecho-external-subtitle`, **Cài đặt phụ đề ngoài** trong popover (style riêng 125% độc lập YouTube, cách đáy 0–50%, key, Dịch AI riêng với **Tải danh sách model** tường minh, xoá đã lưu), main Settings chỉ còn công tắc **Phụ đề ngoài**; thêm host permissions `api.subdl.com`, `dl.subdl.com`, `*.opensubtitles.com`, `mysubs.org`, `opensubtitles-v3.strem.io`, `v3-cinemeta.strem.io`, `*.strem.io` và field strict schema `externalSubtitle*`/`aiExternalSubtitle*` (Merge Danger); mobile không có surface này.
- **V1.48.0 + mobile 1.14.0 (build 39, 2027-01-02):** virtual list (`@tanstack/react-virtual`) cho transcript > 80 câu ở extension (`SegmentList`) và mobile (`SentenceList`, `XemTranscript` tách khỏi `Player`); hàng active/neo lookup luôn mounted để tự cuộn và card bám chữ, ≤ 80 câu giữ DOM cũ; không thêm permission, storage key, setting hay outbound path; thêm dependency `@tanstack/react-virtual` v3 ở cả hai app.
- **Mobile 1.16.0 (build 42, 2027-01-02):** card Học (Gần đây, kể cả Tiếp tục học) có nút ghim/xoá xếp dọc 44pt bên phải, ảnh thu nhỏ `min(6rem,22vw)`, tiêu đề video tối đa 3 dòng và tên playlist tối đa 2 dòng để đỡ bị cắt; mobile lưu tối đa **100 video** (hạ từ 200) và **Gần đây** phân trang 10 dòng/trang với **Trang trước** / **Trang x/y** / **Trang sau** (Tiếp tục học vẫn trên cùng); privacy docs (`store/`) và mobile-spec đồng bộ hạn 100 + phân trang; tiêu đề video ở Xem giữ nguyên vị trí cũ trên header. Không thêm permission, schema hay outbound path.
- **Mobile 1.0–1.9 (2026-12-13 → 2026-12-25):** Xem, Luyện, Nghe chép và game (1.0); tìm YouTube, **Trình duyệt dịch**, phụ đề trong video, **Phát nền ở Xem**; tìm kênh (1.7); tìm playlist, playlist đang học, hàng chờ, **Tự chuyển video**, **Hẹn giờ tắt** (1.8); **Mẫu câu** (1.9). Hành vi: [`mobile-spec.md`](mobile-spec.md). Còn lại trước khi lên store: ký bản và tài khoản Apple/Google.

## 13. Nền tảng sau v1.12

- **AI lookup:** tra từ/cụm theo ngữ cảnh bằng provider BYOK; vẫn giữ dictionary cho phiên âm/definition, AI thay phần nghĩa VI khi bật.
- **Nói đuổi (shadow đồng thời):** run 20–60s, cần tai nghe, không thu hoặc thu có cảnh báo.
- **Session 8–10 phút:** 2–3 riff ôn + 2–3 riff mới + summary.
- **Persist 1 take mốc/riff** (IndexedDB, ≤60s, xoá sau 30 ngày) + weekly recap.
- **Phrase chips:** riff > 10s chia 2–3 cụm theo pause; loop từng cụm.
- **Ẩn chữ:** toggle + “chỉ hiện khi pause” cho Xem/Luyện (Nghe chép đã ẩn đáp án mặc định).
- **Tip tiếng Việt theo riff:** đuôi / trọng âm / nối; onboarding 3 thẻ.
- **Keyboard shortcuts:** Space/S/A/D/Q/R/Esc khi panel focused.
- **Virtual list** (`@tanstack/react-virtual`) — đã xong #276 (2027-01-02): bật khi transcript > 80 câu cho `SegmentList` (extension) và `SentenceList` + `XemTranscript` (mobile), hàng active/lookup luôn mounted; ≤ 80 câu giữ DOM cũ.
- **Offscreen recording** nếu cần sống sót khi đóng panel.

## 14. Sau nền tảng

- Drill ngữ điệu: so contour cao độ với bản gốc.
- Drill cụm từ: tách collocation từ riff (một phần đã có qua **Mẫu câu**, V1.43).
- Chấm điểm phát âm word-level/phoneme-level (Azure/Whisper) — chỉ khi có bằng chứng và UI cho phép bỏ qua.
- Đồng bộ tiến độ qua tài khoản.
- Bản web/mobile dùng chung `lib/` — app mobile có spec riêng tại [`mobile-spec.md`](mobile-spec.md).

## 15. Ngoài phạm vi

- Tải video hoặc tách audio khỏi YouTube.
- Dịch sang ngôn ngữ đích khác tiếng Việt.
- Chia sẻ giữa người dùng.
- Backend RiffEcho hoặc tài khoản; API key AI là BYOK opt-in, phụ đề ngoài có key SubDL/OpenSubtitles tuỳ chọn còn MySubs/OpenSubtitles v3 không cần key.
- Live stream.
