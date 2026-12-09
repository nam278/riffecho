---
title: RiffEcho Product Overview
status: current
last_updated: 2026-12-09
document_type: product-overview
---

# RiffEcho Product Overview

## 1. Sản phẩm làm gì

RiffEcho là Chrome extension (Manifest V3) để luyện tiếng Anh cho người Việt bằng cách **lặp lại những đoạn lời nói thật, ngắn** lấy từ video YouTube.

Một **riff** là một đoạn **4–12 giây** (target 4–8 giây). Người dùng mở một video bất kỳ, panel lấy caption và chia thành từng câu, chọn một câu, nghe nó phát một lượt, bấm phát lại khi cần, ghi âm giọng mình, rồi nghe lại và so với bản gốc. Panel luyện chạy trong **Chrome side panel** hoặc **dock trong trang YouTube** (v1.24, mở từ popup **Hiện trên trang**); cả hai render cùng app và chỉ một surface hoạt động tại một thời điểm. Bản dịch EN–VI là tuỳ chọn, mặc định tắt; nguồn AI là BYOK opt-in. Chế độ **Xem** (mặc định) cho phát liên tục như YouTube, highlight câu đang phát và bấm câu để tua; chế độ **Nghe chép** nghe từng câu, gõ lại và chấm word-level diff. Bôi đen một từ/cụm trong transcript để tra nghĩa. Từ v1.30, khi cấu hình Google Gemini, **Luyện** có **Máy nghe** hiện chữ live trong lúc ghi âm (không chấm điểm) và lookup card có thể phát âm bằng Google TTS tuỳ chọn.

V1.10 có ba chế độ: **Xem** chỉ đọc–nghe, không ghi âm; **Luyện** drill bằng **Nhắc lại (repeat-after)** — nghe hết riff rồi nói; **Nghe chép** nghe một câu rồi gõ lại, ẩn đáp án tới khi kiểm tra/xem, không ghi âm. V1.11 thêm **thanh phụ đề đọc-only** trên trang YouTube, hiện câu đang phát (EN, kèm VI nếu bật dịch); v1.12 làm thanh này **độc lập với panel** — tự fetch caption, theo player clock, dịch đủ nguồn (kể cả AI qua background), tra từ được trong thanh, chạy tiếp khi đóng panel. V1.16 từng đặt thanh **trong player như caption YouTube**; v1.17 đổi **mặc định về row dưới player** cho profile mới/thiếu setting và giữ overlay trong video làm opt-in (profile đã lưu `true` không bị đổi), đồng thời thêm tab **Phụ đề** để chỉnh style EN/VI + nền cho cả hai surface. Thanh không có điều khiển, không seek. Cài đặt gom trong một dialog **năm tab** (Thiết lập chung → Dịch → Phụ đề → Nói → AI); từ v1.22 cùng bộ tab này mở thành popup khi click icon, kèm nút mở side panel, và từ v1.28 popup có thêm ô tra từ nhanh + `/btw` chat không kèm video. Kiểu **Sổ tay** là mặc định và đứng đầu danh sách skin từ v1.28. Tra từ chạy cả trên transcript, trong thanh phụ đề lẫn bất kỳ trang web nào. V1.23 thêm **kiểu viền** YouTube (Drop Shadow mặc định trong player) + độ đậm viền cho phụ đề. V1.24 thêm **panel trong trang**: từ v1.24 popup có thêm **Hiện trên trang** để dock chính app `sidepanel.html` bên phải watch page (full height, kéo 320–560px, nhớ width, đóng/rời watch thì unmount, không auto-open); side panel Chrome ở trạng thái dormant khi panel in-page đang chạy, nên chỉ một surface poll/loop/ghi âm. Iframe mang `allow="microphone; translator; on-device-speech-recognition"`: Permissions-Policy chặn micro có fallback ghi trong side panel Chrome, on-device translation giữ parity với side panel, và on-device speech recognition bị chặn cũng đưa ra handoff **Ghi trong side panel Chrome** thay vì fallback ngầm. V1.25 thay kiểu Gọn bằng bộ năm skin Comic/Phòng thu/Sổ tay/Tạp chí/Băng từ, mỗi skin có bảng màu, typography, border/shadow và radius riêng cho cả sáng/tối; profile cũ lưu `minimal` tự chuyển sang Phòng thu, không mất setting. V1.26 làm tra từ nhẹ hơn: chỉ `dictionaryapi.dev` cho definition, nghĩa VI chạy on-device hoặc qua AI theo nguồn dịch, cache theo chữ ký AI. V1.27 thêm provider AI **manual** OpenAI-compatible (Base URL + Model ID, key tuỳ chọn, quyền theo origin) bên cạnh OpenCode Go. V1.28 rebrand sản phẩm thành **RiffEcho**, gộp Cài đặt còn bốn tab, đưa tra từ nhanh + `/btw` không context vào popup, đặt **Sổ tay** làm skin mặc định và thay icon bằng chữ R viết tay trên giấy Sổ tay. V1.29 thêm provider **Google Gemini** làm provider mặc định qua surface OpenAI-compatible (catalog tĩnh, không usage card, model `gemini-3.5-flash-lite`) bên cạnh OpenCode Go và endpoint tự cấu hình. V1.30 thay **Chấm điểm take** bằng **Máy nghe** live Gemini (audio stream khi ghi âm, không score/word diff), thêm Google TTS opt-in cho tra từ (30 giọng, hai model, fallback on-device), nâng lookup lên 500 ký tự (cụm/câu bỏ dictionary) và bỏ qua `[music]`/`♪…♪` khi so khớp Nghe chép. V1.32 thêm **lớp game Tây Du Ký** cho Nghe chép: mỗi câu đã chép là một kiếp nạn trên hành trình **81 kiếp nạn / 9 chặng**, cứ 9 kiếp nạn gặp boss chặng, hạ boss mở một trang **chân kinh**, mỗi câu mở một dòng **ngộ**, và **Tàng Kinh Các** đọc lại 9 trang + 81 ngộ + trang tổng kết (full/partial) kể cả khi game tắt; **Hành trình** có bản đồ chặng/boss/companion, **Thỉnh Kinh** ở 81 giữ cấp/XP/chuỗi/trang/ngộ rồi bắt đầu ván mới, **Xoá hành trình** chỉ xoá profile game, và **Chia sẻ** xuất PNG 1080×1350 local. Game chỉ là lớp trình bày trên diff Nghe chép (không re-check, không đổi accuracy/reveal/retry/skip), mặc định bật, lưu một profile `game:dictation`, không server/tài khoản/PvP và không thêm permission/host/outbound path. **Nói đuổi (shadow đồng thời)** để sau. Hạ tầng được thiết kế quanh riff — segment, loop, ghi âm, lưu trữ — để các kỹ thuật sau chỉ là thêm một chế độ.

## 2. Ai dùng và để làm gì

| Người dùng | Họ làm gì | Họ cần gì |
| --- | --- | --- |
| Người tự học tiếng Anh | Chọn câu, nghe lặp, nói lại, so giọng | Vòng drill ngắn, không thao tác tua thủ công |
| Người luyện phát âm | So bản ghi với bản gốc từng câu | Ghi âm sạch, nghe lại ngay, đánh dấu câu tốt/chưa tốt |

Không server, không tài khoản RiffEcho, không chi phí vận hành cho các nguồn miễn phí. Transcript, bản ghi, tiến độ, bản dịch on-device/YouTube nằm trên máy. Bốn đường text ra ngoài và một đường audio đều opt-in, có disclosure: tra từ gửi chữ đã chọn tới `dictionaryapi.dev` (nghĩa VI chạy on-device hoặc qua provider AI khi bật); bản dịch AI gửi text của riff tới provider BYOK (OpenCode Go, Google Gemini hoặc endpoint OpenAI-compatible tự cấu hình) khi người học chọn nguồn AI hoặc bật **Ưu tiên AI trong Tự động**; `/btw` gửi câu hỏi và ngữ cảnh người học chọn (panel) hoặc chỉ câu hỏi + lịch sử chat (popup, không có video context) tới cùng provider đó; Google TTS chỉ gửi text lookup tới Gemini khi bật + bấm loa; **Máy nghe** mặc định chạy Chrome on-device và không gửi audio, chỉ stream audio take Luyện tới Gemini Live khi bật **Ưu tiên AI** và người học bấm ghi. API key AI lưu local, không sync; không lưu audio/transcript/TTS output.

## 3. Sản phẩm gồm những gì

RiffEcho là **một project duy nhất**, một repo, một extension. Các context tách biệt:

| Context | Trách nhiệm |
| --- | --- |
| Content script trên `youtube.com` | Tìm `#movie_player video`, đọc `currentTime`, play/pause/seek/rate, phát một lượt riff, phát hiện đổi video/ads/tab ẩn |
| Content script page subtitle | Dựng thanh phụ đề đọc-only trong Shadow DOM: mặc định row full-width dưới player, bật **Phụ đề trong video** thì overlay trong player; tự fetch caption qua background, theo player clock, dịch đủ nguồn, áp style EN/VI + nền toàn cục và tra từ trong thanh |
| Content script host panel in-page | Dựng host fixed bên phải watch page trong closed Shadow DOM, nhúng iframe `sidepanel.html?surface=in-page`, nút đóng + kéo width 320–560; không đọc/điều khiển player |
| Content script MAIN world | Đọc `ytInitialPlayerResponse` + `getAudioTrack` để lấy caption track và metadata |
| Background service worker | Message router, resolve tab, fallback fetch transcript, route open/close panel in-page, relay surface/width |
| Side panel (React) | Surface mặc định của app luyện: danh sách câu, loop, ghi âm, review, lưu trữ; lớp game Tây Du Ký (HUD/stage, Hành trình, Tàng Kinh Các, share PNG) đọc/ghi `game:dictation` local; dormant khi surface là in-page |
| Panel in-page (same React app) | App `sidepanel.html` dock trong trang YouTube qua iframe; parity 100% tính năng, chỉ một surface hoạt động |
| Toolbar popup (React) | Mirror Cài đặt **năm tab**; ô tra từ nhanh + `LookupStack` khi lookup hoặc `/btw` bật; `/btw` không context, chỉ trong bộ nhớ popup; hai nút **Mở side panel** / **Hiện trên trang**; không có video/drill state |
| Mic permission page | Xin quyền micro một lần từ extension origin |

Chi tiết kiến trúc và contract: [`projects/riff/design-spec.md`](projects/riff/design-spec.md).

## 4. V1 làm gì

1. Cài unpacked là dùng được trên video YouTube watch page có caption tiếng Anh.
2. Tự chia caption thành riff 4–12 giây (target 4–8); không có caption vẫn drill được bằng manual A/B.
3. Phát đúng một riff một lượt, dừng đúng chỗ; nghe lại bằng **Nghe mẫu**; không tự lặp hay chèn gap.
4. Ghi âm một take trong session; nghe giọng mình, nghe mẫu hoặc thử lại; thay take cũ, không auto-play.
5. Theo dõi tiến độ theo số lần ghi cho từng riff; Xem/Nghe chép là mode riêng.
6. Lưu video, segment, loop mark, progress trong `chrome.storage.local`.
7. Hoạt động xuyên navigation của YouTube SPA; xử lý ads/tab ẩn/video đổi.
8. Bật/tắt bản dịch EN–VI; chọn nguồn Tự động/On-device/YouTube/AI; ưu tiên track phụ đề VI có sẵn trước bản dịch máy của YouTube (mặc định bật); toggle **Ưu tiên AI trong Tự động** (v1.21, mặc định tắt) đưa AI vào sau track VI có sẵn và trước `tlang=vi`/on-device; danh sách hiện EN+VI và thanh dịch mảnh giữ control + hint nguồn/fallback. Nguồn AI là BYOK opt-in: cấu hình key/model/effort trong Cài đặt → AI, chỉ gửi text của riff, cache theo video.
9. Chuyển **Xem / Luyện / Nghe chép**: Xem phát liên tục, highlight câu đang phát, tự cuộn theo câu (bật/tắt), bấm câu để tua (mặc định); Luyện giữ drill repeat-after; Nghe chép có hàng đợi ẩn chữ, một lượt phát, chấm word-level diff, toggle từ thừa đầu/cuối trong **Cài đặt → Thiết lập chung** và summary, phiên chỉ trong bộ nhớ panel; đổi mode dừng sạch loop/ghi âm và giữ vị trí video.
10. **Cài đặt** trong panel, chia **năm tab** theo thứ tự Thiết lập chung → Dịch → Phụ đề → Nói → AI, mặc định Thiết lập chung: kiểu giao diện (**Sổ tay mặc định**, đứng đầu; Comic/Phòng thu/Tạp chí/Băng từ), sáng/tối, tự cuộn + trigger tra từ, phụ đề trên trang + placement + style EN/VI (font/weight/italic/màu/cỡ/kiểu viền + độ đậm) + nền, bản dịch, Máy nghe (Ưu tiên AI, gói on-device, key/model Gemini), và AI. Áp dụng ngay, lưu local; thanh tab cuộn ở panel hẹp. Từ v1.22 click icon extension mở **popup Cài đặt** cùng năm tab; tab Dịch **chỉ khi được mở** mới probe readiness read-only (video đang mở, track VI native/`tlang=vi`, AI key, gói on-device) để hiện đúng nguồn **Tự động** và status/hint ngay trong popup; mở popup/lookup/chat không đọc player hay caption. Từ v1.24 popup có hai nút surface **Mở side panel** và **Hiện trên trang**; từ v1.28 có ô tra từ nhanh và `/btw` chat không context.
11. **Tra từ/cụm từ**: bôi đen text EN trong transcript hoặc trên bất kỳ trang web (click đúp một từ là tuỳ chọn) → card nghĩa VI; từ đơn có phiên âm/definition/ví dụ từ `dictionaryapi.dev`; nghĩa VI lấy từ AI tường minh → `auto` + Ưu tiên AI → on-device `available` → hint (không tự tải gói, không gọi AI ngầm); phát âm mặc định bằng TTS trên máy, hoặc Google TTS khi bật + có key (fallback on-device); cụm/câu tới 500 ký tự bỏ dictionary; cache session, lỗi có Thử lại.
12. **`/btw` chat hỏi AI**: bật trong Cài đặt → AI. Trong panel, gõ `/btw` ở ô tra từ để mở chat (drawer ở panel hẹp, dialog ở panel rộng), chọn ngữ cảnh Không/Câu này/Cả video một lần, hỏi nối tiếp tối đa 12 lượt theo từng video trong phiên panel; system prompt tuỳ chỉnh (mặc định + khôi phục mặc định, đóng băng theo cuộc chat). Trong popup, `/btw` mở chat nhanh không có video context, dùng prompt cố định, chỉ gửi câu hỏi + lịch sử chat, sống trong bộ nhớ popup và huỷ khi popup đóng. Cả hai không lưu storage, dùng key/model/effort AI hiện tại.
13. **Thanh phụ đề trên trang**: content script riêng dựng strip đọc-only trong Shadow DOM, mặc định row full-width dưới player (bật `Settings.pageSubtitleInVideo` để overlay trong player ở vị trí caption YouTube), hiện câu đang phát; EN luôn, VI khi bản dịch đã sẵn sàng. Thanh **độc lập với panel**: tự fetch caption qua background, theo player clock, dịch YouTube/on-device/AI (AI qua background, key không rời storage) và tra từ được trong thanh. Row dưới theo theme YouTube; overlay dùng chữ trắng, viền Drop Shadow kiểu YouTube, tự hiện trong fullscreen. Tab **Phụ đề** chỉnh font/weight/italic/màu/cỡ/kiểu viền + độ đậm cho EN/VI và nền dùng chung, preview theo placement, reset từng dòng/tất cả. Master `Settings.pageSubtitle` (mặc định bật) tắt trong **Cài đặt → Phụ đề**; ẩn ở Nghe chép/ads/không có câu. Đóng panel không ảnh hưởng; không click-to-seek, không điều khiển player.
14. **Panel in-page (v1.24)**: **Hiện trên trang** trong popup mở chính app `sidepanel.html` trong iframe, dock bên phải YouTube watch page, full chiều cao, kéo 320–560px và nhớ width; đóng/rời `/watch` unmount, không auto-open. Chỉ một surface chạy controller: side panel Chrome dormant khi in-page. Iframe mang `allow="microphone; translator"` để mic và on-device translation hoạt động; Permissions-Policy chặn micro có fallback **Ghi trong side panel Chrome**. WAR chỉ thêm `sidepanel.html` cho YouTube; không thêm permission/host permission/outbound path.
15. **Máy nghe + Google TTS (v1.30; engine chọn ở v1.33)**: **Máy nghe** mặc định chạy Chrome nhận dạng trên máy (`processLocally`, audio không rời máy, cần gói tiếng Anh tải từ **Cài đặt → Nói** khi bấm **Tải gói tiếng Anh**); bật **Ưu tiên AI** trong tab **Nói** để dùng Google Gemini Live — chỉ khi toggle đó bật và có key Google Gemini thì audio của take mới stream lên Gemini. Cả hai engine hiện interim/final text và không chấm điểm; Google TTS cho lookup bật trong Cài đặt → AI với giọng/model. Token live do background mint, key không vào WebSocket URL; không thêm host/permission, không lưu audio/transcript/TTS output; lỗi live không chặn bản ghi local, lỗi TTS fallback giọng máy.
16. **Game Nghe chép Tây Du Ký (v1.32)**: mỗi câu đã tính là một **kiếp nạn** (0→81) trên **9 chặng**, boss mỗi 9 kiếp nạn (9, 18, …, 81), boss sống counterattack và không mở trang, boss gục mở trang **chân kinh** của chặng; mỗi kiếp nạn mở một dòng **ngộ** (81 dòng), check 81 luôn mở trang **tổng kết** full/partial. HUD gọn trên card Nghe chép có stage theo lượt, XP/cấp/chuỗi và banner chặng/boss; **Hành trình** có bản đồ chặng + 4 companion (Đường Tăng từ đầu, Bạch Long Mã sau chặng 2, Trư Bát Giới sau chặng 3, Sa Tăng sau chặng 4); **Tàng Kinh Các** là trang riêng read-only (2 tab Trang kinh/Ngộ, reader, mở được từ HUD/Hành trình/Cài đặt kể cả khi game tắt); **Thỉnh Kinh** ở 81 reset hành trình nhưng giữ cấp/XP/chuỗi/trang/ngộ, **Xoá hành trình** chỉ xoá profile game; **Chia sẻ** xuất PNG 1080×1350 local. `Settings.dictationGame` mặc định bật, profile ở `game:dictation`; game chỉ là lớp trình bày trên diff Nghe chép (không re-check/không đổi accuracy, reveal/retry/skip/translation/playback/lookup), không server/tài khoản/PvP và không thêm permission/host/outbound path.

## 5. V1 không làm gì

- Chấm điểm phát âm tự động.
- Nói đuổi (shadow đồng thời) — sau v1.10.
- Session 8–10 phút — sau v1.3.
- Persist bản ghi — v1 chỉ 2 take trong session.
- Dịch sang ngôn ngữ khác tiếng Việt; IPA/phiên âm; chấm điểm phát âm.
- Đồng bộ đám mây, tài khoản, chia sẻ.
- PvP/ghost duel/online play, account/server/matchmaking/leaderboard hay chia sẻ qua server/URL (game chỉ share PNG local); profile/journey game per-video; game layer cho Xem/Luyện; nội dung kinh do AI sinh.
- Lưu từ/cụm vào vocab list; Alt+click; từ điển offline.
- Mobile / Safari.
- Tải video hoặc tách audio khỏi YouTube.
- Các drill khác ngoài Nhắc lại (Xem và Nghe chép là chế độ, không phải drill).
- Overlay điều khiển tự do trên trang YouTube ngoài panel in-page v1.24; thanh phụ đề chỉ đọc, không nhận click/seek hay điều khiển player (tra từ trong thanh là lookup, không phải điều khiển). Panel in-page chỉ có trên watch page, không reflow trang, không đồng bộ take giữa hai surface, không auto-open, không có trong fullscreen.

## 6. Đọc tiếp

| Bạn cần | Đọc |
| --- | --- |
| Bức tranh project | [`projects/riff/README.md`](projects/riff/README.md) |
| V1 gồm gì, còn gì để sau | [`projects/riff/roadmap.md`](projects/riff/roadmap.md) |
| Hành vi và kiến trúc chi tiết | [`projects/riff/design-spec.md`](projects/riff/design-spec.md) |
| Luồng drill end-to-end | [`flows/drill-loop.md`](flows/drill-loop.md) |
| Thuật ngữ | [`glossary.md`](glossary.md) |
