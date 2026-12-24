---
title: RiffEcho Design Spec v1.35.0
status: current
last_updated: 2026-12-12
document_type: reference
---

# RiffEcho — Design Spec

**Ngày:** 2026-12-01
**Phiên bản:** 1.35.0 — Luyện thành **card một câu** (**Nghe mẫu / Ghi âm / Nghe giọng mình / Thử lại / Kiểm tra** + hàng **Câu trước / Câu sau / Bỏ qua**), bỏ ba bước, A/B/A, take 2, Đạt/Luyện lại, gate nghe trước và duration delta; **Máy nghe** mặc định là Chrome nhận dạng trên máy (audio không rời máy, gói tiếng Anh tải từ tab **Nói**), Gemini chỉ opt-in qua **Ưu tiên AI**; **Kiểm tra** so transcript đã chốt với câu đích bằng đúng word-level diff của Nghe chép — text-match, không phải điểm phát âm — và commit một lượt game Tây Du Ký dùng chung hành trình `game:dictation` giữa Nghe chép và Luyện; content pass #135 viết lại 81 ngộ ≤110 ký tự và 9 trang kinh, đổi `Kinh Hạn Chót` / `Vua Hạn Chót` / `Tiểu Yêu Hạn Chót`; giữ toàn bộ v1.32.1 (game layer, HUD 2 dòng, Tôn Ngộ Không, lệnh ẩn), v1.30.0 (Máy nghe, Google TTS, lookup 500 ký tự), v1.29.0 Gemini mặc định và các mốc trước; **v1.33.1** (2026-12-11, PR #138) viết lại 9 trang chân kinh thành truyện ngắn đời thường trong **Tàng Kinh Các** (reader truyện mới, truyện dài mở từ đầu trang, mỗi truyện kết bằng dòng **Tâm pháp**) và refresh 81 ngộ + theme/danh hiệu 9 chặng theo hướng công sở/họ hàng/giao tiếp/làm người lớn; **v1.35.0** (2026-12-12, PR #147 + #152) phát hành gộp **Quyển 2 "Hậu Thỉnh Kinh"** và **Quyển 3 "Truyền Kinh"** (mỗi quyển đủ 9 chặng/boss/81 ngộ/9 truyện + tổng kết, chọn theo `min(runs + 1, 3)`; tổng bộ sưu tập 243 ngộ, 30 trang lưu trữ)
**Trạng thái:** Đã duyệt (2026-12-01); bổ sung theme Sáng/Tối/Hệ thống theo ADR-0001 (2026-12-02); v1.2 theo issue #14 (2026-12-02); v1.3 theo issue #25 (2026-12-02); v1.4 theo issue #28 (2026-12-02); v1.5 bổ sung kiểu Comic/Gọn và tra từ toàn trang (2026-12-02); v1.6 theo issue #31 (2026-12-02) thêm AI adapter dùng chung, nguồn dịch AI BYOK và cache bản dịch theo video; tối ưu nhịp poll thích ứng và tự cuộn giữa (2026-12-02); v1.7 theo issue #39 (2026-12-02) thêm ô nhập tay, sửa query tại card và tra từ lồng nhau; v1.8 theo issues #41–#42 (2026-12-02) thêm `/btw`: chat AI nối tiếp theo từng video, chỉ trong phiên panel; v1.9 theo issue #44 (2026-12-02) thêm system prompt tuỳ chỉnh cho `/btw`, mặc định + khôi phục mặc định, đóng băng theo cuộc chat; v1.10 theo issues #46–#52 (2026-12-02) thêm chế độ thứ ba **Nghe chép**: chép câu theo video, ẩn đáp án, chấm word-level diff, phiên chỉ trong bộ nhớ panel; v1.11 (2026-12-03) thêm **thanh phụ đề trên trang** dưới player; v1.12 (2026-12-03) làm thanh này **độc lập với panel**: tự fetch caption, theo dõi player, dịch đủ nguồn (kể cả AI qua background), style full-width theo theme YouTube và tra từ được trong thanh; v1.13 (2026-12-03) bật **click đúp tra từ** làm mặc định; v1.14 (2026-12-03) ưu tiên **track phụ đề VI có sẵn** trước bản dịch tự động của YouTube; v1.15 (2026-12-03) ổn định thanh phụ đề và panel khi chuyển video bằng SPA: retry có backoff cho lỗi tải tạm thời, không cache lỗi VI vĩnh viễn, và không coi player đang chuyển là “không có caption”; v1.16 (2026-12-03) thêm **Phụ đề trong video**: overlay đọc-only trong player như caption YouTube, chữ trắng, bóng đen mềm, tự hiện trong fullscreen; v1.17 (2026-12-03) thêm **tab Phụ đề** với style EN/VI + nền dùng chung cho cả hai surface, preview theo placement, reset từng dòng/tất cả; đổi **mặc định placement sang thanh dưới player** cho profile mới hoặc thiếu setting (profile đã lưu `pageSubtitleInVideo: true` vẫn giữ overlay), nên overlay trong video trở thành opt-in; Cài đặt còn **sáu tab**, thanh tab cuộn ở panel hẹp; v1.18 (2026-12-03) thay transport + thẻ take rời bằng **Guided drill card** sticky ba bước **Nghe mẫu → Nói lại → So sánh**, thêm nghe riêng **Bản của bạn** / **Nghe mẫu** / **Nghe lần lượt** + chip B1/B2, mở khoá Đạt/Luyện lại sau khi nghe active take, bỏ mọi auto-play sau thu/Đạt/Luyện lại, và cho thanh phụ đề **dịch trước tối đa 3 câu kế tiếp** khi nguồn là AI; v1.19 (2026-12-04) đưa **ngữ cảnh câu EN ngay trước** vào cache key v2 và prompt, gửi tối đa 3 câu kế tiếp trong **một batch** cho cả thanh phụ đề lẫn panel (fallback từng câu khi batch lỗi), và để background **dedup request in-flight** theo cache key giữa các tab; panel↔subtitle in-flight vẫn ngoài phạm vi; v1.20 (2026-12-05) đổi **Tự động** sang thử YouTube trước (track VI có sẵn → `tlang=vi`), chỉ fallback on-device khi YouTube lỗi hoặc thiếu cue, áp cho cả panel và thanh phụ đề; v1.21 (2026-12-05) thêm toggle **Ưu tiên AI trong Tự động** (mặc định tắt): track VI có sẵn → AI → `tlang=vi` → on-device, AI lỗi/không key fallback kèm hint, thanh phụ đề không tự tải gói on-device, và panel có hint phân biệt track VI có sẵn với YouTube `tlang=vi`; v1.22 (2026-12-05) đổi click icon sang **popup Cài đặt** dùng chung sáu tab với dialog trong side panel, thêm nút **Mở side panel** trong popup; side panel Chrome và toàn bộ UI luyện vẫn như cũ. v1.22.1 (2026-12-05) cho tab Dịch trong popup tự probe **readiness read-only** (video đang mở, AI key, gói on-device) và hiện status/label/hint ngay trong popup, không cần mở side panel; không tải gói/Thử lại, không gửi text. v1.23.0 (2026-12-05) thêm **kiểu viền** YouTube cho từng dòng EN/VI (Tự động/Không/Đổ bóng/Nổi/Chìm/Viền) + **độ đậm viền** auto/custom 0–100; `auto` dùng Drop Shadow trong player và Không ở thanh dưới, chọn kiểu cụ thể tự seed 60 để thấy trên cả hai surface; profile cũ thiếu `edge` nhận `auto`; không thêm permission, storage per-video hay outbound path. v1.24.0 (2026-12-05) thêm **panel luyện trong trang** trên watch page: surface toàn cục `panelSurface`/`inPagePanelWidth`, popup có thêm **Hiện trên trang** cạnh **Mở side panel**, host iframe `sidepanel.html?surface=in-page` trong closed Shadow DOM (dock phải, full height, 320–560px, mặc định 360), chỉ một surface hoạt động (side panel Chrome thành dormant khi in-page), không auto-open, rời watch tự đóng, và fallback **Ghi trong side panel Chrome** khi Permissions-Policy chặn micro; iframe mang `allow="microphone; translator"` để on-device translation giữ parity; WAR chỉ thêm `sidepanel.html` cho YouTube, không thêm permission, host permission, storage per-video hay outbound path. v1.25.0 (2026-12-05) thay kiểu Gọn bằng bộ **năm skin** Comic / Phòng thu / Sổ tay / Tạp chí / Băng từ: mỗi skin override token màu, typography, border/shadow và radius cho cả sáng/tối, không fork component; profile cũ lưu `minimal` tự chuyển sang Phòng thu. v1.26.0 (2026-12-05, #93) đổi lookup sang dictionary công khai + gloss VI on-device/AI: gloss đi theo AI tường minh → `auto` + Ưu tiên AI → on-device `available` → hint; không tự tải gói/gọi AI ngầm, card ghi nguồn gloss, host permission chỉ còn dictionaryapi.dev. v1.27.0 (2026-12-05, #94) thêm preset **Tự cấu hình (OpenAI-compatible)**: Base URL + Model ID + key tuỳ chọn, xin optional host permission đúng origin khi lưu, không catalog/usage/effort, đổi endpoint xoá key manual; key vẫn tách theo provider id. v1.28.0 (2026-12-06, #95) rebrands the product to **RiffEcho**, consolidates Cài đặt to **bốn tab** (Thiết lập chung → Dịch → Phụ đề → AI), makes **Sổ tay** the default and first skin, adds quick lookup + no-video `/btw` chat to the toolbar popup, and ships a signature handwritten-R icon; store assets/docs are rebuilt in Vietnamese-first order. v1.29.0 (2026-12-06) adds the **Google Gemini** provider preset as the default: OpenAI-compatible chat at `generativelanguage.googleapis.com`, a curated static catalog (`gemini-3.5-flash-lite` default, `gemini-3.8-flash`, `gemini-4-hydrogen`), no usage card/endpoint, and host access for the Gemini API. v1.30.0 (2026-12-06, #106) thay **Chấm điểm take** bằng **Máy nghe** live: audio micro stream thẳng tới Gemini Live Transcription (`gemini-3.5-transcribe-live`) qua ephemeral token do background mint, chữ hiện dần khi nói và chốt khi dừng, không score/percentage/word diff/target comparison; thêm **Google TTS** opt-in cho tra từ (30 giọng prebuilt, `gemini-3.8-flash-lite-tts` mặc định / `gemini-3.8-flash-tts`, fallback on-device), nâng lookup lên **500 ký tự** và bỏ dictionary cho cụm/câu, và bỏ qua `[music]`/`♪…♪` khi so khớp Nghe chép. v1.32.0 (2026-12-09, spec #118, tickets #119–#126) thêm **lớp game Tây Du Ký** cho Nghe chép: 81 kiếp nạn / 9 chặng, boss mỗi 9 kiếp nạn (sống thì counterattack và không mở trang), 81 dòng ngộ, 9 trang chân kinh + trang tổng kết full/partial trong **Tàng Kinh Các** read-only, **Hành trình** với companion, **Thỉnh Kinh** ở 81 giữ cấp/XP/chuỗi/trang/ngộ, **Xoá hành trình**, share PNG 1080×1350 local, HUD/stage animation CSS; game chỉ là lớp trình bày trên diff Nghe chép, lưu `game:dictation`, `Settings.dictationGame` mặc định bật, không thêm permission/host/outbound path. Không còn 7 ngọc hay chi tiết Dragon Ball. v1.32.1 (2026-12-09) rà soát 81 dòng ngộ (viết lại 62) + 9 trang kinh theo giọng “Đường Tăng giảng pháp” đời thường, đổi chủ đề chặng 4/6/8 khỏi tool/app, cho dòng ngộ mới 2 dòng nổi bật trên HUD, sửa overflow hàng Tàng Kinh Các trong Cài đặt, thêm thẻ nhân vật **Tôn Ngộ Không** trong Hành trình với năm mốc danh hiệu (Thạch Hầu → Mỹ Hầu Vương → Tề Thiên Đại Thánh → Hành giả → Đấu Chiến Thắng Phật) và khung đổi theo mốc, và thêm hai lệnh ẩn trong Nghe chép bên cạnh bypass từng câu `RIFFECHO`: `RIFFECHO_PERFECT` mở đủ 9 chặng + 10 trang + 81 ngộ, `RIFFECHO_BOSS` nhảy tới ngay trước boss chặng kế (8, 17 … 80); cả hai chỉ chạy lệnh, không cộng XP/ngộ cho câu kích hoạt, giữ cấp/XP/chuỗi và không có ô mã trong Cài đặt. v1.33.0 (2026-12-10, spec #128, tickets #129–#132/#135–#136) đơn giản hoá Luyện thành **card một câu** (**Nghe mẫu / Ghi âm / Nghe giọng mình / Thử lại / Kiểm tra** + hàng **Câu trước / Câu sau / Bỏ qua**), bỏ ba bước/A-B-A/take 2/Đạt-Luyện lại/gate nghe/duration delta; đưa **Máy nghe** về mặc định Chrome on-device (audio không rời máy, gói tiếng Anh tải từ tab **Nói**) với Gemini là opt-in **Ưu tiên AI**; thêm **Kiểm tra** so transcript với câu đích bằng word-level diff dùng chung Nghe chép (text-match, không phải điểm phát âm) và commit một lượt game Tây Du Ký trên cùng hành trình `game:dictation`, dedupe theo video+câu một lần mỗi phiên panel giữa hai mode; content pass #135 viết lại 81 ngộ ≤110 ký tự + 9 trang kinh, đổi `Kinh Hạn Chót` / `Vua Hạn Chót` / `Tiểu Yêu Hạn Chót`; không thêm permission, host, storage key hay outbound path. v1.33.1 (2026-12-11, PR #138) viết lại chân kinh dạng truyện ngắn + refresh ngộ/theme/boss như mục Phiên bản; không thêm permission, host, storage key hay outbound path. **Quyển 2 "Hậu Thỉnh Kinh"** (đích v1.34, spec #139, tickets #140–#146, mục 22): thêm khái niệm **quyển**, 9 chặng/boss/truyện + 81 ngộ mới, lệnh ẩn `RIFFECHO_QUYEN`, Tàng Kinh Các theo quyển; schema `game:dictation` vẫn `version: 1`; chưa bump version (chủ sở hữu bump khi phát hành); không thêm permission, host, storage key hay outbound path. **Quyển 3 "Truyền Kinh"** (đích v1.35, spec #148, tickets #149–#151, mục 22): phần đời 41→62 tuổi của bần tăng — 9 chặng/boss mới hoàn toàn, 9 truyện + 81 ngộ + trang tổng kết *Chân Kinh Truyền Lại*, bốn companion có danh hiệu mới; quyển cuối giờ là Quyển 3 (từ ván 4 chơi lại Quyển 3, người chơi cũ `runs ≥ 2` vào thẳng Quyển 3), id `q3-…` với cap 30 trang / 243 ngộ, schema `game:dictation` vẫn `version: 1`; v1.35.0 (2026-12-12, PR #147 + #152) bump version phát hành gộp Quyển 2 + Quyển 3 trên `main`; không thêm permission, host, storage key hay outbound path.

> **RiffEcho** — luyện tiếng Anh bằng cách lặp lại những đoạn lời nói thật, ngắn.
> Một *riff* là đơn vị học: một đoạn **4–12 giây** (target 4–8 giây) lấy từ video YouTube. **Luyện** dạy **Nhắc lại (repeat-after)**: nghe hết riff → video pause → bấm **Ghi âm** → nghe giọng mình / thử lại / câu sau; riff phát **một lượt**, người học tự bấm **Nghe mẫu** khi cần. Từ v1.33, Luyện là **card một câu** với **Nghe mẫu / Ghi âm / Nghe giọng mình / Thử lại / Kiểm tra** + hàng **Câu trước / Câu sau / Bỏ qua** (không còn ba bước, A/B/A, take 2, Đạt/Luyện lại hay gate nghe trước); khi ghi âm, **Máy nghe** hiện chữ theo thời gian thực, engine mặc định là Chrome nhận dạng trên máy (audio không rời máy) và Gemini là opt-in qua **Ưu tiên AI**. Sau khi transcript chốt, **Kiểm tra** so nó với câu đích bằng đúng word-level diff của Nghe chép — text-match, không phải điểm phát âm — và cộng vào hành trình **Tây Du Ký** dùng chung với Nghe chép. **Xem** phát video liên tục như YouTube, highlight câu đang phát và bấm câu để tua. Thanh **phụ đề trên trang** (v1.12) mặc định nằm dưới player; bật **Phụ đề trong video** (v1.17) để đưa nó vào player như caption YouTube; style EN/VI + nền chỉnh trong **Cài đặt → Phụ đề** và áp cho cả hai surface, tự cập nhật kể cả khi panel đóng; nó chỉ đọc, không điều khiển player. Bôi đen từ/cụm trong transcript hoặc trong thanh phụ đề để tra nghĩa (API ngoài, tuỳ chọn); popup từ icon có thêm ô tra nhanh và `/btw` hỏi AI không kèm video. Nói đuổi (shadow đồng thời) để sau.

---

## 1. Vấn đề

Một vòng luyện nói theo mẫu hiệu quả cần rất ngắn: nghe một câu → nói lại → nghe lại giọng mình → so với bản gốc → lặp. Làm thủ công trên YouTube phải tua bằng chuột, bấm space, không có chỗ ghi âm, không đánh dấu được câu nào đã tập.

Thị trường **không còn trống** ở phần “record & compare”: eJOY, Deep Shadow, Enjoy Echo, Sada, Trancy, Lingopie đều đã làm một phần. Nhưng nó **bị phân mảnh**:

- Subtitle suite (Language Reactor, Trancy, asbplayer) mạnh về hiểu và tra từ, nhưng thường thiếu vòng nói hoặc ghi âm.
- Drill app (eJOY, Enjoy, ShadowEcho) mạnh về nói nhưng thường cần account/cloud/AI score.
- Chưa app nào làm đủ tổ hợp: **local + không account + nhớ trạng thái từng câu + UI tiếng Việt + chạy trên video YouTube tự chọn + fallback A/B khi không có caption**.

RiffEcho nhắm vào tổ hợp đó, không nhắm vào “app shadowing đầu tiên”.

## 2. Mục tiêu v1

V1 làm **một kỹ thuật drill**: **Nhắc lại (repeat-after)** trong chế độ **Luyện**, cộng thêm chế độ **Xem** để đọc–nghe video liên tục; v1.10 thêm chế độ thứ ba **Nghe chép** (nghe một câu rồi gõ lại, không ghi âm). Hạ tầng vẫn thiết kế quanh *riff* để thêm kỹ thuật mới sau này chỉ là thêm một chế độ drill.

Cụ thể:

1. Cài unpacked là dùng được trên video YouTube watch page có caption tiếng Anh.
2. Vòng drill hoàn chỉnh: chia câu → phát một lượt → ghi âm → nghe giọng mình → thử lại hoặc câu tiếp; nghe lại bằng **Nghe mẫu**.
3. Không server RiffEcho, không tài khoản, không chi phí vận hành cho các nguồn miễn phí. Transcript, bản ghi và bản dịch on-device/YouTube nằm trên máy. Các đường text ra ngoài đều opt-in, có disclosure và nêu tên provider: tra từ gửi chữ đã chọn tới API công khai; bản dịch AI gửi text của riff tới provider BYOK (OpenCode Go, Google Gemini, hoặc endpoint tự cấu hình mà người học đã cấp quyền); `/btw` gửi câu hỏi + ngữ cảnh người học chọn + system prompt tuỳ chỉnh (nếu có) tới cùng provider đó; giải thích câu gửi đúng câu người học bôi chọn trong panel Học, thanh phụ đề hoặc trang đang bật tra từ toàn trang khi bấm **Giải thích câu này** (chỉ khi AI đã cấu hình) tới cùng provider đó; Google TTS gửi text tra từ tới Gemini khi người học bật phát âm Google và bấm loa. Thêm một đường **audio** opt-in: khi ghi âm trong Luyện, micro stream tới Gemini Live để hiện chữ, chỉ khi provider được cấu hình và người học bấm ghi; không lưu audio/transcript.
4. Không caption vẫn drill được bằng manual A/B; đây là mode hạng nhất, không phải màn lỗi.
5. Chế độ **Xem** phát liên tục bằng control YouTube, highlight câu đang phát, bấm câu để tua + phát; không ghi âm.
6. Mục tiêu trải nghiệm: **time-to-first-loop < 60 giây**; người dùng tự chọn một phiên 5–8 phút (session-lite 8–10 phút ở v1.1); không chấm điểm phát âm — **Máy nghe** chỉ hiện đúng chữ engine nghe được, không cho điểm.
7. “Đủ tốt” = người nghe hiểu câu ngay lần đầu và mục tiêu của riff có mặt (đuôi/trọng âm/nối), **không** phải giống accent native.
8. Nguồn dịch **AI** là tuỳ chọn BYOK: key OpenCode Go hoặc key Google Gemini lưu local (key manual là tuỳ chọn), chỉ text của riff đi ra ngoài, lỗi hiện rõ và không tự fallback. Preset **Tự cấu hình** chỉ gửi tới endpoint người học lưu và origin đã được cấp quyền; không có catalog/usage hay `reasoning_effort`. `Tự động` đi track VI có sẵn → `tlang=vi` → on-device; bật **Ưu tiên AI trong Tự động** thì chèn AI sau track VI có sẵn và trước `tlang=vi`, với fallback có hint.
9. Thanh **phụ đề trên trang** hiện câu đang phát trong player như caption YouTube khi bật **Phụ đề trong video**, hoặc thành row dưới player (mặc định cho profile mới/thiếu setting), EN + VI nếu bật dịch; nó tự fetch caption và theo dõi player nên vẫn chạy khi panel đóng. Style EN/VI + nền chỉnh trong **Cài đặt → Phụ đề**, áp cho cả hai surface. Thanh chỉ đọc, không điều khiển player; chọn từ trong thanh để tra như transcript.
10. Từ v1.24, panel luyện có **hai surface**: **side panel Chrome** (mặc định) hoặc **panel trong trang** dock bên phải watch page YouTube; cả hai render cùng app `sidepanel.html`, chỉ một surface chạy controller tại một thời điểm, và nhớ surface + width đã dùng.

## 3. Không nằm trong v1

- **Nói đuổi (shadow đồng thời)** — cần tai nghe, run 20–60s, không thu hoặc thu có cảnh báo; sau v1.3.
- **Session 8–10 phút** (queue 3 mới + 2 ôn, summary) — v1.1.
- **Lưu bản ghi** — v1 chỉ giữ một take trong memory/session (take mới thay take cũ, take cũ giữ tới khi take mới lưu xong); persist 1 take mốc ở v1.1.
- Các kỹ thuật drill khác: ngữ điệu, cụm từ (dictation đã thành chế độ **Nghe chép** ở v1.10, §19).
- Chấm điểm phát âm tự động (word-level hoặc phoneme-level).
- Chấm điểm take/percentage/target comparison trong Luyện; v1.30 đã bỏ, **Máy nghe** không phải scoring. Từ v1.33 **Kiểm tra** hiện word diff nhưng chỉ là text-match của chữ engine nghe được với câu đích, không phải điểm/đánh giá phát âm.
- Live transcription ngoài Luyện, hoặc lưu audio/transcript.
- Google TTS ngoài lookup card; giọng custom/designed/replicated.
- Provider live thứ hai (OpenAI Realtime, Deepgram…) trong v1.30.
- IPA/phiên âm; dịch sang ngôn ngữ đích khác tiếng Việt; dịch eager toàn bộ danh sách riff bằng on-device (YouTube vẫn map một lần).
- Đồng bộ đám mây, tài khoản, chia sẻ.
- Mobile / Safari.
- Tải video hoặc tách audio khỏi YouTube.
- Live stream; Shorts chỉ best-effort, không nằm trong tiêu chí v1.
- Overlay điều khiển tự do trên trang YouTube ngoài panel in-page (v1.24): thanh phụ đề chỉ đọc, không nhận click-to-seek hay điều khiển player; panel in-page là iframe extension nguyên vẹn, không reflow trang, chỉ mount trên `/watch` từ thao tác **Hiện trên trang** và không có trên Shorts/embeds/non-YouTube. Chọn từ trong thanh phụ đề là lookup, không phải điều khiển player.
- Panel in-page trong fullscreen, đồng bộ take đang thu giữa hai surface, auto-open khi vào watch page.
- Video age-restricted: best-effort; nếu không lấy được caption thì manual A/B.

## 4. Kiến trúc

Extension Manifest V3, các context chính và một trang phụ:

| Context | Trách nhiệm | Không được làm |
|---|---|---|
| **Content script — YouTube isolated** (chạy trên `youtube.com`) | Tìm `#movie_player video`, đọc `currentTime`, ra lệnh play/pause/seek/rate, chạy loop, phát hiện đổi video/ads/tab ẩn | Không chứa UI, không chứa logic drill |
| **Content script — page subtitle** (`page-subtitle.content.tsx`, watch page) | Dựng thanh phụ đề đọc-only trong Shadow DOM, mặc định row dưới player (overlay trong player khi bật **Phụ đề trong video**); tự fetch caption qua background, theo dõi player, dịch EN→VI, áp style toàn cục và tra từ trong thanh | Không đọc storage, không điều khiển player, không lưu câu/bản dịch |
| **Content script — page lookup** (`lookup.content.tsx`, mọi trang) | Bắt selection ngoài extension, dựng card tra từ trong Shadow DOM | Không điều khiển video, không lưu kết quả, không đụng DOM YouTube ngoài host Shadow DOM |
| **Content script — MAIN world** (`youtube-main.content.ts`) | Đọc `ytInitialPlayerResponse`, `#movie_player.getAudioTrack()`, gửi track list qua `window.postMessage` | Không dùng `chrome.*`; không `eval`/`new Function` |
| **Background service worker** | Message router, resolve tab, fallback fetch transcript, route open/close in-page panel, relay surface/width settings (content scripts cannot read trusted storage) | Không giữ state lâu dài (SW bị kill bất kỳ lúc nào) |
| **Side panel** (React app) | Toàn bộ UI luyện: danh sách riff, loop, ghi âm, review, lưu trữ; gọi AI provider trực tiếp khi nguồn dịch là AI. Từ v1.24 app này chạy trong Chrome side panel hoặc iframe in-page; side panel Chrome ở trạng thái dormant khi surface là `in-page` | Không gọi thẳng `document` của trang YouTube |
| **Content script — in-page panel host** (`in-page-panel.content.ts`, watch page) | Dựng host cố định bên phải trong closed Shadow DOM, iframe `sidepanel.html?surface=in-page`, nút đóng, kéo width 320–560; mount/unmount theo lệnh rõ ràng và SPA | Không đọc/điều khiển player, không chứa drill logic, không tự mở |
| **Toolbar popup** (React app, `popup.html`) | Mirror **Cài đặt** năm tab của side panel; ô tra từ nhanh + `LookupStack` khi lookup hoặc `/btw` bật; `BtwDialog` không context, chat chỉ trong bộ nhớ popup; hai nút chọn surface: **Mở side panel** gọi `chrome.sidePanel.open()` trong gesture, **Hiện trên trang** ghi surface rồi route lệnh mount; tab Dịch chỉ probe readiness read-only khi tab đó được mở (video đang mở, AI key, gói on-device) | Không có video/drill session, không đọc player/caption khi mở popup/lookup/chat, không tự tải gói/Thử lại (tab Nghe & Nói chỉ tải gói từ click **Tải gói tiếng Anh**), không gửi text ngoài lookup/chat người học chủ động, không tự mở surface ngoài gesture |
| **AI adapter** (`lib/ai/` + `features/ai/`) | Transport OpenAI-compatible, provider preset (Google Gemini default, OpenCode Go, manual endpoint), model/usage parsing, failure mapping, capability flags (`liveTranscription`, `tts`) và native Gemini TTS; Settings UI cho key/model/effort/Base URL/TTS/live | Không `chrome.*`, không React, không prompt/type của translation |
| **Mic permission page** (`mic-permission.html`) | Xin quyền micro một lần từ extension origin | Không chứa drill UI |

**Vì sao panel in-page vẫn là iframe extension, không phải UI chèn thẳng vào DOM YouTube:**

- Không tranh layout với YouTube, không vỡ khi họ A/B test DOM: host nằm trong **closed Shadow DOM**, iframe là extension origin; trang không đọc/đè CSS hay DOM của panel.
- Dùng lại đúng app `sidepanel.html` nên parity 100% (Luyện/Xem/Nghe chép, ghi âm, tra từ, `/btw`, Cài đặt); không fork component và không truyền state UI qua `postMessage`.
- Có origin riêng (`chrome-extension://`) nên quyền micro gắn với extension origin, không phụ thuộc page; iframe mang `allow="microphone; translator; on-device-speech-recognition"` để mic, Translator API và on-device speech recognition hoạt động.
- Host chỉ mount trên `/watch` từ thao tác **Hiện trên trang**; rời watch tự đóng. WAR chỉ mở `sidepanel.html` cho YouTube, cross-origin nên trang không đọc được storage/nội dung panel (tradeoff ở §21).

Trên trang YouTube, v1.24 có hai UI của extension: **panel in-page** (iframe, chỉ mount khi người học chọn **Hiện trên trang**) và **thanh phụ đề đọc-only** (§20). Cả hai không điều khiển trực tiếp DOM player; mọi thao tác drill nằm trong app panel dùng chung. Popup Cài đặt + tra từ/`/btw` (v1.22–v1.28) là cửa sổ Chrome riêng, không nằm trên trang, không điều khiển video và không đọc player/caption khi chỉ mở popup/lookup/chat.

**Vì sao không cần server:** content script chạy trên `youtube.com` nên fetch `/youtubei/v1/player` và `/api/timedtext` là **same-origin**, tự gửi cookie. Background có `host_permissions` chỉ là fallback cross-origin. Câu cũ “content script không bị CORS” là sai: content script vẫn chịu same-origin policy; nó chỉ thuận lợi vì đang ở đúng origin.

### 4.1. Popup, side panel và panel in-page mở thế nào

- `action.default_popup` trỏ tới `popup.html`; bấm icon RiffEcho mở **popup Cài đặt + tra từ/`/btw`**, không mở surface nào. Background đặt `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false })` để giá trị cũ không giành click.
- Popup render **cùng component năm tab** với dialog Cài đặt trong side panel. Header có hai nút chọn surface: **Mở side panel** gọi `chrome.sidePanel.open({ windowId })` ngay trong click gesture (Chrome 116+; 114–115 hiện thông báo cần cập nhật), rồi đóng popup; **Hiện trên trang** chỉ bật khi tab đang mở là YouTube `/watch`, ghi `panelSurface = 'in-page'`, đóng side panel Chrome best-effort (Chrome 141+), route `OPEN_IN_PAGE_PANEL` tới tab và đóng popup khi host xác nhận. Side panel Chrome vẫn là một surface luyện đầy đủ và mở được từ nút này.
- Popup **không** giữ video/drill session. Khi lookup hoặc `/btw` bật, nó hiện ô tra từ ngay dưới header, mở `LookupStack` trong popup và `BtwDialog` không context; `/btw` popup dùng prompt nhanh cố định, chỉ gửi câu hỏi + lịch sử chat, sống trong bộ nhớ popup và bị huỷ khi popup đóng. Mở popup, tra từ hoặc mở chat **không** đọc player/caption. Tab Dịch chỉ probe readiness read-only khi tab đó được mở (tab YouTube đang mở có video, AI key đã cấu hình, gói on-device available/downloadable/…), rồi hiện status/label/hint ngay trong popup; không tự tải gói, không Thử lại, không gửi text. Tab Nghe & Nói vẫn tải gói tiếng Anh on-device được, nhưng chỉ từ click **Tải gói tiếng Anh**. Mọi thay đổi ghi ngay vào `chrome.storage.local` như dialog.
- Panel **global** (không tab-specific) khi ở Chrome side panel. Background re-resolve active tab cho **mỗi command**; side panel poll `GET_VIDEO_STATE` thích ứng (1s khi video đang phát và tab hiển thị, 2s khi pause, 5s khi tab YouTube hoặc panel bị ẩn) và reset khi `videoId`/`tabId` đổi hoặc không còn video. Không cần `tabs.onActivated` listener trong background; panel tự nghe `chrome.tabs.onActivated` để poll ngay khi quay lại tab và sở hữu việc hiển thị EmptyState khi tab không phải YouTube.
- Nếu extension vừa cài/reload mà tab YouTube đang mở, cần reload tab một lần để content script inject.
- **Panel in-page** (v1.24): tab đang mở phải là YouTube `/watch`; popup ghi `panelSurface = 'in-page'` rồi route `OPEN_IN_PAGE_PANEL` tới tab. Host content script dựng iframe `sidepanel.html?surface=in-page`; **không tự mở** khi vào watch, kể cả khi surface đã nhớ là `in-page`. Nút đóng host hoặc chuyển surface về `side` unmount iframe; rời `/watch` unmount, quay lại watch chờ mở lại. Side panel Chrome đọc setting và ở trạng thái dormant (không poll/loop/record) khi surface là `in-page`; Chrome 141+ đóng side panel best-effort, Chrome cũ hơn để dormant. Chi tiết §21.

### 4.2. Tab resolution

Side panel không nhận được `sender.tab`; background resolve tab YouTube đang active bằng `chrome.tabs.query({ active: true, lastFocusedWindow: true })` (hoặc `windowId` của panel), cache `tabId`, refresh khi tab đổi. Mọi message command mang `tabId` hoặc được background gắn tabId trước khi route. Không gửi lệnh mù vào tab cũ.

### 4.3. Luồng dữ liệu

```
[Side panel] --GET_VIDEO_STATE / PLAY_RIFF / STOP--> [Background] --route--> [Content script isolated]
       |                                                    |                        |
       |                                                    |                   [#movie_player video]
       |                                                    |
       |<--LOOP_PHASE / VIDEO_CHANGED / LOOP_STOPPED--------|
       |
       |--FETCH_TRANSCRIPT(videoId)--> [Background] --route--> [Content script isolated]
                                                                     |
                                                          [MAIN world: player response + tracks]
                                                                     |
                                                          fetch timedtext (same-origin, srv3)
```

Side panel nghe event; không poll 100ms. Fallback poll `GET_VIDEO_STATE` thích ứng (1s khi đang phát, 2s khi pause, 5s khi tab YouTube hoặc panel ẩn) để không đánh thức service worker liên tục khi màn hình không đổi.

**AI path (opt-in):**

```
[Side panel: translation + /btw consumer] --fetch + auth--> [OpenCode / Gemini / manual chat/completions]
        │
        └── key: chrome.storage.local `ai:key:<providerId>` (không sync, không log)
```

Side panel gọi thẳng provider dưới host đã khai báo: OpenCode `https://opencode.ai/*`, Gemini `https://generativelanguage.googleapis.com/*`, hoặc origin của endpoint manual đã được cấp qua `optional_host_permissions`; extension fetch không bị CORS của trang. Background không tham gia, không giữ key. `x-opencode-session` chỉ gửi cho provider khai báo `sessionHeader` (OpenCode); Gemini và manual không gửi.

**Live transcript path (v1.30, opt-in):**

```
[Side panel: useLiveTranscript] --LIVE_TRANSCRIBE_TOKEN--> [background: resolve provider/model + key]
        |                                                        |
        |                                                  POST /v1beta/auth_tokens (x-goog-api-key)
        |                                                        |
        |<------------------- { token, modelId } ----------------|
        |                                                        |
        |--WSS access_token + PCM16 16 kHz--> [generativelanguage.googleapis.com BidiGenerateContentConstrained]
        └── interim/final text in panel memory only; no audio or transcript persisted
```

**Lookup TTS path (v1.30, opt-in):**

```
[Panel lookup card / page lookup card] --LOOKUP_TTS--> [background: key + aiTtsModel + aiTtsVoice]
        |                                                        |
        |                                             POST /v1beta/models/<model>:generateContent
        |                                                        | responseModalities: AUDIO
        |<---------------- WAV / audio/L16 -----------------------|
        └── Web Audio playback; fallback to speechSynthesis when off/missing key/failed
```

**Page subtitle path (v1.12):**

```
[page-subtitle content script] --GET settings--> [background: index settings slice]
        │ --FETCH_TRANSCRIPT--> [background router] --> [content script / Android fallback]
        │ --TRANSLATE_AI--> [background: key + cache] --> [OpenCode / Gemini / manual chat/completions]
        └── Shadow DOM row dưới #below (mặc định) / overlay trong #movie_player (khi bật placement)
```

Content script tự chạy theo `Settings.pageSubtitle`; `Settings.pageSubtitleInVideo` quyết định overlay trong player (opt-in) hay row dưới (mặc định cho profile mới/thiếu field; profile đã lưu `true` giữ overlay). `Settings.pageSubtitleStyle` là style toàn cục cho cả hai surface. Side panel không nằm trên đường dữ liệu, nên đóng panel không remove thanh. Background chỉ giữ vai trò trusted: đọc settings slice, route caption theo `sender.tab`, và gọi AI hộ khi nguồn dịch là AI (key không rời storage). Mọi thay đổi index được broadcast tới tab YouTube.

**In-page panel path (v1.24):**

```
[Popup: Hiện trên trang] --write panelSurface=in-page--> [chrome.storage.local]
        │ --OPEN_IN_PAGE_PANEL(tabId)--> [background router] --strict /watch--> [in-page host content script]
        │                                                                              │
        │                                                          closed Shadow DOM host + iframe
        │                                                          sidepanel.html?surface=in-page
        │                                                                              │
        │<--SET_IN_PAGE_PANEL_WIDTH (debounced) / GET settings-------------------------┘
        └── sidepanel.html (iframe app) --same router commands--> [background] --> [video content script]
```

Host không đọc storage trực tiếp: lúc mở nó xin slice `panelSurface`/`inPagePanelWidth`/`theme`/`themeStyle` qua background, rồi theo broadcast `IN_PAGE_PANEL_SETTINGS_CHANGED` (đóng khi surface đổi, không bao giờ mở).

## 5. Hợp đồng message

```ts
// lib/messages.ts
export type Msg =
  | { type: 'GET_VIDEO_STATE'; tabId?: number }
  | {
      type: 'PLAY_RIFF';
      tabId?: number;
      startMs: number;
      endMs: number;
      rate: number;
      repeats: number;   // engine vẫn hỗ trợ 1..9; v1.2 luôn gửi 1
      gapMs: number;     // engine vẫn hỗ trợ gap; v1.2 luôn gửi 0
    }
  | { type: 'STOP'; tabId?: number }
  | { type: 'SET_RATE'; tabId?: number; rate: number }
  | {
      type: 'SEEK_TO';     // v1.3 Xem: tua tới câu, không chạy loop
      tabId?: number;
      timeMs: number;
      play?: boolean;      // mặc định true
    }
  | {
      type: 'FETCH_TRANSCRIPT';
      tabId?: number;
      videoId: string;
      translateTo?: 'vi';   // v1.2: bản dịch YouTube, không đổi contract tiếng Anh
      preferNativeVi?: boolean; // v1.14: track VI có sẵn trước tlang=vi
    }
  // v1.24: mount/unmount panel in-page. Chỉ OPEN tường minh mới mount; host
  // kiểm tra lại surface và /watch, không có auto-open.
  | { type: 'OPEN_IN_PAGE_PANEL'; tabId?: number }
  | { type: 'CLOSE_IN_PAGE_PANEL'; tabId?: number };

export type VideoState = {
  tabId: number;
  videoId: string | null;
  currentTime: number;
  duration: number;
  paused: boolean;
  hasVideo: boolean;
  isLive: boolean;
  isAd: boolean;
  tabVisible: boolean; // tab YouTube đang foreground; ẩn thì poll chậm lại
};

export type Segment = {
  id: string;        // seg_<startMs>, ổn định qua re-fetch
  startMs: number;
  endMs: number;
  text: string;
};

export type TranscriptResult =
  | {
      ok: true;
      videoId: string;
      title: string;
      channel: string;
      durationMs: number;
      thumbnailUrl: string;
      track: 'manual' | 'asr';
      lang: string;
      format: 'srv3' | 'json3';
      segments: Segment[];
      parserVersion: number;
    }
  | {
      ok: false;
      reason:
        | 'no-captions'
        | 'no-video'
        | 'blocked'
        | 'login-required'
        | 'live-unsupported'
        | 'empty-track'
        | 'parse-failed'
        | 'fetch-failed'
        | 'not-translatable';
    };

export type LoopEvent =
  | { type: 'LOOP_PHASE'; phase: 'playing' | 'gap' | 'done'; repeatIndex: number; repeats: number }
  | { type: 'LOOP_STOPPED'; reason: 'user' | 'ended' | 'video-changed' | 'hidden' | 'ad' | 'autoplay-blocked' }
  | { type: 'VIDEO_CHANGED'; videoId: string | null };
```

- `PLAY_RIFF` mang đủ `repeats` và `gapMs`; content script sở hữu loop. v1.2 luôn gửi `repeats: 1, gapMs: 0`.
- `LOOP_PHASE` báo để side panel hiện “Đang phát / Đã dừng”; không còn đếm lượt.
- `STOP` dừng loop và pause video.
- `SET_RATE` áp dụng giữa chừng; content script re-apply sau seek/ad.
- `SEEK_TO` chỉ dùng ở chế độ Xem: dừng loop cũ nếu còn, clamp theo duration, đặt `currentTime`, rồi phát nếu `play !== false`; lỗi `autoplay-blocked`/`play-failed` để panel hướng dẫn bấm Play trên YouTube.
- `FETCH_TRANSCRIPT` do content script xử lý; background chỉ route/fallback. `translateTo` trả một kết quả riêng với `lang: 'vi'`, không ghi đè transcript tiếng Anh.
- `OPEN_IN_PAGE_PANEL`/`CLOSE_IN_PAGE_PANEL` (v1.24) dùng **strict watch resolution** trong router: tab phải là YouTube `/watch`, nếu không trả `no-youtube-tab` hoặc `not-watch-page`; host trả `CommandResponse` và tự kiểm tra lại surface. `OPEN` chỉ đến từ popup **Hiện trên trang**, không từ page load/SPA. Content scripts không đọc được storage trusted nên host xin slice `GET_IN_PAGE_PANEL_SETTINGS` (surface, width, theme, themeStyle) và ghi width qua `SET_IN_PAGE_PANEL_WIDTH` (background clamp lại); broadcast `IN_PAGE_PANEL_SETTINGS_CHANGED` repaint host theo theme và chỉ đóng host khi surface đổi, không mở.

**Page subtitle transport (v1.12).** Thanh phụ đề không dùng port và không nằm trong `Msg`: nó gửi bốn loại message content→background — `GET_PAGE_SUBTITLE_SETTINGS` (settings slice vì content script không đọc được storage), `PAGE_SUBTITLE_TRANSCRIPT` (background route `FETCH_TRANSCRIPT` tới `sender.tab` và giữ Android fallback), `PAGE_SUBTITLE_TRANSLATE_AI` (câu đang hiện, một request riêng) và `PAGE_SUBTITLE_TRANSLATE_AI_BATCH` (tối đa 3 câu kế tiếp trong một request khi nguồn là AI; background đọc key/cache và gọi provider, lỗi batch fallback từng câu). Background broadcast `PAGE_SUBTITLE_SETTINGS_CHANGED` khi index đổi. `lib/page-subtitle.ts` là nguồn duy nhất cho settings slice, request/response type và validate; content script tự theo dõi player.

## 6. Lấy transcript

### 6.1. Đường lấy (layered)

Không hardcode một client/version. Thứ tự:

1. **Runtime player (tốt nhất, khi video đã play):** MAIN-world đọc `#movie_player.getAudioTrack()?.captionTracks`. Sau khi video play, track có `pot`. Fetch same-origin với `fmt=srv3`, `c=WEB`, giữ `pot`/`potc` nếu có. Thiếu `c=WEB` thì có `pot` vẫn có thể trả 0 byte.
2. **ANDROID 20.x (khi video pause hoặc runtime fail):** gọi `POST /youtubei/v1/player` với client `ANDROID`, version còn sống (test hiện tại: `20.03.25`, `20.10.38`; **không** dùng `19.09.37` — trả HTTP 400). Đặt version trong một constant `lib/youtube.ts`, có test phát hiện 400 và track rỗng.
3. **Page response:** `ytInitialPlayerResponse` chỉ dùng để lấy metadata + track list. URL trong response có thể có `exp=xpe` và trả 200 rỗng nếu thiếu `pot`; không dùng làm nguồn nội dung chính.
4. **Transcript panel:** scrape `Show transcript` là fallback tuỳ chọn, **chưa triển khai**; nếu làm thì cô lập trong `lib/youtube-dom.ts`, chấp nhận vỡ khi YouTube đổi.
5. **Manual A/B:** luôn có; không coi là lỗi hiếm.

### 6.2. URL và format

- Luôn dùng `URL`/`URLSearchParams`; không nối chuỗi.
- `baseUrl` thường đã có `fmt=srv3`; `baseUrl + "&fmt=json3"` bị bỏ qua và trả XML. Dùng `u.searchParams.set('fmt', 'srv3')`.
- Ưu tiên **srv3** vì ASR json3 là rolling window, overlap, `aAppend`, dễ lặp text.
- Resolve `baseUrl` relative với `https://www.youtube.com`; giải mã HTML entity (`&amp;`).
- Kiểm tra `response.ok`, `content-type`, `text.length === 0`. **HTTP 200 body rỗng không phải thành công.**

### 6.3. Chọn track

1. `languageCode` bắt đầu bằng `en` và `kind !== 'asr'` và `vssId` không bắt đầu `a.` (bản người làm).
2. `languageCode` bắt đầu bằng `en` (kể cả `asr`).
3. Không có → `no-captions` + manual A/B.

Đọc cả `name.simpleText` và `name.runs[0].text`. Nhiều track `en`/`en-US`/`en-GB`: chọn manual trước, default track nếu có. Live không có track ổn định → `live-unsupported`.

### 6.4. Gộp thành câu

**Owner decision 2026-12-24** (phụ đề tự động chèn `[music]`, câu gãy, tiếng lệch chữ một hai từ) — thay quy tắc cắt theo gap 700ms / 90 ký tự / ranh giới cue của v1. Code: `lib/segmentation.ts`; `PARSER_VERSION = 7` (4: sau các sửa cắt câu sau review, để transcript đã cache theo bản 3 cũ được cắt lại; 5: bỏ cue ghi công; 6 và 7: thu hẹp luật ghi công).

- Parse srv3 `<p t d>`; bỏ `<p a="1">` rỗng; `end = next.t`. Fallback json3: bỏ event `aAppend`/newline, dedupe rolling window, `end = next start`; **không dùng `dDurationMs` làm end** — đó là thời gian hiển thị (chỉ dùng làm chặn trên khi trải từ của cue không có mốc từng từ).
- **Mốc từng từ:** srv3 `<s t>`, json3 `segs[].tOffsetMs`; nhiều từ trong một `<s>`, hoặc cue không có `<s>` (track người làm), nội suy theo số ký tự.
- **Nhiễu bị bỏ khỏi chữ, không bao giờ bỏ một từ:** thẻ `[...]` đã đóng, nốt nhạc (lời hát giữa hai nốt giữ nguyên), `>>`/`>>>`, gạch đầu lời thoại, tiếng động trong ngoặc tròn theo danh sách đóng ((Laughter), (Applause), (Music), (Sigh), (Cheering)…), nhãn người nói VIẾT HOA đầu lời (`TIM URBAN:`, khi cue có chữ thường); cue toàn chữ hoa thì chỉ bỏ các nhãn trong danh sách đóng ở đầu cue (`MAN, WOMAN, BOY, GIRL, HOST, NARRATOR, ANNOUNCER, REPORTER, AUDIENCE, ALL, BOTH`, có thể kèm số). `[ __ ]` (từ bị che) giữ lại. Đoạn không còn từ nào thì bỏ.
- **Cue ghi công (2026-12-24):** track người làm, tiếng Anh lẫn bản dịch, hay mở đầu hoặc kết thúc bằng `Transcriber:`/`Translator:`/`Reviewer:`, `Translated by`, `Người dịch:`, `Biên dịch:`, `Hiệu đính:`… Cue chỉ gồm nhãn đó và tên thì bỏ hẳn (`isCreditCue`), **chỉ khi đứng trước cue có lời đầu tiên hoặc sau cue có lời cuối cùng**; ở giữa thì là lời nói. “Tên” là chữ viết hoa đầu, không nằm trong tập từ thường đóng (yes, no, we, I, you, this, thank, vâng…), không mang `!`/`?` và không phải dạng rút gọn (`Go!`, `Really?`, `I'm`, `Let's`; `O'Brien` vẫn là tên); tên được kèm tiểu từ (van, der, von, de, la, del, da, di, bin, al — không đứng một mình, không đứng cuối) và một năm ở cuối (`Subtitles by: ZDF, 2020`) — nhưng trước năm đó mà có giới từ, tên tháng hay mùa thì là ngày tháng đang được nói (`In 2020`, `Since 2010`, `Reviewer: March 2019`, `Tháng Ba 2020`); `viva`, `vive`, `hasta` không bao giờ là tên (`Viva la Vida`, `Vive la France`); chữ viết HOA TOÀN BỘ chỉ tính là tên khi nhãn không viết hoa toàn bộ. Nên `TRANSLATOR: WE ARE VERY HAPPY`, `Editor: No.`, `Translator: Thank You` được giữ.
- **Chọn chỗ cắt** bằng quy hoạch động trên dãy từ (cửa sổ ≤ 28 từ / 12s): hết câu và đổi người nói (`>>`, nhãn) miễn phí; dấu phẩy, khoảng lặng, liên từ rẻ; sau từ lửng (the/to/and/I…) đắt, trừ khi ngay sau đó là khoảng lặng ≥ 1,5s; một khoảng lặng ≥ 1,5s nằm **trong** câu càng dài càng đắt, nên câu không trùm lên đoạn cười hay nhạc dài khi cắt được; mốc chỉ nội suy đắt thêm; độ dài mong muốn 4–8s, tối thiểu 2,5s (trừ khi hai bên là khoảng lặng ≥ 1,5s; một từ lẻ vẫn gộp vào hàng xóm), tối đa 12s, khoảng tối đa 28 từ. Chạy được cả khi có và không có dấu câu; `Mr.`, `Dr.`, `U.S.` và số thập phân không phải hết câu; một cue dài vẫn bị tách. Track 3 giờ gộp trong khoảng 50ms (máy dev).
- `endMs = min(start câu sau, mốc hết từ cuối ước lượng + 300ms, start + 12s)`; các đoạn không chồng nhau.
- **Track dịch** (`tlang=vi` hoặc track VI có sẵn) giữ **một dòng mỗi cue** (chỉ lọc nhiễu), không gộp theo luật tiếng Anh.
- **Vị trí đã lưu:** id `seg_<startMs>` cũ không còn thì trỏ tới đoạn có start gần nhất (không nhảy về câu 1). Câu trả lời Nghe chép đã lưu mà id không còn, hoặc chữ đã lưu khác chữ đoạn mới, bị bỏ.
- Pre-roll 150ms + tail padding 200ms khi play; timestamp lưu vẫn là gốc.

### 6.5. Thất bại thì sao

`no-captions`, `no-video`, `blocked`, `login-required`, `live-unsupported`, `empty-track`, `parse-failed`, `fetch-failed` → side panel hiện thông báo riêng và **vẫn cho drill** bằng manual A/B (trừ `no-video`: hiện EmptyState). Đây là đường lui bắt buộc. `not-translatable` chỉ ảnh hưởng nguồn YouTube; transcript tiếng Anh và drill vẫn dùng bình thường.

Panel thử lại `FETCH_TRANSCRIPT` tối đa 3 lần, cách nhau 800ms, khi content script chưa sẵn sàng (`content-unavailable`). Lỗi tải tạm thời (`empty-track`, `parse-failed`, `fetch-failed`) được thử lại một lần nữa; trong khi ad thì không thử mà để vòng poll tải lại khi ad kết thúc. `no-captions`/`blocked`/`login-required`/`live-unsupported` vẫn là câu trả lời cuối. Không tải transcript khi đang quảng cáo; khi ad kết thúc mà chưa có segment thì tự tải lại. Fallback `manual` không bị reset bởi ad.

Content script chỉ trả `no-captions` khi đã đọc được player data đúng video và thật sự không có track tiếng Anh; player chưa sẵn sàng, đang là video cũ, hoặc thiếu `#movie_player video` trả `fetch-failed` để panel/thanh phụ đề retry hoặc rơi xuống Android fallback. Nhờ vậy một lần đọc hụt giữa lúc SPA chuyển video không bị cache thành “video không có caption”.

**Spike gate trước khi build UI:** chạy trên 20–30 video (manual en, ASR only, không caption, age-restricted, live, Shorts, video dài, nhiều track). Đo 200-có-data / 200-rỗng / 400/403. Nếu < 70–80% lấy được, đổi chiến lược (A/B-first hoặc transcript là bonus).

### 6.6. Bản dịch EN–VI (v1.2)

Bản dịch là tuỳ chọn, mặc định tắt; bật và chọn **Nguồn dịch** (`Tự động` / `On-device` / `YouTube` / `AI`) trong **Cài đặt → Dịch**, kèm toggle **Ưu tiên phụ đề VI có sẵn** (mặc định bật, áp dụng cho nguồn `Tự động`/`YouTube`) và toggle **Ưu tiên AI trong Tự động** (v1.21, mặc định tắt, chỉ hiện khi nguồn `Tự động`). Khi có trạng thái cần chú ý (đang kiểm tra/tải, lỗi, hint, nút Thử lại), một **thanh trạng thái dịch** mảnh nằm dưới `VideoHeader`; với `Tự động`, thanh cũng hiện hint nguồn YouTube (`track VI có sẵn` vs `YouTube tự dịch tlang=vi`) và hint fallback khi AI lỗi/không key. Ngoài các hint đó, khi mọi thứ ổn danh sách tự hiện EN + VI mà không cần thanh. Không có card lặp câu: trong panel, danh sách riff là nơi duy nhất hiện bản dịch (trừ đáp án Nghe chép đã mở, §19); thanh phụ đề trên trang là surface đọc-only riêng (§20).

Khi bật, **danh sách riff** hiện VI ngay dưới EN (màu muted, nhỏ hơn); trong panel, đây là nơi duy nhất hiện bản dịch của câu (thanh phụ đề trên trang là surface đọc-only riêng, §20). YouTube map toàn bộ cue của track VI đã chọn (native hoặc `tlang=vi`) trong một lần fetch. Với `Tự động`, list dùng track VI có sẵn cho mọi câu có cue; nếu **Ưu tiên AI trong Tự động** bật, các câu không có cue native đi qua AI trước, rồi mới dùng `tlang=vi` (sau khi AI lỗi) và on-device cho phần còn thiếu. Khi tắt toggle, list giữ hành vi v1.20: cue YouTube (native hoặc `tlang`) trước, on-device cho phần thiếu cue. Nguồn `YouTube` tường minh không fallback từng câu. Với `On-device` (và phần thiếu cue), các câu đang thấy được dịch theo thứ tự tài liệu, câu active do controller dịch và seed vào list, hàng đợi tuần tự và cache text đã chuẩn hoá trong session — controller và list dùng chung cache nên không dịch lại cùng một câu. Riêng AI, sau khi câu active xong, panel gửi **một batch** tối đa 3 câu kế tiếp kể cả ngoài viewport (bỏ qua câu đã dịch, đang chờ hoặc đang thấy), rồi hàng đợi visible bỏ qua các id đã prefetch; với `Tự động` + ưu tiên AI, prefetch chờ track VI có sẵn được xác định và chỉ nhắm các câu chưa được track đó phủ, không đốt token cho câu đã có track VI. Cuộn tới đâu dịch tới đó; dòng đang dịch hiện “Đang dịch…”, lỗi giữ EN và không spam lỗi từng dòng.

- **Tự động:** mặc định thử YouTube trước (track VI có sẵn nếu bật ưu tiên, ngược lại `tlang=vi`); chỉ khi YouTube lỗi hoặc riff không có cue mới fallback on-device, và chỉ dịch khi `availability()` trả `available`. Bật **Ưu tiên AI trong Tự động** thì thứ tự là **track VI có sẵn → AI → `tlang=vi` → on-device**: track VI native thắng AI, AI thắng bản dịch máy của YouTube, và AI lỗi/không key chuyển sang `tlang=vi` rồi on-device (có hint, không âm thầm). Panel chỉ nhớ lỗi track chết (`no-captions`/`not-translatable`/`blocked`/`login-required`/`live-unsupported`) theo video/source/preference để mỗi riff không refetch; lỗi tạm (`empty-track`/`parse-failed`/`fetch-failed`/`route-failed`) và câu thiếu cue vẫn thử YouTube ở riff sau; **Thử lại** hoặc đổi nguồn/ưu tiên xoá memo. Không tự chọn AI khi toggle tắt; không tự tải gói ngôn ngữ.
- **On-device:** `Translator.availability/create({ sourceLanguage: 'en', targetLanguage: 'vi' })` trong side panel. Gói cần tải chỉ tải khi người học chọn On-device hoặc bấm nút tải; hiện tiến độ. Một translator + cache text dùng chung cho câu active và list trong session; sequence token bỏ kết quả muộn. Không gửi text/audio ra ngoài.
- **YouTube:** nếu `preferVietnameseCaptions` bật và video có track VI (manual trước, ASR sau), fetch chính track VI đó; không có track VI hoặc track VI tải lỗi/rỗng thì mới thêm/thay `tlang=vi` trên URL timedtext của đúng track EN đã chọn. Chỉ đường `tlang` mới cần `isTranslatable: true`; track VI có sẵn không cần. Content script và Android fallback dùng cùng quy tắc. Kết quả có `lang` bắt đầu bằng `vi` (track VI có thể là `vi-VN`) và cờ `translated` (`false` = track VI có sẵn, `true` = `tlang=vi`), giữ `track` nguồn, không ghi cache/`VideoRecord`/drill. Với nguồn **YouTube** tường minh, track VI thiếu cue cho câu nào thì câu đó `missing`/“Chưa khớp”, không fallback từng câu; `Tự động` thay vào đó fallback theo thứ tự đã chọn. Không có track VI và track EN `not-translatable` thì không fallback Android.
- **Ưu tiên phụ đề VI có sẵn (v1.14):** toggle trong **Cài đặt → Dịch**, chỉ hiện khi bật dịch và nguồn là `Tự động`/`YouTube`; mặc định bật. Với `Tự động`, đây là bước đầu tiên trước AI/`tlang`/on-device. Track VI chọn manual trước, ASR sau; nếu không fetch được track VI thì chuyển bước tiếp theo (`tlang=vi` hoặc AI tùy toggle v1.21).
- **Ưu tiên AI trong Tự động (v1.21):** toggle trong **Cài đặt → Dịch**, chỉ hiện khi bật dịch và nguồn `Tự động`; mặc định tắt. Bật thì `Tự động` chạy **track VI có sẵn → AI → `tlang=vi` → on-device**. AI chỉ chạy khi có provider/key/model; lỗi hoặc thiếu key chuyển sang `tlang=vi`/on-device và thanh dịch hiện hint giải thích (không fallback âm thầm). AI prefetch chỉ cho câu không có track VI. Nguồn AI tường minh vẫn giữ lỗi + **Thử lại**, không tự fallback.
- **AI:** gọi AI adapter dùng chung tới provider BYOK đã cấu hình; chỉ gửi text của từng riff, không gửi title/transcript xung quanh. Cache theo video + config, lỗi có copy riêng và **Thử lại**, không tự fallback. Chi tiết ở §6.7.
- **Căn thời gian (2026-12-24):** mỗi câu tiếng Anh có một **ô thời gian** (`sentenceCell`): từ start của nó tới start của câu sau, ô đầu tính từ 0, ô cuối để mở; các ô phủ kín timeline. Cue dịch thuộc ô chứa **điểm giữa** của nó, nên mỗi cue thuộc nhiều nhất một câu và không lặp dòng của câu bên; riêng cue đã hết **trước khi câu tiếng Anh đầu tiên bắt đầu** (tựa đề, ghi công) không thuộc câu nào. `translationForRange` ghép các cue trong ô theo thứ tự và dedupe; ô không có cue thì trả `null` (không mượn cue chồng hay cue gần nhất nữa) và thanh dịch hiện hint hoặc đi tiếp nguồn sau. Danh sách (`segmentTranslationsFromCues`), câu đang phát, thanh phụ đề trên trang và lọc prefetch AI dùng cùng quy tắc.
- **Cache/lỗi:** cache YouTube theo `videoId + lang + preference` trong session; `empty-track`/`fetch-failed` retry tự động một lần rồi hiện nút Thử lại. Nguồn tường minh không tự đổi; `Tự động` fallback theo thứ tự đã chọn và **Thử lại** xoá memo để thử YouTube lại.

### 6.7. AI adapter dùng chung + nguồn dịch AI (v1.6, issue #31)

**Adapter dùng chung.** `lib/ai/` là TypeScript thuần: không `chrome.*`, React, hay type của translation/drill. Public shape gồm `AiProvider` (`id`, `label`, `defaultModelId?`, `modelsUrl`, `chatBaseUrl`, `usageUrl?`, `sessionHeader?`, `reasoningOffModels?`, `staticModels?`, `note?`, `requiresKey`), `AiModel` (`id`, `name`, `providerId`, `efforts`, `baseUrl`, `inputPrice`, `outputPrice`), `AiMessage`/`AiCompletion`/`AiUsage` và `AiError`/`AiFailureKind`. Hàm thuần nhận `fetch` inject: `listModels`, `complete`, `getUsage`. Preset mặc định và đứng đầu **`gemini`** (“Google Gemini”) dùng chat `https://generativelanguage.googleapis.com/v1beta/openai`, catalog tĩnh vì `/models` của Gemini không có `type: 'chat'`, `defaultModelId: 'gemini-3.5-flash-lite'`, không usage/session header, `requiresKey: true`. Preset thứ hai `opencode-go` dùng catalog `https://opencode.ai/inference/go/v1/models`, chat fallback `.../openai/v1`, usage `.../v1/usage`, `defaultModelId: 'deepseek-v4.1-flash'`, `requiresKey: true`. Preset thứ ba **`manual`** (“Tự cấu hình (OpenAI-compatible)”) có `requiresKey: false`, không catalog/usage/session header; `resolveAiProvider(settings)` thay `chatBaseUrl` bằng `Settings.aiManualBaseUrl`. `normalizeManualBaseUrl` chỉ nhận HTTPS (hoặc HTTP với `localhost`/`127.0.0.1`), bỏ `/` cuối và `/chat/completions` bị dán kèm, từ chối credential/query/hash; `permissionPattern` dùng protocol + hostname (Chrome match pattern không nhận port). Catalog lọc `type === 'chat'` và model có output text; `efforts` đọc `capabilities.reasoning.effort`; `baseUrl` ưu tiên `api['chat-completions'].base_url`; giá đọc `cost.text`. Với model trong `reasoningOffModels` (DeepSeek V4.1 Flash/V4 Pro), adapter thêm `none` vào đầu `efforts` dù catalog chỉ quảng bá `low/high/max`, vì API DeepSeek nhận `reasoning_effort: "none"` để tắt thinking.

**Cấu hình.** `Settings` thêm `aiProvider` (mặc định `gemini`), `aiModel`, `aiEffort`, và từ v1.27 `aiManualBaseUrl` (mặc định rỗng); zod default để index cũ vẫn đọc được. API key nằm riêng ở `ai:key:<providerId>`, không nằm trong `Index.settings`, không sync, không log; storage đặt `TRUSTED_CONTEXTS` để content script không đọc key. **Cài đặt → AI** gồm provider, key (masked, lưu/xoá), model kèm giá input/output, mức suy luận theo model, usage Go và disclosure. Provider selector đứng đầu bằng **Google Gemini**, rồi **OpenCode Go** và **Tự cấu hình**; Gemini dùng catalog tĩnh nên không refresh qua mạng, ẩn card usage (không có `usageUrl`) nhưng vẫn có effort `Thấp/Vừa/Cao`. Với **Tự cấu hình**: ô **Base URL** + nút **Lưu endpoint** xin `chrome.permissions.request({ origins: [origin/*] })` trong gesture (từ chối → hint, không lưu), ô **Model ID** free text luôn hiện, key là tuỳ chọn, ẩn select/catalog/refresh/usage/effort. Đổi endpoint đã lưu sẽ xoá key `manual` trước khi ghi URL mới để credential cũ không đi sang host khác. Key vẫn lưu theo `provider.id` nên Gemini, OpenCode và manual không đè nhau; chuyển qua lại chỉ đổi `aiProvider`, key từng bên còn nguyên. Mức `none` hiện là **Tắt** kèm hint “không thinking, dịch nhanh hơn; chất lượng có thể giảm”. Catalog lỗi/rỗng vẫn cho nhập model ID thủ công (không gửi effort vì không biết capabilities); catalog/usage timeout 15s. Mặc định provider **Gemini**, model `gemini-3.5-flash-lite`, effort `low`; profile OpenCode vẫn dùng `deepseek-v4.1-flash`. Người học tự chọn **Tắt** nếu ưu tiên tốc độ (chỉ model OpenCode có `none`). Model không có `low` (ví dụ V4 Pro chỉ có high/max) giữ mức đầu tiên còn thinking; `Tắt` không bao giờ là fallback ngầm. Gemini 3/4 không tắt được thinking nên preset này không có `none`.

**Request.** `TranslationSource` thêm `'ai'` (generic). `auto` chỉ resolve sang AI khi bật **Ưu tiên AI trong Tự động** (v1.21); nguồn AI tường minh lỗi vẫn không tự fallback. Prompt ở translation layer: system dặn dịch EN→VI tự nhiên, chỉ trả bản dịch, giữ tên/số/thuật ngữ; user là text của riff kèm **câu EN ngay trước và ngay sau làm ngữ cảnh** (context không được dịch hay hiển thị; ở Nghe chép cả hai đều rỗng để câu ẩn không rời panel), hoặc một batch tối đa 3 câu kế tiếp với mỗi câu mang câu trước và câu sau. Không gửi title, full transcript hay metadata. `complete` gọi chat completions, map effort thành `reasoning_effort` khi model khai báo; `none` gửi nguyên giá trị để tắt thinking, còn effort lạ bị bỏ thay vì gửi bừa. Gửi `x-opencode-session` chỉ khi provider khai báo `sessionHeader` (OpenCode); manual không gửi. Manual không gửi `reasoning_effort` vì `efforts: []`. `complete` chỉ chặn khi `provider.requiresKey` và key rỗng; manual vẫn gửi `Authorization: Bearer` nếu có key. Active riff request trước; sau khi active settle, panel gửi thêm **một batch** tối đa 3 câu kế tiếp (kể cả ngoài viewport; batch lỗi fallback từng câu); hàng đợi visible vẫn chạy và bỏ qua id đã dịch/đang chờ/đã prefetch; active lỗi non-fatal không chặn hàng đợi. Lỗi fatal dừng cả hàng đợi visible lẫn prefetch tới khi active retry thành công hoặc đổi config. Đổi provider/model/effort hoặc key làm tăng revision; đổi video/source reset generation và abort request cũ (batch stale bị bỏ, kể cả khi unmount).

**Lỗi.** Map `not-configured` / `unauthorized` / `forbidden` / `rate-limited` / `no-model` / `server` / `network` / `empty` / `failed`. Copy tiếng Việt + **Thử lại** trên thanh dịch; lỗi fatal dừng hàng đợi để không spam, khi active retry thành công thì hàng đợi chạy lại. Không tự fallback sang YouTube/on-device, không tự đổi nguồn.

**Cache.** Key `provider|model|effort|baseUrl|fnv1a(context chuẩn hoá + separator + text chuẩn hoá [+ separator + contextAfter chuẩn hoá])`; baseUrl tách manual endpoint cùng model id trên host khác; context là câu EN ngay trước, contextAfter là câu EN ngay sau (rỗng thì key giữ nguyên dạng cũ), separator là NUL (không có trong caption); value chỉ là bản dịch tiếng Việt, không lưu text EN. Cache session dùng chung cho active + rows. Cache bền theo video `ai-translation:<videoId>` shape `{ version: 1, updatedAt, entries }`; TTL 30 ngày, tối đa 2.000 entry/video và 50 video (LRU), ghi debounce 1s cho hàng visible, câu active flush ngay sau khi dịch xong, flush thêm khi `pagehide`/`visibilitychange`; xoá khi xoá video hoặc bằng **Xoá cache** trong **Cài đặt → AI**. Câu trả lời AI (giải thích câu + dịch đoạn đọc) lưu riêng từng entry `ai-answer:<fnv1a(key)>` shape `{ key, text, at }` với key `provider|model|effort|baseUrl|kind|text`; TTL 30 ngày, cap 500 entry toàn cục, LRU theo `at`, quota fallback xoá entry cũ; cùng nút **Xoá cache AI** xoá cả hai. Mobile dùng IndexedDB với giới hạn rộng hơn qua `RiffStorageOptions.limits` (100 video / 10.000 entry mỗi video / 2.000 answer / 90 ngày; transcript giữ mặc định). Mỗi context seed session một lần, nhưng session miss đọc lại document của video trước khi gọi AI để thấy entry context kia vừa ghi; load cũ bị sequence/generation loại; entry hết hạn/bản ghi hỏng bị bỏ. Background giữ thêm **một promise in-flight theo v2 cache key** cho các tab page-subtitle, nên hai tab cùng câu dùng chung một request; entry bị xoá khi settle (kể cả lỗi) để lần sau retry. Panel gọi provider trực tiếp nên panel↔subtitle in-flight dedup nằm ngoài phạm vi. Xoá cache tăng generation để response đang bay không ghi lại; xoá video xoá cache hiện có và session cache. Request bắt đầu **sau** khi video bị xoá vẫn có thể tạo lại document nếu panel còn mở video đó; đóng/reload panel sẽ dừng.

**Privacy.** Bản dịch AI là một trong bốn đường text ra ngoài, chỉ chạy khi người học chủ động chọn nguồn AI và đã cấu hình provider (OpenCode/Gemini cần key; manual cần endpoint + Model ID, key tuỳ chọn). `/btw` dùng cùng provider/key nhưng chỉ gửi khi toggle bật và người học bấm Gửi; chat giữ theo video trong phiên panel, câu hỏi/trả lời không lưu storage. Key và Base URL manual lưu `chrome.storage.local` không mã hoá; cảnh báo rõ, không sync. OpenCode Go dành cho traffic coding-agent; dịch nhiều có thể chạm rate limit — nếu cần ổn định lâu dài, thêm preset Console sau. Google Gemini đi thẳng tới `generativelanguage.googleapis.com` bằng key AI Studio; free tier/quota tuỳ model và project, giá không có trong catalog tĩnh nên UI ghi **Chưa rõ giá**.

**Thêm provider.** Provider mới là một preset dữ liệu trong `lib/ai/providers.ts` (models URL, chat base URL, usage URL nếu có, session header nếu cần, `staticModels` nếu catalog không dùng được parser chung) + option trong selector. Không fork client, không sửa translation; consumer chỉ nhận `AiProvider`/`AiModel`. Manual là preset động: `resolveAiProvider` đọc Base URL từ settings; consumer nào cần key dùng `resolveAiProvider` chứ không `getAiProvider` trực tiếp.

**v1.29 — Google Gemini.** Preset `gemini` là provider mặc định, dùng surface OpenAI-compatible `https://generativelanguage.googleapis.com/v1beta/openai` (chat completions + Bearer key), `requiresKey: true`, không `usageUrl`/`sessionHeader`; vì vậy card usage bị ẩn và không có usage endpoint. Catalog của Gemini không dùng được parser chung (`/models` không có `type: 'chat'` và trộn TTS/audio), nên `AiProvider.staticModels` giữ catalog tĩnh: `gemini-3.5-flash-lite` (mặc định), `gemini-3.8-flash`, `gemini-4-hydrogen`, effort `low/medium/high` (Gemini 3/4 không tắt được thinking nên không có `none`). `AiProvider.defaultModelId` chọn model mặc định theo provider (`gemini-3.5-flash-lite` cho Gemini, `deepseek-v4.1-flash` cho OpenCode). `listModels` trả catalog tĩnh khi có `staticModels` mà không fetch; `resolveAiModel` fallback theo `defaultModelId`/model đầu và không gửi model lạ của provider khác lên host Gemini. Key lưu `ai:key:gemini`; host `generativelanguage.googleapis.com` nằm trong `host_permissions`. Giá để trống (`Chưa rõ giá`) vì Gemini không trả giá trong catalog; disclosure ghi free tier/quota tuỳ model/project.

**v1.30 — Gemini capabilities (live + TTS).** `AiProvider` thêm hai capability tuỳ chọn: `liveTranscription?: 'gemini-live'` và `tts?: 'gemini-native'`; chỉ preset Gemini khai báo cả hai, OpenCode/manual không có. Gate trong feature dùng `providerSupportsLiveTranscription` / `providerSupportsTts`, không so provider id. Live transcription dùng model riêng `gemini-3.5-transcribe-live`, catalog một dòng, `Settings.aiLiveProvider` (`selected` = provider AI chính, hoặc `gemini`) + `Settings.aiLiveModel` (mặc định `gemini-3.5-transcribe-live`); unknown/empty resolve về default. **v1.33 thay cách chọn engine:** `Settings.aiLivePreferAi` (mặc định tắt) quyết định on-device hay Gemini; `aiLiveProvider` chỉ còn là dữ liệu migration và không quyết định engine (§8.5). Background mint ephemeral token `POST https://generativelanguage.googleapis.com/v1beta/auth_tokens` với `uses: 1`, `expireTime` ~30 phút, `newSessionExpireTime` ~1 phút và `bidiGenerateContentSetup` khoá `models/<resolved model>`, `responseModalities: ['TEXT']`, `inputAudioTranscription.languageCodes: ['en-US']`; key chỉ nằm trong header, response chỉ trả token + modelId. TTS dùng native `generateContent` (không phải surface OpenAI-compatible): model `gemini-3.8-flash-lite-tts` (mặc định) hoặc `gemini-3.8-flash-tts`, 30 giọng prebuilt, mặc định `Kore`, request `responseModalities: ['AUDIO']` + một `prebuiltVoiceConfig`, response WAV hoặc `audio/L16` được chuẩn hoá thành WAV trước `decodeAudioData`. Key vẫn ở `ai:key:gemini`; không thêm host/permission, không lưu audio/transcript, không dùng TTS ngoài lookup card. **#232 (1.39.0):** lookup TTS bỏ gate provider — engine cố định Gemini preset như Máy nghe Ưu tiên AI (toggle **Ưu tiên AI** ở nhóm **Phát âm**, tab **Nghe & Nói**; model/voice chỉ hiện khi bật), reason `unsupported` bị loại khỏi contract `LookupTtsFailureReason`.

**Không làm ở v1.6:** streaming token, dịch cả transcript, provider khác trong UI, sync key/cache, local OpenCode server, retry tự động không báo.

**v1.8 — `/btw`:** dùng lại adapter/provider/key/model/effort này cho chat hỏi đáp nối tiếp theo video từ ô tra từ (spec [#41](https://github.com/nam278/riffecho/issues/41), [#42](https://github.com/nam278/riffecho/issues/42)); không đổi shape adapter hay đường dịch. Toggle riêng, mặc định tắt; câu hỏi + ngữ cảnh người học chọn, lịch sử tối đa 12 lượt chỉ trong phiên panel, không lưu.

**v1.9 — prompt `/btw`:** system prompt tuỳ chỉnh cho `/btw` (issue [#44](https://github.com/nam278/riffecho/issues/44)), mặc định là prompt hiện tại, có **Khôi phục mặc định**; lưu `Settings.aiBtwSystemPrompt` local, gửi làm system message đầu mỗi request và đóng băng theo cuộc chat. Không đổi prompt dịch, cache bản dịch hay shape adapter.

## 7. Loop engine

### 7.1. State machine

```
idle → playing → gap(0) → done        (v1.2: một lượt)
         │        │
         └────────┴── stop → idle
```

- `playing`: phát từ `startMs - 150ms` đến `endMs + 200ms`.
- `gap`: pause tại `end`. v1.2 luôn dùng `gapMs: 0`, nên tick kế tiếp vào `done`; engine vẫn giữ khả năng gap/repeats cho tương lai.
- `done`: pause tại `startMs`, phát `LOOP_PHASE done`; người học bấm **Phát lại** để chạy thêm một lượt.
- `repeats`: engine vẫn hỗ trợ 1–9; v1.2 luôn gửi `1`.
- Ghi âm là **take riêng sau lượt phát**; `LOOP_DONE` chỉ arm nút Ghi âm, không tự thu.
- Phát lại khi drill đang ở `recording` giữ nguyên phase và trạng thái arm; phát lại từ `idle`/`next`/`rated`/`error` bắt đầu lại `listening → loop → recording`.

`lib/loop.ts` giữ reducer thuần (`start`, `tick`, `stop`, `setRate`); content script gọi reducer và thực thi action lên video. Test bằng Vitest, không cần Chrome.

### 7.2. Cách chạy

- Không dùng `playerVars.end`.
- Content script giữ `requestAnimationFrame`; khi `currentTime >= end - safety` thì pause, seek `start`, chờ `seeked`. Với một lượt, phát `done` và dừng; không tự play lại. Nếu engine nhận `repeats > 1` (không dùng ở v1.2), chờ hết gap rồi play lại.
- `safety` động theo frame và `playbackRate`, không cố định `0.03`. `-0.03` luôn cắt 30ms cuối và không bù được seek async.
- Giữ cờ `seeking`; bỏ qua tick khi `video.seeking`.
- `video.play()` trả Promise; catch `NotAllowedError` (autoplay) và hướng dẫn user bấm play trên YouTube một lần hoặc dùng nút “Bật phát” trên page.
- `playbackRate` cap 0.5–2.0; pitch preserved mặc định; `ratechange` → re-apply sau ad/SPA.

### 7.3. Guard bắt buộc

- **Tab ẩn:** Chrome không gọi rAF khi tab background, nhưng video vẫn phát. Nghe `visibilitychange`, pause video + loop, phát `LOOP_STOPPED reason:'hidden'`.
- **Video selection:** dùng `#movie_player video` + `getVideoData().video_id`; fallback video visible lớn nhất. Không dùng `document.querySelector('video')` trơn vì có thể trúng ad/miniplayer/preview.
- **Ads:** `#movie_player` state class `ad-showing`/`ad-interrupting` là ngoại lệ có tài liệu của hard rule “không bám class”; hoặc so `duration` với `videoDetails.lengthSeconds`. Khi ad: pause loop; sau ad: seek lại start.
- **SPA:** nghe `yt-navigate-finish`/`yt-page-data-updated`; fallback poll `location.href` + videoId mỗi 1s khi tab hiển thị; reset state, clear loop, refetch transcript. Kiểm tra `videoId` trước khi render.
- **Shorts/live:** live → `live-unsupported`; `isLive` lấy từ `duration === Infinity` **hoặc** `#movie_player.getVideoData().isLive` (stream có DVR báo duration hữu hạn). Shorts best-effort, nếu không chắc thì báo “Shorts chưa hỗ trợ” thay vì loop sai.
- **Video đổi khi đang record:** dừng recorder, huỷ take, reset panel.

## 8. Ghi âm

### 8.1. Quyền micro

Side panel có thể bị Chrome suppress prompt và trả `Permission dismissed`. Luồng đúng:

1. Lần đầu bấm Record → `navigator.permissions.query({ name: 'microphone' })`.
2. Nếu `prompt`, mở `mic-permission.html` trong **tab thường** (không dùng `windows.create` popup) với nút “Cho phép micro”; page gọi `getUserMedia`, `track.stop()`, đóng tab. Implementation fact 2026-12-02: Chrome 145 đóng popup `windows.create` ngay sau khi mở, trước khi người học kịp Allow; tab giữ prompt ổn định.
3. Nếu `denied`, deep-link `chrome://settings/content/siteDetails?site=chrome-extension://<id>/`.
4. Sau khi grant, side panel mới gọi `getUserMedia`; quyền bền theo extension origin.

Trước prompt, hiện disclosure: “RiffEcho ghi giọng bạn để nghe lại; bản ghi chỉ nằm trên máy.” Disclosure của **Máy nghe** bám đúng engine (v1.33): engine on-device (mặc định) ghi “Khi ghi, âm thanh chỉ ở trên máy để Chrome nhận dạng; RiffEcho không lưu âm thanh hay bản chép.”; khi **Ưu tiên AI** bật, ghi “Khi ghi, âm thanh được gửi trực tiếp tới Google Gemini để hiện chữ; RiffEcho không lưu âm thanh hay bản chép.” CWS yêu cầu prominent disclosure + consent.

### 8.2. Constraint

```ts
getUserMedia({
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: 1,
    sampleRate: 48000,
  },
})
```

Chromium mặc định bật cả AEC/NS/AGC; set cả ba `false` khi so sánh giọng. Đọc `track.getSettings()` để kiểm tra. Chỉ bật “call mode” nếu sau này làm shadow mode.

### 8.3. MediaRecorder

- Đợi sự kiện `pause` của video **+ ~150ms**; không chỉ gọi `video.pause()`.
- Pre-warm stream sau lần grant đầu; giữ stream trong session; `track.stop()` khi panel đóng.
- `start(1000)`; mime `audio/webm;codecs=opus` (fallback `audio/webm`), `audioBitsPerSecond: 128000`.
- Đợi `onstart` rồi thu **ngay**, không countdown/beep; `MediaRecorder.start()` có thể trễ 0,5–1s nên trạng thái “Đang thu” chỉ hiện khi recorder thật sự chạy.
- Lần đầu cấp quyền: đóng tab quyền ngay, chờ tab YouTube active lại (tối đa ~0,8s), settle 150ms rồi thu — không bắt người học bấm Ghi âm lần nữa.
- Auto-stop: `min(15s, max(6s, segmentDuration + 2s))`; cho stop sớm.
- Giữ **một take** trong session; **Thử lại** ghi đè take hiện tại và revoke object URL cũ. Không persist audio.
- Đóng panel khi đang thu sẽ mất take; cảnh báo trước. Offscreen document là v2. Cảnh báo hiện là copy tĩnh + `beforeunload`; Chrome side panel có thể bỏ qua `beforeunload`, nên coi đây là biện pháp nhắc nhở, không phải chặn tuyệt đối.
- Đọc `getSettings()` của stream take thật; nếu thiết bị bỏ qua mono/48 kHz thì hiện cảnh báo nhỏ nhưng vẫn thu.
- Không auto-play bản ghi sau khi dừng thu. Card có **Nghe mẫu** (một lượt video), **Ghi âm**, **Nghe giọng mình** (phát take hiện tại), **Thử lại** (ghi đè) và hàng điều hướng **Câu trước / Câu sau / Bỏ qua**; mỗi lệnh phát có **Dừng** khi đang phát và chỉ một nguồn audio tại một thời điểm.
- **Thử lại** ghi đè take hiện tại. **Câu trước**/**Câu sau**/**Bỏ qua** điều hướng câu (không auto-play), xoá take/diff hiện tại và không commit game; **Câu trước**/Câu sau disabled ở đầu/cuối danh sách. Không có gate nghe trước; cả ba nút điều hướng lẫn **Thử lại** không auto-play.
- **Máy nghe (v1.30, engine chọn ở v1.33):** mặc định Chrome nhận dạng trên máy: mỗi lần recorder bắt đầu, engine mở micro extension-origin, chữ interim/final hiện trong card, audio không rời máy. Bật **Ưu tiên AI** thì hook mở phiên Gemini Live từ đúng `MediaStream` của take. Đây là transcript của lần ghi hiện tại, không phải score; **Kiểm tra** sau đó mới so câu đích bằng word-level diff dùng chung (§8.4), và không lưu storage. Lỗi token/socket/setup/gói/key chỉ hiện một hint ngắn và không chặn/không xoá bản ghi local; không có fallback ngầm giữa hai engine.
- Không persist audio v1; revoke object URL cũ.

### 8.4. Guided drill card — một câu (v1.33)

**Vị trí.** `PanelFooter` render `GuidedDrillCard` sticky ở đáy khi mode Luyện; đây là **card duy nhất** trong drill mode. Manual A/B vẫn là panel hạng nhất trong vùng scroll khi video không có caption, và mở được từ **Chỉnh A/B** trong **Tuỳ chọn** ở video có caption. Card `shrink-0`, transcript `ScrollArea` lấp phần còn lại; dùng được ở panel ~320px, **Tuỳ chọn** đóng mặc định và card gọn khoảng ≤200px khi đóng.

**Cấu trúc.**

- **Context row:** `Câu N/M` (hoặc `A/B thủ công` / `Chưa chọn câu`), range `0:04–0:08 · 4s`, nút **Tuỳ chọn**.
- **Sentence preview:** EN 1–2 dòng, VI 1 dòng khi bản dịch sẵn sàng; manual range không gắn câu nên không preview.
- **Action area:** một hàng tối đa hai nút; trước khi có take là **Nghe mẫu** + **Ghi âm**, đang ghi là **Dừng** + progress thời lượng, sau khi có take là **Nghe mẫu** + **Nghe giọng mình** và **Thử lại** + **Kiểm tra**. Sau **Kiểm tra**, card hiện khối **Máy nghe nghe được** với word-level diff + **Thử lại**. Dưới action area luôn có hàng ba nút **Câu trước / Câu sau / Bỏ qua** giống Nghe chép. Không có step indicator hay CTA theo bước.
- **Status line:** luôn hiện, `aria-live="polite"`; ưu tiên trạng thái thu → phát → lý do video bị chặn (ads/live/không tab) → hướng dẫn. Lý do disabled là chữ thấy được, không tooltip-only.
- **Máy nghe (v1.30, engine chọn ở v1.33):** khối compact trong card, hiện trạng thái kết nối/đang nghe/interim/final/empty/error/unsupported; text cuộn hoặc line-clamp để không đẩy các nút chính khỏi màn hình. Dòng disclosure + hint trước khi ghi bám engine: on-device (mặc định) nói âm thanh ở lại trên máy, và hint gói tiếng Anh khi `downloadable`/`downloading`/`unavailable`/`unsupported`; Gemini chỉ hiện sau khi bật **Ưu tiên AI**, nói audio gửi Google, thiếu key là hint. Trong iframe in-page, lỗi `not-allowed`/`service-not-allowed` của engine on-device là Permissions-Policy block: panel Máy nghe nói lý do, card chỉ còn nút **Ghi trong side panel Chrome**, không retry/fallback ngầm. Bản thân transcript không có score/percentage; sau **Kiểm tra** card mới hiện word-level diff text-match với câu đích (không phải điểm phát âm).
- **Tuỳ chọn:** tốc độ, **Chỉnh A/B**, cảnh báo audio/lỗi phát, nhắc bản ghi chỉ ở trong phiên.

**Trạng thái và CTA.**

| Trạng thái | CTA chính | CTA phụ |
| --- | --- | --- |
| Chưa có range | **Đặt A/B** | **Chỉnh A/B** trong Tuỳ chọn |
| Có range, chưa có take | **Nghe mẫu** / **Ghi âm** | **Câu trước** / **Câu sau** / **Bỏ qua** |
| Đang ghi/lưu | **Dừng** (đang ghi) | progress thời lượng |
| Đã có take | **Nghe mẫu** / **Nghe giọng mình** | **Thử lại** / **Kiểm tra**; hàng **Câu trước** / **Câu sau** / **Bỏ qua** |
| Đã Kiểm tra | **Thử lại** | khối diff + thưởng game; hàng **Câu trước** / **Câu sau** / **Bỏ qua** |
| Mic denied | **Mở cài đặt micro** / **Ghi trong side panel Chrome** | — |

**State model.** `lib/drill.ts` giữ `idle | listening | loop | recording | reviewing | next | error`; `lib/drill-card.ts` map recorder/playback/range thành context row và status line, card và test dùng helper này, không lặp mapping trong JSX. Không còn `take2`, `rated`, rating, A/B/A hay `TAKE_HEARD`. **Kiểm tra** không thêm phase vào drill machine: kết quả sống ở `use-panel-drill` (`checkResult`) theo take hiện tại và bị xoá ở mọi biên ghi lại/đổi câu/đổi mode/video.

**Kiểm tra và word diff (v1.33).** **Kiểm tra** chỉ bấm được khi đã có take, câu đích là segment có ≥1 từ, engine đã load và usable, transcript không ở `connecting`/`listening`, không `error`, và có ít nhất một từ (`drillCheckGate` trong `features/drill/drill-check.ts`; action disabled + hint ngắn). Handler gọi `buildDrillCheckResult` → `checkDictation(target, transcript, { ignoreEdgeExtras })`, đúng tokenizer/align/near-miss/`ignoreEdgeExtras` của Nghe chép, và trả `null` cho text rỗng nên không commit. Card render diff bằng `DictationResultView`/`WordDiff` dùng chung, nhãn **Máy nghe nghe được**, kèm câu “Đây là chữ Máy nghe nghe được, không phải điểm phát âm.” Không auto-commit khi dừng ghi; **Thử lại** trước hay sau Kiểm tra đều không cộng thêm, và diff bị xoá khi ghi lại/đổi câu/đổi mode/video.

**Game dùng chung (v1.33).** **Kiểm tra** commit đúng một lần qua `dictationGame.onChecked({ videoId, segment, result, bypass: null })` trên instance `useDictationGame` của panel; key `videoId|segmentId` đã dedupe nên câu đã tính ở Nghe chép không tính lại ở Luyện và ngược lại trong cùng phiên panel. **Thử lại** trước/sau Kiểm tra, **Câu trước**/**Câu sau**/**Bỏ qua**, STT trống/lỗi/unavailable và manual A/B không commit. Game tắt vẫn cho **Kiểm tra** + diff; chỉ ẩn HUD/reward, Tàng Kinh Các vẫn đọc. Không lưu audio/transcript/diff.

**Playback.** `useDrillPlayback` là owner của `<audio>` take; không hai nguồn phát cùng lúc. **Nghe mẫu** đi qua drill machine (`session.playRiff`) vì `LOOP_PHASE` dẫn trạng thái; `playTake` dừng video trước khi phát take. **Dừng** cancel playback + `STOP`; panel ẩn (`visibilitychange`) cũng dừng sample/take đang chạy trong Luyện (Xem không bị ảnh hưởng). Không auto-play sau thu, **Thử lại** hay **Câu trước**/**Câu sau**/**Bỏ qua**; cả ba nút điều hướng chỉ chọn câu (`focusRiff`).

**Take.** Chỉ một take trong phiên; take mới thay take cũ và revoke URL cũ. **Nghe giọng mình** phát take hiện tại; **Thử lại** ghi lại cùng câu và **giữ take cũ tới khi take mới lưu xong** (mic/permission/hardware lỗi giữa chừng không làm mất bản ghi cũ). **Câu trước**/**Câu sau**/**Bỏ qua** luôn có sau khi có range; rời câu xoá take/diff hiện tại và không commit game, giống Nghe chép. Đổi câu/đổi video reset take. Mỗi take lưu xong +1 `attempts`; không thêm status mới, `good`/`again` cũ vẫn đọc/hiển thị.

**Copy.** Primary UI dùng **câu**, **Nghe mẫu**, **Ghi âm**, **Nghe giọng mình**, **Thử lại**, **Kiểm tra**, **Câu trước**, **Câu sau**, **Bỏ qua**; bỏ “riff”, “A/B/A”, “Đánh giá”, “Chưa”, “Đạt”, “Luyện lại” khỏi card. “Riff” chỉ còn là ngôn ngữ brand/docs.

**Accessibility.** Thu/lưu và lý do disabled nằm trong status line `aria-live`; nút có `aria-label` đầy đủ. Không dùng tooltip làm lý do disabled duy nhất; không tự ép focus sang control mới, người dùng bàn phím Tab tới hành động kế tiếp. Không thêm React Testing Library/DOM harness: test state/status ở `tests/lib/drill.test.ts` và `tests/lib/drill-card.test.ts`.

**Không đổi.** Storage shape, quyền, outbound path, Xem/Nghe chép và hợp đồng `PLAY_RIFF` một lượt; progress chỉ tăng `attempts` mỗi take, `good`/`again` cũ vẫn đọc/hiển thị.

### 8.5. Nghe chữ trực tiếp — Máy nghe (v1.30; engine chọn ở v1.33)

**Hai engine.** Máy nghe có đúng hai engine, chọn bằng `Settings.aiLivePreferAi` (mặc định **tắt**):

- **On-device (mặc định)** — Chrome Web Speech `SpeechRecognition` với `processLocally = true`, `lang = 'en-US'`, `continuous = true`, `interimResults = true`, quality `dictation`. Recognition tự mở micro extension-origin và chạy trong Chrome; audio **không rời máy**, hook không đọc `MediaStream` của take và không gọi endpoint token. Cần gói tiếng Anh on-device; `SpeechRecognition.available({ langs, processLocally, quality })` trả `available`/`downloadable`/`downloading`/`unavailable`, còn thiếu constructor hoặc thiếu `processLocally` là `unsupported`. Probe thử `dictation` trước; nếu Chrome báo `unavailable` thì fallback quality mặc định `command` (macOS Chrome 158) và giữ đúng quality đó cho lần install/probe sau. Chrome có thể tự `end` giữa các khoảng lặng; hook restart ngắn (150ms, tối đa 5 lần không có kết quả) và chỉ coi là dừng thật khi hết giới hạn.
- **Google Gemini Live (opt-in)** — chỉ khi `aiLivePreferAi` bật; dùng `Settings.aiLiveModel` (mặc định `gemini-3.5-transcribe-live`), key Gemini và host hiện có. Audio của take được stream tới Gemini trong lúc ghi.

`Settings.aiLiveProvider` (v1.30) chỉ còn là dữ liệu migration: profile chưa từng có `aiLivePreferAi` mà lưu `gemini` được chuyển thành `aiLivePreferAi: true`; field này không bao giờ quyết định engine. Không có fallback ngầm giữa hai engine: thiếu gói/thiếu key chỉ hiện một hint ngắn, bản ghi local vẫn chạy bình thường.

**Cài đặt → Nghe & Nói.** Toggle **Ưu tiên AI** (tắt = Chrome trên máy, audio không rời máy; bật = Google Gemini, audio rời máy khi ghi, cần key). Dưới toggle:

- **On-device:** trạng thái gói — `Đã có gói tiếng Anh`, `Chưa tải gói tiếng Anh`, `Đang tải gói tiếng Anh…`, `Chưa dùng được gói tiếng Anh`, `Chưa hỗ trợ trên máy` — và nút **Tải gói tiếng Anh** gọi `SpeechRecognition.install({ langs: ['en-US'], processLocally: true, quality })` **trực tiếp trong click task**, với `quality` lấy từ probe (`dictation` hoặc fallback `command`); Chrome 158 chỉ thực sự bắt đầu tải khi có `processLocally: true`. Không tải ngầm, không tải từ background. Nút chỉ hiện ở `downloadable`/`unavailable` khi constructor có static `install`, và disable trong lúc gói đang tải. Trong iframe in-page trên YouTube, Chrome trả `unavailable` cho mọi quality và `install()` fail ngay (dù Permissions-Policy cho phép feature), nên tab Nghe & Nói **không hiện nút tải** mà hiện **Mở side panel Chrome** để tải gói ở top-level; card Luyện cũng hint sang side panel. Ở top-level, hook poll `available()` trong lúc `install()` còn pending để badge chuyển ngay sang `Đang tải gói tiếng Anh…` thay vì đứng ở `Chưa tải gói` suốt thời gian tải.
- **Gemini:** trạng thái key Gemini (đọc `ai:key:gemini`; thiếu thì trỏ sang **Cài đặt → AI**), hint lỗi đọc key riêng, và select **Model nghe trực tiếp** chỉ hiện khi `Ưu tiên AI` bật.

Settings tự probe gói qua `useDeviceSpeech` để tab Nghe & Nói vẫn đúng khi Gemini đang được chọn; drill controller báo `availability: null` lúc đó. Đổi toggle/model lưu ngay và áp cho lần ghi kế. Không có key editor thứ hai.

**Token (chỉ Gemini).** Panel gửi `LIVE_TRANSCRIBE_TOKEN`; background chỉ mint khi `aiLivePreferAi` bật, đọc key Gemini + `aiLiveModel`, rồi `POST https://generativelanguage.googleapis.com/v1beta/auth_tokens` với key trong `x-goog-api-key`. Body khoá `bidiGenerateContentSetup` cho `models/<model>`, `generationConfig.responseModalities: ['TEXT']`, `inputAudioTranscription.languageCodes: ['en-US']`; `uses: 1`, `expireTime` ~30 phút, `newSessionExpireTime` ~1 phút. Background trả `{ token, modelId }`; token không persist, key không vào URL WebSocket/panel/log. `aiLivePreferAi` tắt trả `unsupported` dù có key; thiếu key trả `key-missing`, lỗi khác `failed`.

**Audio (Gemini).** Panel mở constrained WebSocket `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=…` với token ngắn hạn. AudioWorklet `public/live-transcribe-worklet.js` chuyển Float32 mic thành PCM signed 16-bit little-endian, mono 16 kHz, chunk ~100 ms (1.600 sample), gửi base64 mime `audio/pcm;rate=16000`. Graph là source → worklet → gain 0 → destination, nên mic không bị monitor ra loa. Panel buffer tối đa ~3 giây trước `setupComplete` rồi flush; dừng ghi gửi `audioStreamEnd: true`, chờ ~1,5 giây cho chữ cuối rồi đóng. Dừng trước `setupComplete` vẫn giữ buffer và chờ setup trong timeout hiện có, sau đó flush + stream end + settle; setup timeout hiện hint thay vì empty. Huỷ/riff change/video change/panel close/unmount abort socket, worklet, AudioContext và timer; session id ngăn token/socket muộn gắn vào lần ghi mới.

**Transcript.** `setupComplete` chuyển trạng thái listening. `serverContent.interimInputTranscription.text` thay interim; `serverContent.inputTranscription.text` nối vào finals. Engine on-device dùng `resultIndex`: final nối một lần, partial thay interim. `error`/`goAway`/`onerror` map thành một hint ngắn. Chỉ có **một transcript hiện tại**, không map theo take; xoá khi ghi mới, đổi riff, xoá take, đổi video hoặc đóng panel. Không AI commentary/score/percentage. Luyện **Kiểm tra** (§8.4) mới gọi `checkDictation` dùng chung để tạo word-level diff text-match với câu đích; transcript tự nó không bị chấm.

**Trạng thái UI.** connecting (`Đang kết nối…`), listening, interim, final, empty (`Chưa nghe được từ tiếng Anh nào.`), stopped/done, error, unsupported. Hint theo engine: on-device thiếu/đang tải gói lấy copy từ `lib/device-speech.ts`; Gemini thiếu key là hint. Trong iframe in-page (`allow="microphone; translator; on-device-speech-recognition"`), `not-allowed`/`service-not-allowed` của engine on-device là **Permissions-Policy block**: state `policyBlocked`, card đổi sang nút **Ghi trong side panel Chrome** thay vì Thử lại và không fallback ngầm sang Gemini. Khối nằm trong `GuidedDrillCard`, line-clamp/scroll để giữ CTA; card dùng `drillCheckGate` để disable **Kiểm tra** khi transcript chưa chốt/trống/lỗi/engine unavailable, và chỉ hiện diff sau khi người học bấm. Không có block scoring nào khác.

**Privacy và failure.** Audio chỉ rời máy khi người học bật **Ưu tiên AI** và bấm ghi trong Luyện; engine on-device mặc định không gửi audio hay gọi token. Token request chỉ chứa model config, không chứa nội dung người học; RiffEcho không lưu audio/transcript. Mọi lỗi live đều không chặn, không làm chậm và không xoá bản ghi local. Host Gemini và permission hiện có là đủ; nếu Chrome thực sự đòi thêm `wss://` host permission thì dừng và đánh giá lại thay vì thêm ngầm.


## 9. Lưu trữ

`chrome.storage.local`, tách key để không rewrite cả kho mỗi 500ms:

```ts
type RiffState = {
  status: 'new' | 'again' | 'good';
  repeats: number;          // legacy; v1.2 ghi 1, flow không đọc
  attempts: number;
  goodCount: number;
  lastAt: number;
};

type VideoRecord = {
  videoId: string;
  title: string;
  channel: string;
  durationMs: number;
  thumbnailUrl: string;
  transcript: {
    segments: Segment[];
    track: 'manual' | 'asr';
    format: 'srv3' | 'json3';
    lang: string;
    fetchedAt: number;
    parserVersion: number;
  };
};

type Progress = {
  activeSegmentId: string | null;
  loopMarks: { id: string; startMs: number; endMs: number; label?: string }[];
  riffState: Record<string, RiffState>;
  lastOpenedAt: number;
};

type AiTranslationCache = {
  version: 1;
  updatedAt: number;
  entries: Record<
    string, // provider|model|effort|baseUrl|fnv1a(context + separator + text)
    { translation: string; at: number }
  >;
};

type DictationGameProfile = {
  version: 1;
  level: number;          // 1–99
  xp: number;             // XP trong cấp hiện tại, không phải lifetime
  streak: number;
  bestStreak: number;
  totalSentences: number;
  totalPerfect: number;
  journey: {
    tribulation: number;  // số kiếp nạn đã xong, 0–81
    runs: number;         // số lần Thỉnh Kinh
    scriptures: string[]; // chapter-1…chapter-9, final
    ngos: string[];       // ngo-1…ngo-81, giữ qua các lần thỉnh kinh
  };
  updatedAt: number;
};

type PageSubtitleStyle = {
  en: {
    fontFamily: 'youtube' | 'nunito' | 'bangers' | 'serif' | 'mono';
    fontWeight: number;          // 300–900
    italic: boolean;
    color: 'auto' | string;      // auto hoặc #rrggbb
    sizePercent: number;         // 75–160
    shadow: 'auto' | number;     // 0–100, luôn màu đen
  };
  vi: { /* cùng shape, mặc định weight 400 */ };
  background: {
    mode: 'auto' | 'custom';
    color: string;               // #rrggbb
    opacity: number;             // 0–100
  };
};

type Index = {
  version: 1;
  videoIds: string[];
  settings: {
    defaultRepeats: number;   // legacy; v1.2 không đọc
    defaultRate: number;      // 1.0
    gapMode: 'short' | 'normal' | 'long'; // legacy; v1.2 không đọc
    uiLang: 'vi' | 'en';
    theme: 'light' | 'dark' | 'system'; // system
    themeStyle: 'notebook' | 'comic' | 'studio' | 'editorial' | 'cassette';   // notebook
    translationEnabled: boolean;        // false
    translationSource: 'auto' | 'on-device' | 'youtube' | 'ai'; // auto
    preferVietnameseCaptions: boolean; // true; track VI có sẵn trước tlang=vi
    preferAiOverOnDevice: boolean;     // false; Tự động: track VI có sẵn → AI → tlang=vi → on-device
    aiProvider: string;                // 'gemini'
    aiModel: string;                   // 'gemini-3.5-flash-lite'
    aiEffort: string;                  // 'low' hoặc '' nếu model không có effort
    aiBtwEnabled: boolean;             // false; /btw chat: panel theo video, popup nhanh không context
    aiBtwSystemPrompt: string;         // '' = prompt mặc định; panel /btw only
    aiTtsEnabled: boolean;             // false; Google TTS cho lookup card
    aiTtsVoice: string;                // 'Kore'; 30 giọng prebuilt
    aiTtsModel: string;                // 'gemini-3.8-flash-lite-tts'
    aiLivePreferAi: boolean;           // false; v1.33 engine: false = on-device, true = Gemini Live
    aiLiveProvider: string;            // legacy v1.30 ('selected' | 'gemini'); chỉ migrate, không quyết định engine
    aiLiveModel: string;               // 'gemini-3.5-transcribe-live'
    practiceMode: 'watch' | 'practice' | 'dictation'; // watch
    autoScroll: boolean;               // true; Xem tự cuộn theo câu đang phát
    pageSubtitle: boolean;             // true; thanh phụ đề độc lập trên watch page
    pageSubtitleInVideo: boolean;      // false cho profile mới/thiếu field; true = overlay trong player, false = row dưới
    pageSubtitleStyle: PageSubtitleStyle; // toàn cục; en/vi + background dùng chung hai surface
    panelSurface: 'side' | 'in-page';   // v1.24; side panel Chrome hoặc panel trong trang
    inPagePanelWidth: number;           // v1.24; 320–560px, mặc định 360
    dictationGame: boolean;             // v1.32; true = bật lớp game Tây Du Ký (Nghe chép + Luyện)
    dictationIgnoreEdgeExtras: boolean; // v1.32; true = bỏ qua từ lệch đầu/cuối khi Nghe chép và Kiểm tra
    lookupEnabled: boolean;            // true
    lookupSelection: boolean;          // true; bôi đen để tra
    lookupDoubleClick: boolean;        // true; click đúp một từ
    lookupAutoOpen: boolean;           // true; tắt thì hiện nút Tra
    lookupPage: boolean;               // true; bôi đen trên mọi trang
  };
};

// keys:
//   video:<videoId>          -> VideoRecord
//   progress:<videoId>       -> Progress
//   index                    -> Index
//   ai:key:<providerId>      -> string (API key; không nằm trong index)
//   ai-translation:<videoId> -> AiTranslationCache
//   game:dictation           -> DictationGameProfile (profile game toàn cục, không theo video)
//   game:play                -> DictationGamePlay (nộ, HP boss, bậc thẻ)
```

- `id = seg_<startMs>`; ổn định qua re-fetch. Không dùng `segmentIndex` làm key stats.
- `defaultRepeats`, `gapMode`, `RiffState.repeats` giữ trong schema để index cũ đọc được; v1.2 không dùng để điều khiển playback.
- Bản dịch on-device/YouTube là **session-only**: không thêm field vào `VideoRecord`/`TranscriptRecord`, không persist text dịch. Bản dịch AI dùng key riêng `ai-translation:<videoId>` (`AiTranslationCache`), chỉ lưu bản dịch tiếng Việt, không lưu text EN.
- API key AI lưu ở `ai:key:<providerId>` ngoài index; không sync, không log, không mã hoá. Base URL manual là `Settings.aiManualBaseUrl`; manifest chỉ khai báo `optional_host_permissions` cho `https://*/*`, `http://localhost/*`, `http://127.0.0.1/*`, và extension chỉ xin đúng origin khi người học bấm **Lưu endpoint**. `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` để content script không đọc được.
- Cache AI: TTL 30 ngày, tối đa 2.000 entry/video và 50 video (LRU); ghi debounce 1s cho hàng visible, câu active flush ngay sau khi dịch xong, flush thêm `pagehide`/`visibilitychange`; mỗi context seed session một lần, session miss đọc lại document của video để thấy entry context kia vừa ghi (load cũ bị sequence/generation loại); entry hết hạn/bản ghi hỏng bị xoá. Xoá cache khi xoá video, khi vượt quota, hoặc bằng nút **Xoá cache** trong **Cài đặt → AI**.
- `practiceMode` và `autoScroll` là preference toàn cục từ v1.3, không thuộc video; đổi video không reset. Mặc định `watch` + `autoScroll: true`; index cũ thiếu field nhận default qua zod. `practiceMode` nhận thêm `dictation` từ v1.10 nhưng phiên Nghe chép (câu hiện tại, draft, entry, rate, giá trị mirror của `dictationIgnoreEdgeExtras`) chỉ nằm trong bộ nhớ panel, không thêm field vào `Progress`/`VideoRecord` và mất khi đóng/reload panel (§19).
- `pageSubtitle` là preference toàn cục từ v1.11, mặc định bật; tắt thì content script remove bar ngay cả khi panel đóng. `pageSubtitleInVideo` (v1.16; mặc định đổi ở v1.17): profile mới hoặc thiếu field nhận `false` → host là first child của `#below` như v1.12 (row full-width, theo theme YouTube). Giá trị `true` đã lưu từ v1.16 được giữ nguyên — không có migration lật placement; bật **Phụ đề trong video** đưa host vào `#movie_player`, canh giữa, sát đáy player (`bottom: 0`, padding trong 4px — chủ app 2026-12-15, giống mobile), tự hiện trong fullscreen. Thanh phụ đề tự fetch caption và giữ câu/bản dịch trong bộ nhớ content script; không ghi câu/bản dịch vào storage. `practiceMode = dictation` ẩn bar vì mode này che đáp án.
- `pageSubtitleStyle` (v1.17) là style toàn cục cho thanh phụ đề, không theo video: `en`/`vi` line style + `background` dùng chung. Zod default từng field nên index cũ/partial nhận đúng look v1.17 (font YouTube, EN 500 / VI 400, EN italic tắt / VI italic bật mặc định — chủ app 2026-12-15, màu/edge/intensity/nền auto, size 100%; overlay edge là Drop Shadow từ v1.23); ghi full style (không patch nửa object), guard/equality broadcast so sánh cả nested style. Reset từng dòng/tất cả chỉ đổi style, không đụng `pageSubtitle`/`pageSubtitleInVideo`; không thêm field per-video, permission hay đường text ra ngoài. Chi tiết auto/custom và preview ở §20.1.
- `panelSurface`/`inPagePanelWidth` (v1.24) là preference toàn cục, không theo video: surface `side` (mặc định cho profile cũ/thiếu field) hoặc `in-page`, width 320–560px mặc định **360**. Width do host clamp khi kéo và background clamp lại ở biên storage; ghi debounce ~300ms khi kéo, flush khi đóng host/unmount. Surface đổi qua popup hoặc handoff mic; đóng host không xoá surface/width, nên mở lại dùng đúng lựa chọn. Host chrome đọc thêm `theme`/`themeStyle` để bar/gutter khớp panel ở cả sáng/tối và năm skin. Không thêm permission, host permission, outbound path hay storage per-video.
- `dictationGame` (v1.32) là preference toàn cục, mặc định **bật** cho profile cũ/thiếu field; tắt thì ẩn HUD và dừng load/ghi profile game nhưng **không xoá** `game:dictation`, và dòng **Tàng Kinh Các** trong Cài đặt vẫn đọc được (read-only). Không thêm field per-video, permission hay outbound path.
- `dictationIgnoreEdgeExtras` (v1.32) là preference toàn cục cho Nghe chép, mặc định **bật** cho profile cũ/thiếu field: bật thì từ gõ dư ở đầu/cuối câu vào `ignoredExtras`; tắt thì diff strict. Card không còn toggle riêng; `useDictation` mirror giá trị vào từng phiên trong bộ nhớ panel khi tạo session hoặc khi setting đổi, nên đổi video không mang lại giá trị cũ. Không thêm field per-video hay outbound path.
- `game:dictation` (v1.32) là **một profile game toàn cục**, không theo video: level 1–99, XP trong cấp, streak/bestStreak, totalSentences/totalPerfect, journey `{ tribulation 0–81, runs, scriptures (id trang của các quyển đã ship), ngos (id ngộ của các quyển đã ship) }` và `updatedAt`. Id Quyển 1 không tiền tố (`chapter-1…9`, `final`, `ngo-1…81`), id Quyển 2 và Quyển 3 có tiền tố `q2-` / `q3-` (`q2-chapter-1…9`, `q2-final`, `q2-ngo-1…81`, `q3-chapter-1…9`, `q3-final`, `q3-ngo-1…81`; xem mục 22). Zod strict ở biên storage: id phải thuộc **đúng tập id của các quyển đã ship** (`dictationGameScriptureIds()` / `dictationGameNgoIds()` dựng từ `DICTATION_GAME_VOLUMES`), nên id quyển chưa ship (`q4-…`), sai dạng (`q3-ngo-82`, `q3-ngo-01`, `Q3-final`) hay trùng đều bị từ chối; `scriptures`/`ngos` unique, `scriptures` ≤ **30** và `ngos` ≤ **243** (kích thước hai tập id, tự lớn theo số quyển), `bestStreak >= streak`; `version` vẫn là **1** và schema vẫn strict, profile cũ chỉ có id Quyển 1 đọc nguyên vẹn; record hỏng bị drop và lần đọc sau trả `null` (shape orb v1.31 chưa từng ship cũng bị loại, không migrate). **Rủi ro hạ về bản cũ:** bản cũ chỉ nhận id của các quyển nó biết (≤ 1.33.1 chỉ Quyển 1; bản có Quyển 2 chỉ Quyển 1–2), nên với profile đã có id `q2-…` hoặc `q3-…` nó coi record là hỏng — `getDictationGame` trả `null` **và xoá key `game:dictation`**, rồi panel bắt đầu hành trình mới (mất cấp/XP/chuỗi và cả id Quyển 1, không chỉ phần Quyển 2). Không migrate, không đổi version; chấp nhận vì extension tự cập nhật nên hạ bản là hiếm. Game persist đúng hai key: `game:dictation` (hành trình) và `game:play` (mục dưới); phiên Nghe chép/draft/kết quả/video progress không đổi và không ghi vào đây.
- `game:play` (2026-12-24) là nửa còn lại của cùng profile: `{ version: 1, rage 0–100, bossDamage 0–399, tiers { id ngộ: 'rare' | 'epic' } }`; zod strict. Bản ghi cũ còn `days`/`week`/`quests` (nhiệm vụ ngày, đã bỏ 2026-12-24) vẫn đọc được: ba field đó bị bỏ qua và không được ghi lại ở lần ghi kế tiếp, nộ, HP boss và bậc thẻ giữ nguyên. Chiêu đang chọn **không** lưu. `tiers` chỉ giữ id đang có trong `journey.ngos` (lọc cả khi đọc lẫn ghi). Thiếu hoặc hỏng → mặc định, **không bao giờ đụng** `game:dictation`. `game:dictation` giữ nguyên shape để bản cũ vẫn đọc được hành trình. Mọi ghi là **một** read-modify-write đọc lại cả hai key, áp thay đổi rồi ghi cả hai trong **một** `area.set`, tuần tự trong chuỗi ghi của trang và trong Web Lock `riffecho:game` (khi có) để hai panel mở cùng lúc không ghi đè nhau; panel đang mở nghe `chrome.storage.onChanged` để cập nhật.
- `lookup*` là preference toàn cục từ v1.4; mặc định bật bôi đen, click đúp, tự mở card. Đổi video/mode không reset. Không lưu kết quả tra vào storage (chỉ cache session trong bộ nhớ). `lookupPage` mặc định bật từ v1.5.
- `themeStyle` là preference toàn cục từ v1.5, tách khỏi `theme` (Sáng/Tối/Hệ thống); mặc định **`notebook`** từ v1.28, mirror `localStorage` để tránh nháy skin. Từ v1.25 có năm giá trị `comic`/`studio`/`notebook`/`editorial`/`cassette`; giá trị `minimal` cũ được migrate sang `studio` khi đọc index và khi đọc mirror.
- `done` suy ra từ `status === 'good'`; progress bar tính theo số riff **đã có ít nhất 1 take**, không theo `good`.
- `parserVersion` tăng mỗi lần đổi merge (hiện **3**); cache chỉ dùng nếu khớp. Vị trí theo id cũ được map theo thời gian (§6.4).
- Cache transcript 7 ngày; mở panel dùng cache ngay, refresh nền.
- `chrome.storage.local` ~10MB; cap 50 video hoặc 5MB, LRU + nút xoá; xử lý `QUOTA_BYTES`.
- Chỉ debounce ghi `progress:<id>`; flush khi `pagehide`/`visibilitychange`/click riff; serialize write queue.
- `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` nếu content script không cần đọc.
- Không persist audio v1.
- `aiTtsEnabled`/`aiTtsVoice`/`aiTtsModel` (v1.30) là preference toàn cục cho phát âm lookup: mặc định tắt, giọng `Kore`, model `gemini-3.8-flash-lite-tts`; unknown voice/model resolve về default khi dùng. Không lưu audio TTS.
- `aiLivePreferAi`/`aiLiveProvider`/`aiLiveModel` (engine từ v1.33; field v1.30) là preference toàn cục cho live transcription: `aiLivePreferAi` mặc định **false** = Chrome on-device; profile chưa từng có field này mà lưu `aiLiveProvider: 'gemini'` được migrate sang `aiLivePreferAi: true`, còn `aiLiveProvider`/`aiLiveModel` (mặc định `gemini-3.5-transcribe-live`, unknown resolve về default) chỉ còn là migration/model của engine Gemini. Không lưu audio, token hay transcript; phiên live chỉ sống trong bộ nhớ panel. Token ephemeral không nằm trong index/storage.
- v1.33 không thêm storage key: tab **Nói** dùng `aiLivePreferAi`/`aiLiveModel` hiện có, gói tiếng Anh do Chrome quản lý, còn Luyện **Kiểm tra**/word diff và game dùng `game:dictation` + counted set phiên panel hiện có. Không lưu audio, transcript, diff hay kết quả Kiểm tra; không thêm permission/host/outbound path.

## 10. Cấu trúc file

```
riff/
├── wxt.config.ts                # manifest; WAR chỉ sidepanel.html cho YouTube (v1.24)
├── vitest.config.ts             # @/ alias cho test
├── components.json
├── entrypoints/
│   ├── background.ts            # message router + tab resolution + fallback fetch + live token route
│   ├── background/ai-translation.ts # AI dịch hộ thanh phụ đề (key/cache ở background)
│   ├── background/live-transcribe.ts # mint ephemeral Gemini Live token (key ở background)
│   ├── background/lookup-tts.ts # Gemini TTS cho lookup card (key + model/voice ở background)
│   ├── content.ts               # video controller + loop + SPA/ads/visibility
│   ├── content/transcript.ts    # runtime caption fetch + srv3 parse
│   ├── youtube-main.content.ts  # MAIN world: player response + getAudioTrack
│   ├── lookup.content.tsx       # page-wide lookup Shadow DOM (mọi trang)
│   ├── in-page-panel.content.ts # host panel trong trang: closed Shadow DOM, iframe, resize/close (v1.24)
│   ├── page-subtitle.content.tsx # thanh phụ đề độc lập (row dưới mặc định / overlay khi bật, watch page)
│   ├── mic-permission/          # extension page xin quyền micro
│   │   ├── index.html
│   │   ├── main.tsx
│   │   └── page.css
│   ├── sidepanel/
│   │   ├── index.html
│   │   └── main.tsx
│   └── popup/                   # Cài đặt từ icon + nút mở side panel (v1.22)
│       ├── index.html
│       ├── main.tsx
│       └── popup.css
├── app/popup/
│   ├── App.tsx                  # khung popup + hai nút Mở side panel / Hiện trên trang
│   ├── rules.ts                 # gate watch, plan surface, copy lỗi (thuần, v1.24)
│   └── use-popup-controller.ts  # compose preference hooks, không có video state
├── app/sidepanel/
│   ├── App.tsx                  # nối controller, render PanelView
│   ├── panel-view.tsx           # composition shell
│   ├── use-panel-controller.ts  # state + drill + hành động liên feature
│   ├── use-panel-state.ts       # store view, prefs, session, lookup, translation
│   ├── use-panel-drill.ts       # card một câu + Kiểm tra/diff + recorder/playback + transport
│   ├── components/              # panel-{header,content,footer,dialogs}, dormant-panel, loading-riffs
│   ├── store/                   # một zustand store dùng chung, tách theo slice
│   ├── rules/                   # thuần: range, drill, copy, guard, panel-surface — tách theo nhóm
│   ├── guards.ts                # runtime reply guards
│   ├── progress.ts              # đọc/ghi progress debounce
│   ├── messaging.ts             # sendRouteMessage
│   ├── apply-theme.ts           # áp .dark, mirror localStorage
│   ├── fonts.css                # @fontsource, panel only
│   ├── style.css
│   └── hooks/                   # usePracticeModePreference, usePanelSurface, useMicPolicyHandoff
├── features/
│   ├── ai/{btw.ts,components,hooks} # /btw parser+prompt, BtwDialog, useBtwChat · useAiSettings, useAiConfig, useAiProviderPreference, useBtwPreference, useSpeakingSettings
│   ├── drill/{components,hooks,drill-check.ts} # GuidedDrillCard, LiveTranscriptPanel, LoopBar, ManualAbPanel · drill-check gate + shared diff · drill-playback-policy, useDrill, useDrillPlayback, useLiveTranscript, useRecorder + hooks/recorder/
│   ├── dictation/{components,hooks} # DictationCard, DictationSummary, DictationEmptyState · useDictation
│   ├── dictation-game/{components,hooks} # DictationGameHud, StoryBanner, BossPage, JourneyDrawer, ScriptureLibrary/Reader/Story/VolumeSelector, PrestigeCard · useDictationGame, banners/share/preference/library hooks
│   ├── dictation-game/{art,copy,journey,keys,library,rules,share,share-canvas,story}.ts # pure view models theo quyển, art registry (34 khoá), reader key guard, tải PNG share (vẽ ở components/game/share-canvas.ts) (+ journey-drawer/scripture-dialog CSS)
│   ├── lookup/{components,hooks} # LookupCard, LookupStack, PanelLookupInput, PageLookupOverlay · useTextLookup, useLookupPreference
│   ├── page-subtitle/{components,hooks} # PageSubtitleBar, PageSubtitlePreview, PageSubtitleSettings · usePageSubtitlePreference, usePageSubtitleStylePreference; view-model thuần ở lib/page-subtitle-settings.ts
│   ├── session/{components,hooks} # VideoHeader, SavedVideosDialog · useRiffSession + hooks/riff-session/, useProgressPersistence
│   ├── settings/{components,hooks,popup-settings-view.ts,settings-types.ts,tabs.ts} # SettingsDialog + SettingsContent (dùng chung popup) · five-tab order, useSettingsTabs, useThemePreference, useDeviceSpeech, SpeakingSettingsSection · readiness state cho popup
│   ├── transcript/{components,hooks} # SegmentList · useAutoScrollPreference
│   └── translation/{ai-translation.ts,ai-translation-cache.ts,popup-translation-readiness.ts,hooks/} # active/visible/prefetch lifecycle, prompt/cache key, per-video persistence, popup readiness probe
├── lib/
│   ├── ai/{client,providers,types,capabilities,tts,voices}.ts # OpenAI-compatible chat + Gemini capabilities/TTS (không chrome/React/translation type)
│   ├── messages.ts              # contract
│   ├── in-page-panel.ts         # surface/width/lifecycle + message contract (thuần, v1.24)
│   ├── page-subtitle.ts         # settings slice + request/response contract/validate (pure)
│   ├── page-subtitle-style.ts   # style defaults/guard/equality + resolver auto/custom (pure)
│   ├── background-router.ts     # stateless command router (ports)
│   ├── background-transcript.ts # ANDROID fallback + parse in background
│   ├── player-relay.ts          # MAIN ↔ isolated relay protocol
│   ├── youtube.ts               # URL, track, srv3/json3 parse, errors
│   ├── segmentation.ts          # word timing, caption noise, sentence cuts (§6.4)
│   ├── youtube-dom.ts           # video selection, visible layout, ad/live helpers
│   ├── loop.ts                  # state machine + gap (engine)
│   ├── drill.ts                 # drill state machine
│   ├── drill-card.ts            # one-sentence card context/status mapping (thuần, v1.33)
│   ├── device-speech.ts         # Chrome on-device speech support/availability/reducer (thuần, v1.33)
│   ├── dictation.ts             # Nghe chép engine: tokenize, diff, session/queue (thuần)
│   ├── dictation-align.ts       # weighted word alignment
│   ├── dictation-words.ts       # equivalent words, fillers, near misses
│   ├── dictation-game/{battle,cadence,content,data,index,journey,manifest,play,profile,store,unlock,volume,volume-2,volume-3}.ts # quyển (`volume.ts` = type/registry/resolver, `volume-2.ts` / `volume-3.ts` = data Quyển 2 / 3, `manifest.ts` = id/số quyển text-free cho storage) + 81 kiếp nạn/9 chặng + bosses/companions + ngộ/scripture content + XP/streak/prestige engine + lệnh ẩn (thuần)
│   ├── lru.ts                   # LRU map dùng chung cho phiên /btw + Nghe chép
│   ├── modes.ts                 # practice mode capabilities + playing-segment helper
│   ├── lookup.ts                # external dictionary/translation fetch + cache; cap 500, phrase bỏ dictionary
│   ├── live-transcribe.ts       # live token/setup/PCM/parser contract (thuần)
│   ├── base64.ts                # byte-level base64 cho AI audio (thuần)
│   ├── wav.ts                   # PCM16 mono → WAV container (thuần)
│   ├── lookup-stack.ts          # pure root/child card chain (max 3)
│   ├── translation.ts           # source resolution, range alignment, copy, Translator port
│   ├── recorder.ts              # recorder/ABA state machines + pure policy
│   ├── storage.ts               # wrapper chrome.storage.local
│   ├── format.ts                # mm:ss, truncate
│   ├── theme.ts                 # resolve/cycle Sáng-Tối-Hệ thống (pure)
│   └── utils.ts                 # cn
├── components/
│   ├── ui/                      # shadcn copy-ins (Base UI, base-nova)
│   ├── DictationResultView.tsx  # khối đếm từ/diff dùng chung Nghe chép + Luyện Kiểm tra
│   ├── SentenceNavRow.tsx       # hàng Câu trước / Câu sau / Bỏ qua dùng chung hai mode
│   ├── EmptyState.tsx
│   ├── ModeToggle.tsx
│   ├── PreferenceToggle.tsx     # toggle bật/tắt dùng chung cho các tab Cài đặt
│   ├── TranslationBar.tsx       # dùng chung bởi panel + SettingsDialog
│   └── WordDiff.tsx             # token-level diff dùng cho cả hai mode
├── public/theme-init.js         # áp theme + skin trước paint (CSP-safe)
├── public/live-transcribe-worklet.js # Float32 → PCM16 LE 16 kHz, chunk ~100 ms (AudioWorklet)
├── styles/page-lookup.css       # token/utility dùng chung cho card trên trang
├── styles/page-subtitle.css     # page subtitle tokens + CSS vars style (row dưới mặc định + overlay, theme YouTube)
├── docs/
└── tests/
    ├── app/popup/rules.test.ts
    ├── app/sidepanel/{apply-theme,guards,polling,store,takes,panel-surface}.test.ts
    ├── entrypoints/content/transcript.test.ts
    ├── features/ai/{ai-provider-preference,btw,copy,settings-view}.test.ts
    ├── features/drill/{drill-check,drill-playback-policy}.test.ts
    ├── features/dictation-game/{art,copy,journey,keys,library,rules,share,stage,story}.test.ts
    ├── entrypoints/background/{live-transcribe,lookup-tts}.test.ts
    ├── features/page-subtitle/settings-view.test.ts
    ├── features/settings/popup-settings-view.test.ts
    ├── features/translation/{ai-translation,ai-translation-cache,popup-translation-readiness}.test.ts
    ├── lib/ai/{client,providers,manual-endpoint,tts}.test.ts
    ├── lib/dictation-game/{content,data,engine,manifest,pace,store,unlock,volume,volume-2,volume-3}.test.ts # data/content guards theo quyển + XP/boss/journey/prestige/dedupe/replay + hidden commands
    ├── lib/{youtube,loop,drill,drill-card,device-speech,dictation,lru,lookup,lookup-settings,lookup-stack,recorder,storage,format,transcript-retry,background-transcript,background-router,translation,shared-translator,utils,page-subtitle,page-subtitle-style,in-page-panel,live-transcribe,base64,wav}.test.ts
    └── fixtures/youtube.ts
```

**Nguyên tắc:** `lib/` không được import `chrome.*` (trừ `storage.ts`). Nhờ vậy unit test chạy bằng Vitest thuần, và sau này port sang web/mobile chỉ cần thay lớp playback.

## 11. Tech stack

- **WXT 0.21** — framework extension, sinh manifest, HMR, side panel + action popup, content script `world: 'MAIN'`.
- **React 18 + TypeScript**
- **Tailwind CSS v4** — CSS-first, `@theme`, plugin `@tailwindcss/vite`.
- **shadcn/ui (Base UI, style `base-nova`)** — **mọi primitive UI copy từ shadcn**, không tự viết design system. Kiểu mặc định **Sổ tay**: giấy kem, mực xanh, dòng kẻ, heading Georgia + underline vàng, font Nunito local. Bốn kiểu còn lại (**Comic**, **Phòng thu**, **Tạp chí**, **Băng từ**) thay token màu, typography, border/shadow và radius, giữ nguyên component; **Gọn** đã bỏ từ v1.25 và profile cũ chuyển sang Phòng thu. Chế độ **Sáng / Tối / Hệ thống** ([ADR-0001](../../../adr/0001-light-dark-system-theme.md)) áp class `.dark` lên `<html>`, lưu ở `settings.theme` (mặc định `system`); kiểu lưu ở `settings.themeStyle` (mặc định `notebook`); cả hai mirror `localStorage` để không nháy khi mở panel.
- **zustand** — state UI dùng chung cho side panel: video, transcript, drill, recorder, progress. Logic thuần vẫn ở `lib/*.ts`; store chỉ là glue, không chứa business rule.
- **AI adapter tự viết** — OpenAI-compatible transport bằng `fetch` inject trong `lib/ai/`; không SDK provider, không `chrome.*`/React. Thêm provider là thêm preset dữ liệu.
- **zod** — validate storage/message/transcript ở boundary; hỗ trợ `parserVersion` + migration. Không dùng để parse srv3.
- **sonner** — toast lỗi mic/caption/ads/lưu; dùng component `sonner` của shadcn.
- **Vitest** cho unit test `lib/`.
- **pnpm**.
- Không state library nặng, không TanStack Query/Router/Table, không axios, không react-hook-form, không i18next, không date-fns, không dnd-kit, không recharts, không firebase, không react-player/hls.js, không SDK AI/provider.
- `@tanstack/react-virtual` chỉ thêm ở v1.1 nếu transcript > 200–300 dòng; chưa thêm v1.
- Không thêm dependency parser XML; parse srv3 bằng `DOMParser` ở content script/side panel hoặc parser `<p>` nhỏ trong `lib/`.

**Component shadcn dùng trong v1:** `button`, `slider` (đã có), `card`, `badge`, `separator`, `progress`, `skeleton`, `scroll-area`, `tooltip`, `toggle`, `toggle-group`, `textarea`, `select`, `alert`, `alert-dialog`, `dialog`, `sonner`. Không tự viết primitive mới nếu shadcn có.

**Pattern zustand:** VMS (`/home/vms2/Vms/vms_app_frontend`) dùng `zustand/vanilla` + provider cho từng feature. RiffEcho chỉ có một side panel, nên dùng **một store `create()` với slices**; không cần provider. Nếu cần test store, tách `createRiffStore()` và test bằng `createStore`.

**Spike đã xác nhận (2026-12-01):** `shadcn init` không nhận WXT; dùng `components.json` thủ công + `pnpm dlx shadcn@latest add`; override `baseUrl`/`paths` trong `tsconfig.json` gốc. Chi tiết: [`docs/research/spikes/2026-12-01-wxt-tailwind-shadcn.md`](../../../research/spikes/2026-12-01-wxt-tailwind-shadcn.md).

## 12. Testing

### 12.1. Unit (Vitest, không Chrome)

| File | Test |
|---|---|
| `lib/youtube.ts` | 6 dạng URL; chọn track manual→asr; parse srv3 `<p>` (bỏ `a="1"` rỗng); json3 ASR rolling dedupe; `end = next.t`; `dDurationMs` thiếu; `baseUrl` relative/escaped/đã có `fmt`; 200 body rỗng; client version cutoff; `pot` + `c=WEB`; live/age-restricted; min/max duration; pre-roll/tail; chọn chỗ cắt theo §6.4 (`tests/lib/segmentation.test.ts`); `isYouTubeWatchUrl` cho `/watch` (loại Shorts/embed/trang chủ) |
| `lib/in-page-panel.ts` | default surface `side`, width 360; clamp 320–560, NaN; zod/slice defaults cho profile cũ; mount chỉ khi explicitOpen + surface `in-page` + `/watch`; lifecycle đóng khi rời watch/surface `side`, không auto-mount khi quay lại; surface transition ghi side/in-page và close không đổi; message guard settings/width |
| `app/popup/rules.ts` | `Hiện trên trang` chỉ enabled cho tab YouTube `/watch` (kể cả URL bị ẩn), hint theo tab; plan mở ghi `panelSurface` trước message, plan side gửi close đúng tab; reply malformed/không reply không phải thành công; copy lỗi `not-watch-page`/`no-youtube-tab`/`settings-unavailable` |
| `app/sidepanel/rules/panel-surface.ts` | nhận `?surface=in-page`; side panel dormant khi index `in-page`, active khi `side`, loading khi chưa đọc; handoff mic chỉ trong iframe, Chrome <116 unsupported, thứ tự open → write → close |
| `lib/background-router.ts` | route mọi command tới đúng tab; `OPEN/CLOSE_IN_PAGE_PANEL` strict `/watch` (`no-youtube-tab`, `not-watch-page`), ack/route lỗi; không đổi route player/transcript |
| `lib/recorder.ts` | `classifyMicFailure` tách policy-blocked khỏi denied: policy API false thắng, fallback rejection tức thời khi prompt/granted và thiếu policy API, denial chậm giữ `denied`; hardware/unknown giữ nguyên |
| `lib/loop.ts` | một lượt `gapMs: 0` đi `playing → gap → done`, không chạy lượt hai; engine vẫn đúng với 3 lượt/gap; stop giữa chừng; đổi rate giữa chừng; dynamic safety/`stopAtMs`; end clamp; stop reason; repeat 1 và 9; invalid config |
| `lib/translation.ts` | resolve Auto/On-device/YouTube/AI theo availability; `sentenceCell` + `translationForRange` theo điểm giữa, mỗi cue đúng một câu; copy lỗi; cache key + retry predicate |
| `lib/ai/client.ts` | parse catalog `type: chat` + output text; effort/base URL/giá; thêm `none` cho model tắt được thinking; build chat request + `reasoning_effort` (kể cả `none`, bỏ khi model không khai báo); extract text/usage; map 401/402/403/404/429/5xx/network/abort |
| `lib/ai/tts.ts` + `lib/ai/voices.ts` | hai model TTS + resolver unknown→Flash-Lite; 30 giọng + resolver unknown→Kore; URL/body model+voice; WAV/L16 parse; lỗi thiếu audio/format |
| `lib/ai/manual-endpoint.ts` | normalize Base URL HTTPS/localhost, bỏ `/chat/completions`, từ chối credential/query, sinh origin + Chrome permission pattern không port |
| `features/ai/hooks/useAiProviderPreference.ts` | `prefersAi`/engine từ Settings, default/migration `aiLiveProvider` → `aiLivePreferAi`, không so provider id |
| `features/translation/ai-translation.ts` | prompt EN→VI + context câu trước/câu sau; chuẩn hoá output; cache key `provider\|model\|effort\|baseUrl\|fnv1a(context + separator + text [+ separator + contextAfter])`; empty result → `null`; session cache |
| `features/translation/ai-translation-cache.ts` | seed mỗi context + refresh khi session miss; load cũ bị sequence/generation loại; debounce rows + flush active ngay; clear/delete tăng generation và chặn write cũ; session cache không bị stale; helper request→cache dùng chung cho active + rows |
| `lib/live-transcribe.ts` | provider/model catalog + resolver (`selected`/`gemini`, unknown→default); token request body/TTL/model lock; constrained WSS URL/access_token; setup/audio/stream-end builders; parser `setupComplete`/interim/final/error/goAway; PCM base64 + `audio/pcm;rate=16000` |
| `entrypoints/background/live-transcribe.ts` | storage/fetch inject: selected vs pinned Gemini, unsupported, `key-missing`, missing token, HTTP/timeout → `failed`; key chỉ trong header |
| `entrypoints/background/lookup-tts.ts` | TTS off/không key → fallback signal; model/voice đọc từ settings; request đi Gemini native; lỗi map an toàn |
| `lib/drill.ts` | select→listen→record→review→next; `TAKE_READY`→reviewing; `NEXT` từ reviewing; `RECORD_START` từ listening/reviewing; cancel/video change reset; mic denied/granted |
| `lib/drill-card.ts` | context `Câu N/M`/A/B + range summary; recorder/playback/range → status ưu tiên thu → phát → blocked → guidance; checked/canCheck; không còn step/rating |
| `lib/device-speech.ts` | normalize availability; support detection (constructor/`processLocally`/`available`/`install`); final/interim reducer; error copy; không chrome/fetch/WebSocket |
| `features/drill/drill-check.ts` | gate no-take/no-target/pending/empty/error/unavailable + hint; `buildDrillCheckResult` dùng đúng `checkDictation`/`ignoreEdgeExtras` và trả null cho text rỗng |
| `features/drill/drill-playback-policy.ts` | hide→stop sample/take; take là playback duy nhất ngoài sample, nhấn lại ignore; `Nghe mẫu` select riff ở idle/next rồi play; chọn câu = play, Câu trước/Câu sau/Bỏ qua = focus |
| `lib/dictation.ts`, `lib/dictation-words.ts`, `lib/dictation-align.ts` | chuẩn hoá/tokenize (NFKC, hoa thường, dấu câu, apostrophe, hyphen, số/`&`/`[ __ ]`); bỏ `[music]` và `♪…♪` đã đóng ở cả hai phía; bảng cặp tương đương cho từng gạch đầu dòng của “Chấm và diff” kèm ca ngược (`dictation-fairness.test.ts`): viết tắt, liền/rời, số, ký hiệu, Anh/Mỹ, filler, lặp, từ che, tha đầu/cuối, near; correct/missing/wrong/near/ignored/extra; check rỗng no-op; entry checked/revealed/skipped; reveal/retry/select/move/skip; summary (attempted = checked + revealed, đúng gồm near, chỉ từ checked) + complete; session mặc định rate 1 + edge on; LRU 10 qua `lruSet`; row label ẩn chữ; `RIFFECHO` / `RIFFECHO_PERFECT` / `RIFFECHO_BOSS` / `RIFFECHO_QUYEN` trim/case-insensitive/space-hyphen, perfect, không override revealed; action map sentence/unlock/boss/volume; không nhận `!` |
| `lib/dictation-game/{profile,battle,play}.ts` (test `engine`, `pace`) | default profile không orb; curve `100 + (N-1)*50`, cap 99, XP không bao giờ giảm; sentence XP `10*(correct+near)`, perfect +50, boss +100, không còn XP theo ngày; combo tăng từ 0.8, giữ từ 0.5; tiểu yêu luôn qua; boss 400 HP, đòn theo accuracy × combo (tối thiểu 20), HP dồn qua câu; boss mỗi 9 (9,18,…,81); journey 0→81 dừng ở 81; ngộ/trang chỉ khi qua kiếp, final khi boss 81 gục; nộ, ba chiêu (kể cả hoàn nộ), bậc thẻ và thứ tự nâng thẻ; prestige giữ level/XP/streak/collections + `runs++` và xoá `bossDamage`; quyển theo `runs` (0→Quyển 1, 1→Quyển 2, ≥2→Quyển 3), ván chơi lại mở id quyển cuối **chưa lưu**; một ván 81 kiếp tốn 108 câu (học viên 80%) / 144 câu (50%) |
| `lib/dictation-game/{data,journey}.ts` | 9 chặng/boss/4 companion/2–3 minion + player Tôn Ngộ Không; id unique; chapter number/boss mapping; boss cadence 9; minion rotation; companion unlock đúng mốc; player form Thạch Hầu/Mỹ Hầu Vương/Tề Thiên Đại Thánh/Hành giả/Đấu Chiến Thắng Phật tại 0/9/27/54/81; validation bắt lỗi wiring |
| `lib/dictation-game/content.ts` | Quyển 1: 81 ngộ + 9 trang chặng + final; id/tribulation/chapter tuần tự; title `Kinh `; max length; không trùng; banned IP terms; final status full/partial và missing ids; tiền tố id theo quyển |
| `lib/dictation-game/{volume,volume-2,volume-3}.ts` | `DICTATION_GAME_VOLUMES` = [Quyển 1, Quyển 2, Quyển 3]; `min(runs+1, số quyển)` (runs hỏng = 0); id canonical (`dictationGameScriptureIds`/`dictationGameNgoIds`); `validateDictationGameVolumes` chạy từng quyển (đủ 81 ngộ/9 trang/1 final, id đúng tiền tố và unique toàn cục, ngộ ≤110, khuôn truyện + Tâm pháp, tiêu đề `Kinh `, banned IP terms trên mọi chuỗi); bản hỏng báo lỗi đúng; Quyển 2 / Quyển 3 data (9 chặng/boss, 4 companion có mặt từ 0, 81 ngộ, 9 trang + `q2-final` / `q3-final`); `volume-3.test.ts` thêm: bảng chặng/boss khớp spec, người kể không xưng “tôi” ngoài ngoặc kép, không từ qua đời/y tế/thương hiệu, bản hỏng bị chặn |
| `lib/dictation-game/store.ts` | key `videoId\|segmentId` (null → no-video); dedupe theo phiên; hai store trên cùng storage không mất tiến độ của nhau; một lần ghi cho cả hai key; đọc lỗi không ghi, ghi lỗi chạy lại; prestige giữ counted set, reset xoá set + thao tác chờ; chọn/bỏ chiêu |
| `lib/dictation-game/unlock.ts` | lệnh ẩn: `RIFFECHO_PERFECT` đặt `tribulation = 81`, đủ 30 scriptures + 243 ngộ của **mọi quyển** theo thứ tự canonical; `RIFFECHO_BOSS` đặt ngay trước boss kế tiếp của quyển đang chơi (8, 17 … 80), không mở trang/ngộ bỏ qua, 81 giữ nguyên; `RIFFECHO_QUYEN` = `runs + 1`, `tribulation 0`, giữ level/XP/streak/totals/id đã mở, ở quyển cuối vẫn cộng một run, idempotent qua target run được ghim (`applyDictationGameCommand`); giữ runs ở hai lệnh đầu, không mutate input; `_BOSS`/`_QUYEN` chỉ xoá `bossDamage` |
| `features/dictation-game/{rules,story}.ts` | hàng chặng và địch theo kiếp nạn kế; banner chặng 1.5s/boss 1.2s và transition rules |
| `components/game/{battle-view,use-beat}.ts`, `BattlePanel` | model bảng trận đấu (máu/nộ/chip/thẻ/câu đọc), nhịp 900ms và phần thưởng theo câu; bật/tắt chiêu, chạm mở thẻ |
| `features/dictation-game/{library,journey}.ts` | nhóm theo quyển (`dictationGameLibraryVolumes`): mỗi quyển 10 card shelf + counter `x/9 trang`/`y/81 ngộ`, quyển chưa mở không card/dòng/counter (không lộ chữ), mặc định mở quyển đang chơi, empty-shelf chỉ có CTA ở quyển đang chơi; reader chỉ trang đã mở, thứ tự quyển → chặng → tổng kết; journey cleared/survived/current/upcoming của quyển đang chơi, `Ván N · Quyển M`; player form/state + companion/Thỉnh Kinh view (`completedRun = runs+1`, `nextRun = runs+2`, quyển kế) |
| `features/dictation-game/share.ts`, `components/game/share-canvas.ts`, `lib/share-text.ts` (cỡ ảnh, brand, wrap) | khung/màu/huy chương theo bậc trên ảnh ngộ (Tạp chí: huy chương mực); card model chapter/final/ngộ + filename (Quyển 1 không đổi, Quyển 2 `riffecho-q2-chang-N.png`/`riffecho-q2-ngo-N.png`/`riffecho-q2-tong-ket.png`, Quyển 3 tiền tố `q3`, stamp có tên quyển); wrap/ellipsis/hard-break; 1080×1350; no locked text |
| `features/dictation-game/keys.ts` | reader nhường phím trái/phải cho input/textarea/select/contenteditable và role tab/slider/spinbutton (chỉ các control với tới được khi reader modal đang mở) |
| `features/dictation-game/{art,copy}.ts` | portrait registry đủ entity của **mọi quyển** (34 khoá, boss Quyển 2 và Quyển 3 không rơi fallback, mỗi boss một chữ ký family/accent/detail riêng, mọi màu là `var(--…)`, SVG `aria-hidden`); original art metadata; copy reward/settings/library/stamps có quyển; save-note |
| `lib/lookup.ts` | chuẩn hoá text; cap 500 ký tự; word vs phrase (phrase bỏ dictionary); gọi dictionary + translation; dictionary 404 vẫn giữ VI; translation lỗi vẫn giữ definition; rate-limit; cache session |
| `lib/page-subtitle.ts` | settings slice (pageSubtitle/pageSubtitleInVideo/mode/theme/translation/lookup + v1.17 style); validate settings broadcast/response; equality thấy mọi thay đổi nested style; validate transcript + AI request/response; default settings vẫn bật thanh |
| `lib/page-subtitle-style.ts` | defaults v1.16 (EN 500 / VI 400, EN normal / VI italic từ 2026-12-15, auto); auto/custom colour, edge, intensity, background trên cả hai surface; custom background ép auto text trắng; row light/dark; size scale; weight/italic; hex→rgba; edge auto (overlay Drop Shadow / row None); intensity 0/60/100; font stack; guard/equality |
| `lib/page-subtitle-settings.ts` (chuyển từ `features/page-subtitle/page-subtitle-settings-view.ts` để mobile dùng chung) | label/bounds/preset; patch giữ sibling + background; auto↔custom seed màu/intensity; edge select + seed 60; reset từng dòng/tất cả; hint Bangers; hex draft; preview size/border |
| `lib/lookup-stack.ts` | root/push/replace/back/close/closeAll; max 3; push cắt nhánh con; settle đúng generation; id cũ không mở lại card |
| `lib/storage.ts` | id ổn định khi re-parse; `aiTtsEnabled/Voice/Model` + `aiLivePreferAi`/`aiLiveProvider`/`aiLiveModel` default/migration/unknown; `dictationGame` default true + false tường minh giữ; `dictationIgnoreEdgeExtras` default true + false tường minh giữ; `game:dictation` round-trip (cả id Quyển 2 và `q3-`), profile cũ chỉ có id Quyển 1 hoặc 1–2 vẫn hợp lệ, id quyển chưa ship (`q4-…`)/sai dạng/trùng/vượt cap (30/243) bị drop và trả null, không đụng key cũ; key tách; migration (kể cả `translationEnabled`/`translationSource`/`ai*`/`lookup*`/`themeStyle`/`pageSubtitleStyle`, placement mới mặc định dưới, `panelSurface`/`inPagePanelWidth` mặc định `side`/360); partial nested style nhận default; quota eviction; cache transcript TTL; key AI theo provider; cache AI round-trip/TTL/caps/hỏng; serialize/flush |
| `features/settings/hooks/useDeviceSpeech.ts` | probe `available()` và install từ click; status/installing/installFailed; vẫn chạy khi Gemini đang được chọn |

### 12.2. Manual checklist

1. Video manual caption → danh sách câu có dấu câu.
2. Video chỉ ASR → câu hợp lý, không lặp text.
3. Video không caption → manual A/B vẫn drill được.
4. Click riff → phát đúng một lượt, dừng đúng; Phát lại chạy thêm một lượt; Ghi âm arm nhưng không tự thu.
5. Đổi video (SPA) → panel reset, load transcript mới.
6. Ghi âm khi video pause → bản ghi sạch, không bleed.
7. Đóng/mở panel → vẫn nhớ riff/tiến độ.
8. Ads giữa riff → loop dừng, resume đúng sau ad.
9. Chuyển tab khi loop → loop dừng, không overshoot.
10. Mic denied/lần đầu → onboarding page, thông báo đúng.
11. Live/Shorts/age-restricted → thông báo đúng, không crash.
12. Storage đầy → thông báo + xoá bớt.
13. Content script: seek tay khi loop → không double-advance; `play()` bị reject (autoplay) → hướng dẫn; visibility → loop dừng. (Thuộc #5, không phải unit `lib/loop`.)
14. Bật/tắt Bản dịch trong Cài đặt, nhớ giữa video và lần mở panel; VI trong danh sách đổi đúng khi đổi riff, reset khi đổi video; thanh trạng thái chỉ hiện khi cần.
15. Nguồn Tự động/On-device/YouTube: Tự động mặc định track VI có sẵn → `tlang=vi` → on-device (khi available) cho cả panel và thanh phụ đề; bật **Ưu tiên AI trong Tự động** thì chèn AI sau track VI có sẵn và trước `tlang`, AI lỗi/không key fallback có hint; Chrome có/không có Translator, video có/không có track VI và `tlang`, tải gói ngôn ngữ, lỗi `not-translatable`; nguồn tường minh không đổi.
16. Manual A/B không hiện thanh dịch; mic flow và take playback không đổi.
17. Mở Cài đặt bằng bánh răng; đổi theme/kiểu/tự cuộn/nguồn dịch/lookup trigger, đóng mở lại panel vẫn giữ; dialog cao cố định khi đổi tab. Click icon extension mở popup Cài đặt cùng năm tab; sửa toggle trong popup rồi mở side panel thấy giá trị mới; tab Dịch hiện badge nguồn thật (**YouTube** kèm provenance native/`tlang=vi`, **AI**, **On-device**) + hint, không có trạng thái tải/Thử lại giả; nút **Mở side panel** mở panel và đóng popup; xoá cache AI trong popup có toast xác nhận/lỗi.
18. Bôi đen một từ và một cụm trong transcript → card đúng vị trí, nghĩa VI; từ đơn có definition/phát âm; click thường hoặc nút Phát vẫn phát câu; click đúp chỉ mở card khi bật trigger; API lỗi có Thử lại.
19. Bôi đen trên một trang không phải YouTube → card hiện trong Shadow DOM đúng vị trí, không vỡ CSS trang; chọn trong input/contenteditable không kích hoạt; tắt “Tra từ trên mọi trang” thì không còn card.
20. Đổi giữa năm skin ở cả sáng/tối → token, typography, border, shadow và radius đổi đúng; **Sổ tay** đứng đầu và là mặc định cho profile mới/thiếu field; profile cũ lưu `minimal` tự chuyển Phòng thu; reload panel không nháy skin.
21. Profile mới mặc định **Google Gemini** + `gemini-3.5-flash-lite`; nhập key OpenCode Go trong **Cài đặt → AI** → catalog model tải được, chọn model/mức suy luận, usage hiện; DeepSeek có mức **Tắt** kèm hint tốc độ; key sai → copy `unauthorized` + **Thử lại**, không fallback. Chọn **Google Gemini**, lưu key AI Studio → catalog tĩnh gồm `gemini-3.5-flash-lite` / `gemini-3.8-flash` / `gemini-4-hydrogen`, không có card usage, effort `Thấp/Vừa/Cao`, không có **Tắt**; request đi `generativelanguage.googleapis.com/v1beta/openai/chat/completions` với Bearer key.
22. Chọn nguồn **AI**, dịch active riff rồi **prefetch một batch 3 câu kế tiếp** (kể cả ngoài viewport) và các hàng đang thấy không trùng id; batch lỗi fallback từng câu; đổi model/mức suy luận (kể cả `Tắt`/`low`) → cache không trộn; đóng/mở panel → bản dịch AI tải từ cache, không gọi API.
23. Xoá cache AI trong Cài đặt → cache biến mất, session cache reset; xoá video → cache của video đó cũng bị xoá.
24. Tắt mạng hoặc để key trống → lỗi rõ, không gọi API khi chưa có key; chuyển lại YouTube/on-device không dính trạng thái AI.
25. Panel: ô nhập tay tra ngay không cần selection; sửa query trong card giữ card cha và đóng card con; bôi đen/click đúp trong card mở card con đè lên, card cha vẫn thấy và X đóng đúng nhánh; tắt lookup thì ô nhập biến mất.
26. Page: card con lệch 12px/lớp, tối đa 3 card, không tràn viewport; quá 3 thì thay card trên cùng; click/selection trong card không đóng; ngoài/scroll/Escape/navigation đóng đúng luật.
27. `/btw`: panel hẹp mở bottom drawer, panel rộng mở dialog; chat theo video còn khi đóng/mở chat hoặc đổi video; ngữ cảnh khoá sau câu trả lời đầu, New chat reset; đóng chat không huỷ request, Stop/New chat/đổi video huỷ; lỗi có Thử lại; không lưu storage.
28. `/btw` system prompt: sửa + Lưu → chat mới dùng prompt mới; Khôi phục mặc định → dùng lại prompt gốc; chat đang có câu trả lời không đổi; prompt trống = mặc định; prompt lưu local, không ảnh hưởng bản dịch.
29. Nghe chép — hàng đợi ẩn chữ: trước khi kiểm tra/xem, row chỉ có số câu, timestamp và trạng thái; không thấy English, bản dịch, nút Phát hay lookup hook; screen reader không đọc được chữ; bấm row vẫn chọn + phát đúng câu; card chỉ hiện đáp án/diff sau khi kiểm tra hoặc xem; card nhập cố định ở đáy panel, hàng đợi cuộn phía trên không kéo card đi.
30. Nghe chép — playback + rate: vào câu/mode tự phát đúng một lượt, dừng cuối câu; **Phát lại** và Ctrl/Cmd+Enter phát lại; 0.75x/1x chỉ đổi audio Nghe chép, rate Luyện đã lưu không đổi; câu đã kiểm tra/xem không tự phát khi resume/ad/visibility, recap cuối queue không tự phát (điều hướng chủ động vẫn phát); ad dừng và retry khi hết; tab/panel ẩn dừng lượt đang chạy, chỉ lần phát chưa start được mới retry khi hiện lại.
31. Nghe chép — kiểm tra/diff: gõ cả câu, Enter kiểm tra, input rỗng không đánh dấu; Enter lúc IME đang ghép không kiểm tra; sau kiểm tra textarea khoá; diff từ đúng/thiếu/sai/gần đúng, `Đúng X/Y từ`, từ thừa; gần đúng chỉ tính là đúng khi ít nhất nửa câu đúng hẳn; không có gate 100%, không auto-advance.
32. Nghe chép — xem đáp án/Thử lại/Bỏ qua: xem với draft rỗng (đáp án trơn) và có draft (diff, không accuracy); đã xem khoá kiểm tra; Thử lại xoá draft/entry và phát lại một lượt; Bỏ qua đánh dấu skipped, không tính done, không đè câu đã kiểm tra/xem.
33. Nghe chép — toggle **Bỏ qua từ lệch đầu/cuối** trong **Cài đặt → Thiết lập chung** (`Settings.dictationIgnoreEdgeExtras`, toàn cục): bật mặc định; audio lọt sang câu bên cạnh tạo từ thừa đầu/cuối → dòng muted “Ngoài câu (bỏ qua)”, không vào `Đúng`, near/missing/wrong hay summary; thiếu một từ đầu/cuối của câu ≥ 5 từ → từ đó mờ, không tính, câu không còn perfect; nói khác từ đầu/cuối hoặc thiếu từ phủ định vẫn đỏ; từ thừa giữa câu vẫn đỏ/gạch; tắt toggle thì strict; đổi toggle áp cho lần check kế và mọi phiên đang giữ, Thử lại/Làm lại từ đầu dùng giá trị hiện tại.
34. Nghe chép — summary/restart: summary chỉ hiện khi mọi câu có entry, nằm cuối vùng cuộn ngay trên card cố định và queue vẫn thấy; `Đã chép X/Y`, `Đúng A/B từ`, gần đúng, đã xem, bỏ qua đúng; câu đã xem/bỏ qua không vào accuracy; **Làm lại từ đầu** tạo phiên mới ở câu đầu, rate 1, toggle on.
35. Nghe chép — mode/video resume: chuyển sang Xem/Luyện rồi quay lại giữ câu, draft, kết quả; đổi video mở phiên riêng, quay lại video cũ còn phiên trong LRU 10; đóng/reload panel mất phiên nhưng mode preference vẫn `dictation`; video không caption hiện “Nghe chép cần phụ đề” + nút chuyển sang Luyện, không panel trống.
36. Thanh phụ đề trên trang: profile mới/mở video có caption (kể cả đi từ trang chủ bằng SPA) → row full-width ngay dưới player, EN màu text-primary, VI text-secondary, viền dưới 1px theo theme sáng/tối của YouTube; bật **Phụ đề trong video** → overlay trong player ở đáy như caption YouTube, chữ trắng, viền Drop Shadow kiểu YouTube, tự hiện trong fullscreen; đóng panel → bar vẫn tự cập nhật; bật Bản dịch → VI hiện dưới EN khi sẵn sàng với YouTube/on-device/AI (AI qua background, key không rời storage, dịch trước tối đa 3 câu kế tiếp trong một batch); tắt setting/Nghe chép/ads/không caption → không có chữ; đổi video SPA → không sót câu cũ; bôi đen hoặc click đúp từ trong EN → card tra từ mở trong bar (top layer), page-wide lookup không mở card trùng; vùng trống click xuyên qua play/pause. Profile cũ đã lưu `pageSubtitleInVideo: true` vẫn mở bằng overlay, không bị migration lật về row.
37. Ưu tiên phụ đề VI có sẵn: bật mặc định trong Cài đặt → Dịch; video có track VI manual/ASR dùng track đó (panel + thanh phụ đề); video không có track VI hoặc track VI tải lỗi/rỗng fallback `tlang=vi`; track VI thiếu cue cho câu nào thì câu đó “Chưa khớp”; tắt toggle thì luôn dùng `tlang=vi`; đổi toggle khi panel mở refetch đúng, không trộn cache native/auto.
38. Guided drill card — một câu (v1.33): Luyện chỉ còn **một card sticky** ở đáy; trước ghi có **Nghe mẫu** + **Ghi âm**, đang ghi có **Dừng** + progress, sau ghi có **Nghe mẫu** + **Nghe giọng mình** và **Thử lại** + **Kiểm tra**; sau Kiểm tra có **Máy nghe nghe được** + word diff + **Thử lại**; dưới action area luôn có hàng ba nút **Câu trước / Câu sau / Bỏ qua** giống Nghe chép (không auto-play, xoá take/diff và không commit game); không còn ba bước, A/B/A, take 2, Đạt/Luyện lại, gate nghe trước, duration delta hay reason toggles; thu xong **không auto-play**; **Nghe mẫu**/**Nghe giọng mình** phát riêng, chỉ một nguồn audio, có **Dừng**; **Thử lại** giữ take cũ tới khi take mới lưu xong; **Tuỳ chọn** đóng mặc định chứa tốc độ, **Chỉnh A/B**, cảnh báo audio/lỗi phát; panel ~320px không tràn ngang; copy dùng “câu”, bỏ “riff” khỏi primary UI; manual A/B vẫn dùng được khi không caption nhưng không có **Kiểm tra** (không target); mỗi take +1 `attempts`, `good`/`again` cũ vẫn đọc/hiển thị.
39. Phụ đề — style (v1.17; edge v1.23): Cài đặt có **năm tab** (Thiết lập chung, Dịch, Phụ đề, Nghe & Nói, AI); tab **Phụ đề** mở preview **Dưới video** với profile mới và giữ tab active trong tầm nhìn khi thanh tab cuộn ở panel ~280px; đổi font (YouTube/Nunito/Bangers/Serif/Mono), weight 300–900, italic, màu auto/custom (picker + hex), size 75–160%, **kiểu viền** (Tự động/Không/Đổ bóng/Nổi/Chìm/Viền) + độ đậm viền auto/custom 0–100 cho EN và VI → preview đổi ngay, page đổi sau debounce ~150ms; **Tự động** cho overlay Drop Shadow, row Không; chọn kiểu cụ thể tự seed 60 để cả hai surface thấy viền, `Không`/`Tự động` giữ intensity đã lưu; nền custom áp cả hai surface, chữ auto thành trắng, row mất viền, màu dòng đã chọn vẫn thắng; **Khôi phục mặc định** từng dòng và **Khôi phục tất cả** chỉ đổi style, không đổi master/placement; hint Bangers; profile cũ thiếu `edge` nhận `auto`; reload panel và đổi video giữ style; không thêm permission, text ra ngoài hay storage per-video.
40. Popup Cài đặt (v1.22/v1.22.1): click icon mở popup ~420×580 cùng theme/font, năm tab render đúng control; tab Dịch tự hiện status/label/hint readiness mà không cần mở side panel: video YouTube đang mở (hoặc **Chưa có video**), **Tự động** resolve đúng nguồn như panel (badge **YouTube** + hint native VI/`tlang=vi`, **AI** khi ưu tiên AI có key, **On-device** khi fallback; chỉ fallback với lỗi không loại trừ track EN (`not-translatable`, `empty-track`, `parse-failed`, `fetch-failed`), video không có phụ đề hiện **Không có nguồn dịch**), nguồn YouTube tường minh hiện provenance, AI key (hoặc **Thiếu API key**), gói on-device (sẵn sàng/cần tải/đang tải/không hỗ trợ), probe lỗi tạm thời hiện **Chưa rõ nguồn**; không có nút tải gói/Thử lại giả, không gửi text; sửa setting trong popup rồi mở side panel đọc đúng giá trị; nút **Mở side panel** mở đúng cửa sổ hiện tại và đóng popup; Chrome < 116 hiện thông báo thay vì fail im lặng; popup đóng không mất style đang debounce; không thêm permission, outbound path hay storage.
41. Panel in-page (v1.24) — mount/close/resize/SPA: từ tab watch, popup **Hiện trên trang** mount panel dock phải full chiều cao, không auto-open khi chỉ tải/điều hướng watch; nút **×** chỉ đóng panel, giữ surface/width, mở lại từ popup dùng đúng width đã kéo; kéo cạnh trái và phím Arrow/Home/End clamp 320–560 và ghi nhớ qua lần mở sau; SPA watch → home unmount, home → watch không tự mount; ads không unmount; hai surface không cùng poll/loop/ghi âm (side panel Chrome hiện **Đang mở trên trang** + **Chuyển về side panel**, Chrome 141+ đóng side panel best-effort); tab không phải watch có hint thay vì fail im lặng; panel và thanh phụ đề/lookup cùng tồn tại, không đè card; theme sáng/tối và năm skin khớp side panel.
42. Panel in-page — mic và on-device (v1.24; v1.33): iframe có `allow="microphone; translator; on-device-speech-recognition"`; lần đầu **Ghi âm** trong panel xin quyền từ `mic-permission.html` rồi thu được; nếu YouTube Permissions-Policy chặn micro, card hiện **Trang YouTube chặn micro trong panel nhúng** + **Ghi trong side panel Chrome**, bấm chuyển surface và mở side panel trong gesture (Chrome <116 báo cần 116+), không mở hai controller; người học từ chối quyền vẫn đi đường mic-settings cũ; nguồn **On-device** trong panel dịch được như side panel (không kẹt `unavailable` do thiếu `translator`); không gửi text ra ngoài ở on-device.
43. Popup tra từ + `/btw` (v1.28): khi lookup bật hoặc `/btw` bật, popup có ô tra từ; submit mở `LookupStack` trong popup; `/btw` mở `BtwDialog` `showContext=false`, chỉ gửi câu hỏi + lịch sử chat, dùng prompt nhanh cố định, không đọc player/caption, chat mất khi đóng popup; mở popup/lookup/chat không phát sinh `GET_VIDEO_STATE`/`FETCH_TRANSCRIPT` trước khi mở tab Dịch; tắt cả hai toggle thì ô nhập biến mất; popup vẫn dùng chung năm tab và không có drill/loop/ghi âm.
44. Google Gemini (v1.29): profile mới mặc định provider **Google Gemini**, model `gemini-3.5-flash-lite`, effort `Thấp`; lưu key AI Studio → catalog tĩnh không cần gọi `/models`; chuyển giữa OpenCode/Gemini giữ key riêng từng provider; Gemini không hiện card usage, không gửi `x-opencode-session`, có effort `Thấp/Vừa/Cao` và không có **Tắt**; key sai/hết quota → copy lỗi + **Thử lại**, không tự fallback; host permission chỉ thêm `generativelanguage.googleapis.com`.
45. Máy nghe — live transcript (v1.30; engine v1.33): mặc định Chrome on-device, vào Luyện bấm ghi → khối **Máy nghe** hiện interim/final, audio không rời máy; bật **Ưu tiên AI** + có key Gemini → connecting → listening qua Gemini; transcript tự nó không có score/percentage; **Kiểm tra** sau đó mới chạy word-level diff dùng chung với câu đích (text-match, không phải điểm phát âm); đổi riff/ghi lại/đóng panel xoá transcript; disclosure đổi theo engine và nói rõ audio gửi Gemini (khi bật) hoặc ở lại máy; chạy được ở cả side panel và panel in-page.
46. Máy nghe — lifecycle/lỗi: dừng ngay sau khi bắt đầu vẫn flush chữ đã buffer; huỷ, đổi riff/video, đóng panel đóng socket/worklet/recognition; token/socket/setup lỗi hiện hint ngắn và bản ghi local vẫn nghe được; on-device thiếu gói/không hỗ trợ hiện hint trước khi ghi; Gemini thiếu key hiện hint; iframe in-page bị Permissions-Policy chặn on-device hiện **Ghi trong side panel Chrome**, không fallback ngầm giữa hai engine.
47. Máy nghe — engine/gói/model (v1.33): Cài đặt → Nghe & Nói có **Ưu tiên AI** mặc định tắt; tắt → trạng thái gói tiếng Anh on-device + **Tải gói tiếng Anh** chỉ tải khi bấm (`SpeechRecognition.install()`), không tải ngầm; trong iframe in-page Chrome không tải/không thấy gói nên hiện **Mở side panel Chrome** thay vì nút tải; top-level poll `available()` khi install pending để thấy `downloading`; bật → trạng thái key Gemini + **Model nghe trực tiếp**; model cũ/không tên fallback `gemini-3.5-transcribe-live`; đổi toggle/model lưu ngay, áp lần ghi kế; tab AI không còn khối live.
48. Google TTS cho lookup (v1.30): bật toggle trong Cài đặt → AI, chọn giọng + model (Flash-Lite/Flash) → bấm loa trong lookup card thấy loading rồi nghe giọng Google; tắt toggle, xoá key hoặc request lỗi → fallback TTS on-device và lookup không block; chữ chỉ đi khi bật + bấm loa; đổi voice/model áp ngay lần sau.
49. Lookup dài (v1.30): bôi đen cụm/câu tới 500 ký tự → card mở, không gọi `dictionaryapi.dev`, chỉ gloss; quá 500 ký tự → copy giới hạn rõ; từ đơn vẫn có definition/phonetic.
50. Nghe chép — chú thích (v1.30): câu có `[music]`/`[Applause]`/`♪…♪`, gõ đúng phần lời → không bị tính thiếu/sai/thừa; đáp án vẫn hiện nguyên chú thích; bracket/note chưa đóng không bị cắt; câu chỉ có chú thích → 0 từ theo empty path hiện có.
51. Game Nghe chép + Luyện — HUD/setting (v1.32/v1.33): game bật mặc định cho profile mới/thiếu field; bảng trận đấu ngay trên card Nghe chép pinned **và card Luyện** khi có profile, hiện chặng/kiếp nạn, Cấp, địch kế (boss kèm máu), Combo, Nộ và ba chip chiêu; bật một chiêu rồi kiểm tra thì nộ trừ đúng giá; sau check hoặc **Kiểm tra** có đòn đánh và thẻ; toggle **Game Nghe chép** trong Cài đặt → Thiết lập chung (panel + popup) tắt thì ẩn HUD và dừng tính nhưng `game:dictation` vẫn còn và Luyện vẫn hiện diff; đóng/mở panel hoặc đổi video giữ profile; panel không đổi chiều cao và không tràn ở 320px.
52. Game Tây Du Ký — battle/animation (bảng trận đấu 2026-12-24): tiểu yêu bị hạ từ accuracy 0.5, thấp hơn thì **Chạy!**; boss chỉ mất máu, không bao giờ đánh lại, XP không bao giờ giảm; con dấu `−N` / **Hạ!** / **Chạy!**; boss intro 1.2s (chỉ lúc vừa gặp boss), banner chặng 1.5s; đòn đánh ≤900ms rồi thẻ lật; panel cao cố định, không nhấp nháy nhanh hơn 3 lần/giây; `prefers-reduced-motion: reduce` hiện thẳng trạng thái cuối; chỉ một vùng `role="status"`.
53. Game Tây Du Ký — trang chân kinh (v1.32): hạ boss chặng mở đúng trang `chapter-N` một lần, boss còn đứng thì chưa mở; boss 81 gục mở `final`, ghi rõ **đầy đủ** hoặc **còn thiếu N trang** + chặng thiếu; trang hiện toàn màn hình, đóng bằng chạm/nút/Escape không mất trang (đã persist trước khi mở); check sau/prestige không mở lại trang đã có (id đã lưu không mở lại); ở ván chơi lại quyển cuối (`runs ≥ 3`, Quyển 3) trang/ngộ còn thiếu của quyển đó vẫn mở, id đã có thì không; Quyển 2 (`runs = 1`) mở `q2-chapter-N`/`q2-final` và Quyển 3 (`runs = 2`) mở `q3-chapter-N`/`q3-final`, trang tổng kết đếm theo trang của chính quyển đó; nút **Chia sẻ** có trong reader.
54. Tàng Kinh Các (v1.32; theo quyển v1.34): mở từ icon sách trên HUD, nút trong Hành trình và dòng trong Cài đặt → Thiết lập chung; hai tab **Trang kinh** (`x/9 trang` theo quyển, card chưa mở là silhouette + “Hạ boss chặng X để nhận”) và **Ngộ** (`y/81 ngộ` theo quyển, lưới thẻ 9 chặng × 9, thẻ chưa mở úp mặt chỉ còn số, chặng hiện tại highlight ở quyển đang chơi; chạm thẻ đã mở để xem lớn và chia sẻ), cả hai có **bộ chọn quyển** mặc định quyển đang chơi, quyển chưa mở chỉ hiện “Thỉnh Kinh để mở Quyển N” không lộ chữ; reader chỉ các trang đã mở theo thứ tự quyển → chặng → tổng kết, Trang trước/Trang sau + phím trái/phải (capture-phase, nhường input/tab/slider/spinbutton), focus trap/Escape/trả focus; empty state “Chưa có trang kinh nào…” + **Quay lại luyện** chỉ ở quyển đang chơi, quyển mở khác hiện dòng trung tính; read-only, không cộng XP/không đụng phiên Nghe chép/Luyện; mở được khi game tắt; sheet full-height ở panel hẹp, dialog ở panel rộng.
55. Hành trình (v1.32/v1.32.1): drawer có thẻ nhân vật chính **Tôn Ngộ Không** với portrait gốc và năm mốc danh hiệu đổi ở ranh giới chặng — Thạch Hầu (0–8) → Mỹ Hầu Vương (9–26) → Tề Thiên Đại Thánh (27–53) → Hành giả (54–80) → Đấu Chiến Thắng Phật (81); khung/ánh sáng của thẻ đổi theo mốc, dòng trạng thái hiện chặng/y kiếp nạn (81 hiện “Đã tới Linh Sơn”), rồi bản đồ 9 chặng theo thứ tự, trạng thái **đã qua/đã qua chưa mở trang/đang ở/sắp tới**, boss kèm danh hiệu; 4 companion (Quyển 1: Đường Tăng từ đầu, Bạch Long Mã sau chặng 2, Trư Bát Giới sau chặng 3, Sa Tăng sau chặng 4; Quyển 2 và 3: cả bốn từ kiếp nạn 0, hiện “đã đồng hành”) và beat gia nhập; nhãn “Ván N · Quyển M”, thẻ nhân vật chính ghi **Đại đồ đệ**; hand-off Tàng Kinh Các đóng drawer trước (một modal); stats cấp/XP/chuỗi + số thẻ theo bậc của quyển đang chơi + nhật ký **Ngộ gần đây** (mới nhất trước).
56. Thỉnh Kinh / Xoá hành trình (v1.32; quyển v1.34): ở 81 card **Thỉnh Kinh** hiện trong drawer + dialog trang cuối, ghi “Ván `runs+1` xong” và nói ván `runs+2` mở quyển nào (Quyển 1 → mở Quyển 2; Quyển 2 → mở Quyển 3; quyển cuối (Quyển 3) → chơi lại, quyển sau đang được chép; thẻ đếm trang/ngộ trên mọi quyển); **Bắt đầu hành trình mới** đưa `tribulation` về 0, `runs + 1`, giữ level/XP/streak/scriptures/ngos của mọi quyển, counted set của game hook trong phiên panel vẫn giữ (câu đã tính không trả thưởng lại); **Xoá hành trình** xác nhận rồi xoá cả hai key game, phiên Nghe chép/Luyện/draft/kết quả/video progress không đổi và store xoá counted set + thao tác chờ ghi.
57. Share PNG (v1.32; quyển v1.34): chia sẻ từ trang chặng, trang tổng kết và thẻ lớn của một ngộ đã mở (ảnh ngộ mang khung, màu và huy chương của bậc) → tải PNG 1080×1350 local, đúng stamp/title/body/note (Quyển 2 và 3: stamp có tên quyển, file `riffecho-q2-…`/`riffecho-q3-…` `chang-N.png`/`ngo-N.png`/`tong-ket.png`; Quyển 1 giữ tên cũ) và brand **RiffEcho · Nghe chép**; không URL, không dữ liệu video/kênh/câu hỏi; dòng ngộ chưa mở không share được; lỗi xuất ảnh có toast; không network/server.
58. Game — chống cộng trùng/lệnh ẩn (v1.32/v1.32.1/v1.33): Thử lại cùng segment hiện diff nhưng không cộng XP/kiếp nạn lần hai; **Kiểm tra** ở Luyện là commit duy nhất của Luyện, còn Thử lại trước/sau Kiểm tra, Câu trước/Câu sau/Bỏ qua và STT trống/lỗi/unavailable không cộng; cùng câu đã tính ở Nghe chép không tính lại ở Luyện và ngược lại trong cùng phiên panel; Xem đáp án/Bỏ qua/check rỗng không tính; bốn phrase ẩn trim/case-insensitive, nhận space/hyphen thay `_`, không nhận `!`: `RIFFECHO` tính perfect một lần cho câu, `RIFFECHO_PERFECT` mở toàn bộ mọi quyển (30 trang, 243 ngộ), `RIFFECHO_BOSS` đặt hành trình ngay trước boss kế tiếp của quyển đang chơi (8, 17 … 80), `RIFFECHO_QUYEN` nhảy tới đầu quyển kế (`runs + 1`, `tribulation 0`, giữ cấp/XP/chuỗi/id; ở quyển cuối vẫn cộng một run); ba lệnh chỉ chạy lệnh, không cộng XP/ngộ cho câu kích hoạt, giữ cấp/XP/chuỗi/runs/totals + counted set, ghi qua cùng read-modify-write; không có ô mã trong Cài đặt; cùng segment ở video khác có key khác; đóng panel rồi mở lại bắt đầu counted set mới (chống farm chỉ trong phiên).
59. Release QA v1.32 (bắt buộc trước push/PR): profile mới bật game, không còn chuỗi/asset 7 ngọc hay Dragon Ball; `manifest.json` không thêm permission/host ngoài bốn host + `storage`/`sidePanel`/`<all_urls>` content script hiện có; DevTools network không có request nào từ game/share; `pnpm run compile` + `pnpm test` + `pnpm run build` xanh, build ở `.output/chrome-mv3`; không commit harness demo game; chạy tay trên Chrome thật ở 320px và cả hai surface, không cần key AI cho game.
60. Luyện — Kiểm tra/diff/game (v1.33): ghi một take rồi **Kiểm tra** với device (không key) → diff **Máy nghe nghe được** dùng đúng word-level diff/`Bỏ qua từ lệch đầu/cuối` của Nghe chép, không có score/percentage; game bật → XP/ngộ/scripture HUD/dialog đúng một lần; game tắt → diff vẫn hiện, HUD/reward ẩn, Tàng Kinh Các vẫn đọc; STT trống/lỗi/unavailable → **Kiểm tra** disabled + hint, bản ghi/Thử lại/Câu trước/Câu sau vẫn chạy; Thử lại trước/sau Kiểm tra không cộng thêm; cùng câu đã check ở Nghe chép không cộng lại ở Luyện và ngược lại trong phiên panel; **Câu trước**/**Câu sau**/Bỏ qua trước Kiểm tra không cộng.
61. Nghe & Nói — engine/gói/Gemini (v1.33): Cài đặt có đúng năm tab theo thứ tự và tab **Nghe & Nói** nằm giữa Phụ đề/AI; **Ưu tiên AI** mặc định tắt; tắt → trạng thái gói tiếng Anh + **Tải gói tiếng Anh** chỉ tải khi bấm (Network không có audio), audio không rời máy; top-level hiện `downloading` nhờ poll khi install pending; iframe in-page không thấy/tải được gói nên hiện **Mở side panel Chrome**; bật → trạng thái key Gemini + **Model nghe trực tiếp**, thiếu key chỉ hint, không silent fallback; đổi toggle/model lưu ngay và áp lần ghi kế; tab AI không còn khối live; iframe in-page bị Permissions-Policy chặn on-device hiện **Ghi trong side panel Chrome**.
62. Release QA v1.35 (bắt buộc trước push/PR): `manifest.json` là `1.35.0`; không thêm permission/host/storage key/outbound path ngoài mô tả (bốn host + `storage`/`sidePanel`/`<all_urls>` content script, `game:dictation` hiện có); `pnpm run compile` + `pnpm test` + `pnpm run build` xanh, build ở `.output/chrome-mv3`; chạy tay 320px + side panel/in-page, device + Gemini, game on/off, Kiểm tra bằng device/Gemini, cùng câu check ở cả hai mode.
63. Quyển 2 "Hậu Thỉnh Kinh" (v1.34, spec #139): chạy checklist QA ở cuối mục 22 (panel 320px, bộ chọn quyển, 9 portrait mới, bốn luồng `RIFFECHO_QUYEN` live/đang tải/game tắt/game tắt rồi bật); tự động hoá đã phủ engine/volume/validator/storage/view model/art registry/reader key guard, hook `useDictationGame` chỉ kiểm tay.
64. Quyển 3 "Truyền Kinh" (v1.35, spec #148): chạy checklist QA Quyển 3 ở cuối mục 22 (bộ chọn ba quyển ở 320px, 9 portrait Quyển 3 mới, `RIFFECHO_QUYEN` từ Quyển 2 sang Quyển 3, copy thẻ Thỉnh Kinh cuối Quyển 2 và cuối Quyển 3, luật chơi lại ở Quyển 3); tự động hoá phủ volume/validator/storage (`q3-`, cap 30/243, `q4-` bị từ chối)/view model/share/art/guard bundle.
65. Giải thích câu từ bôi chọn (#236): bôi đen chọn cụm từ hai từ trở lên (không cần dấu kết thúc câu; chủ app chốt 2026-12-14 — cụm ngắn cũng ra offer thay vì tự tra từ) trong transcript panel Học khi AI đã cấu hình → offer card neo tại lựa chọn với câu đã chọn + nút **Giải thích câu này**/**Tra từ cụm này**; lựa chọn nhiều từ lồng trong một LookupCard đang mở cũng mở offer và **Tra từ cụm này** mở card con của đúng card đó; bấm Giải thích gửi đúng câu đó tới provider BYOK (prompt ngắn tiếng Việt: nghĩa cả câu + điểm ngữ pháp, plain text, cắt ở 15 giây), đóng card bỏ kết quả muộn (panel abort request; bề mặt trang để request background tự kết thúc, card bỏ câu trả lời muộn), click ngoài/Escape đóng (hai bề mặt trang đóng thêm khi scroll ngoài card), đổi video/mode đóng; chưa cấu hình AI/probe lỗi/chọn cụm ngắn → LookupCard như cũ; Nghe chép chỉ khi đáp án đã hiện (text đang ẩn không chọn được); pause/resume video theo toggle **Dừng video khi tra từ** như lookup card, chuyển explain → lookup không phát lại ở giữa; cùng offer chạy ở hai bề mặt content script: thanh phụ đề dưới player và page-wide lookup trên trang đang bật tra từ toàn trang (PageLookupOverlay dùng chung; `aiConfigured` do background probe key-presence đưa vào slice settings, không fetch catalog; explain đi qua background `SENTENCE_EXPLAIN`, key không rời storage; thanh phụ đề pause/resume như lookup card, page-wide không điều khiển player); trên mobile **Trình duyệt dịch**, mỗi đoạn có thêm chip **Giải thích** (icon-only, chỉ chèn khi probe AI lúc tải trang báo đã cấu hình; host probe lại lúc bấm) mở offer với đúng đoạn đã chụp lúc gắn nút (trần 1.000 ký tự) và ẩn nút **Tra từ cụm này** vì cả đoạn không phải cụm tra cứu; hàng chip đọc bài là icon-only 34px (Dịch/Giải thích/Nghe) và kết quả dịch dưới đoạn có nhãn **BẢN DỊCH**, viền/nền nhẹ; câu/đoạn đã giải thích và bản dịch đoạn được tái dùng qua cache `ai-answer:*` bền (in-memory LRU trước, key provider|model|effort|baseUrl|kind|text; 30 ngày / 500 entry ở extension, 90 ngày / 2.000 entry ở mobile, xoá bằng **Xoá cache AI**); không lưu câu/câu trả lời ra ngoài cache đó, không cache bản dịch theo video.
66. Game — hai panel và bản cũ (2026-12-24): mở side panel ở hai cửa sổ, check xen kẽ → `tribulation`/XP cộng đủ cả hai, panel kia tự cập nhật; `chrome.storage.local` có `game:dictation` shape cũ và `game:play`; xoá tay `game:play` hoặc ghi rác vào đó thì hành trình vẫn nguyên; qua boss cần nhiều câu, HP giữ sau khi đóng/mở panel.

## 13. Rủi ro và cách cô lập

| Rủi ro | Xác suất | Cách xử lý |
|---|---|---|
| Client InnerTube cutoff / PoToken | Cao | Client 20.x constant + test 400; runtime `getAudioTrack` + `pot` + `c=WEB`; fallback manual A/B |
| ASR json3 rolling/lặp | Cao | Ưu tiên srv3; dedupe json3; `end = next.t`; fixture ASR thật |
| rAF dừng khi tab ẩn | Cao | `visibilitychange` pause cả video + loop; không dựa timer |
| Prompt mic bị suppress | Cao | `mic-permission.html`; `permissions.query`; disclosure |
| Autoplay `NotAllowedError` | Trung bình | Nút “Bật phát” trên page / catch + hướng dẫn |
| Ads/Shorts/live phá loop | Cao | Guard riêng; live disable; ads pause/resume; Shorts best-effort |
| YouTube đổi DOM/player API | Cao | Chỉ `#movie_player` + `getVideoData`; cô lập MAIN world; test thủ công |
| Storage quota | Trung bình | Split key; cap/LRU; `getBytesInUse`; xoá được |
| CWS mic/host review | Trung bình | Privacy policy + disclosure; host hẹp; không bulk download |
| Lookup API rate limit/outage | Trung bình | Cache session; dictionary/translation fallback; card lỗi + Thử lại |
| Selected text gửi ra ngoài | Trung bình | Chỉ tra khi người học chủ động; toggle + disclosure; không lưu kết quả |
| OpenCode Go rate limit/abuse policy | Trung bình | Dùng model/effort rẻ; lỗi `rate-limited` + Thử lại; preset Console khi cần ổn định |
| Gemini free-tier/quota thay đổi hoặc model ID đổi tên | Trung bình | Catalog tĩnh chỉ gồm model chat đang dùng; lỗi `no-model`/`permission` hiện copy + Thử lại; cập nhật preset khi Google đổi ID |
| Audio mic gửi tới Gemini Live | Trung bình | Chỉ khi **Ưu tiên AI** bật + có key Gemini và người học bấm ghi trong Luyện; engine on-device mặc định không gửi audio hay gọi token; disclosure trong card + §8.1; token ngắn hạn, key không vào WSS URL; không lưu audio/transcript; lỗi không chặn bản ghi local |
| Gemini Live quota/model rename hoặc WSS không mở | Trung bình | Model/provider pin trong `lib/live-transcribe.ts`; lỗi token/setup hiện hint ngắn; QA tay với key thật trước phát hành; nếu Chrome đòi `wss://` host permission thì dừng và đánh giá lại |
| Google TTS chậm/lỗi/quota | Thấp–trung bình | Toggle opt-in, loading trên nút loa, fallback `speechSynthesis`; lookup không chờ TTS; key/model/voice local |
| API key AI lưu local | Trung bình | Key riêng, masked, không sync/log; cảnh báo storage không mã hoá; `TRUSTED_CONTEXTS` |
| Máy nghe bị hiểu là chấm điểm | Trung bình | UI chỉ hiện đúng chữ đã nghe, không percentage/word diff/target comparison; copy **Máy nghe**, không **Chấm điểm**; checklist §12.2 #45 |
| Text riff/câu phụ đề gửi tới AI provider | Trung bình | Chỉ source AI opt-in; chỉ text riff, câu đang hiện trên thanh phụ đề, câu EN ngay trước làm ngữ cảnh, và tối đa 3 câu kế tiếp được dịch trước trong một batch; disclosure tên provider; không gửi transcript/metadata |
| `/btw` gửi câu hỏi + ngữ cảnh | Trung bình | Toggle riêng mặc định tắt; context Không/Câu này/Cả video chọn một lần, transcript cắt 12k ký tự; chat theo video chỉ trong phiên panel, tối đa 12 lượt; không lưu storage |
| Chữ ẩn lọt ra ở Nghe chép | Trung bình | Hàng đợi concealed chỉ render số câu/thời gian/trạng thái; aria-label dựng từ `dictationRowLabel`; không `data-lookup-text`/translation hook; lookup và dịch chỉ mở khi câu đã `exposed` (checked/revealed); ô tra cố định và `/btw` ẩn cả mode; test queue + guard |
| Audio tràn sang câu bên cạnh | Trung bình | Một lượt phát có pre-roll/tail cố định; toggle **Bỏ qua từ lệch đầu/cuối** trong **Cài đặt → Thiết lập chung** mặc định bật bỏ qua từ thừa hai đầu và tha một hai từ thiếu ở đầu/cuối (không tha thay từ hay phủ định, § “Từ lệch đầu/cuối”), giữa câu vẫn strict; dòng muted “Ngoài câu (bỏ qua)”; đổi toggle áp ngay cho lần check sau |
| Video không caption ở Nghe chép | Trung bình | Giữ mode đã chọn, hiện empty state “Nghe chép cần phụ đề” + **Chuyển sang Luyện** (manual A/B); không bao giờ để panel trống |
| YouTube ToS | Trung bình | Chỉ đọc caption/điều khiển `<video>`; không tải/rehost; cân nhắc trước khi phát hành rộng |
| Side panel đóng khi đang thu | Chắc chắn | Cảnh báo; v1 không cứu; offscreen v2 |
| Permissions-Policy chặn micro trong iframe in-page | Trung bình | `allow="microphone"` + `permissionsPolicy.allowsFeature`/timing signal để tách khỏi denial; card **Ghi trong side panel Chrome** chuyển surface trong gesture; không lách bằng offscreen/quyền mới |
| Translator/Speech API không có trong cross-origin iframe | Trung bình | iframe in-page mang `allow="microphone; translator; on-device-speech-recognition"`; thiếu `translator` thì `availability()` trả `unavailable` và on-device trông như hỏng; thiếu speech recognition thì lỗi `not-allowed`/`service-not-allowed` và card đưa handoff **Ghi trong side panel Chrome** — kiểm tra parity ở checklist §12.2 #42/#61 |
| WAR của `sidepanel.html` bị trang YouTube nhúng/clickjack | Thấp–trung bình | Chỉ match YouTube, chỉ mount từ **Hiện trên trang**, host closed Shadow DOM, iframe cross-origin không đọc storage/trang; tradeoff đã biết, ghi ở §21 và privacy |

## 14. Tiêu chí hoàn thành v1

- [ ] Cài unpacked từ `.output/chrome-mv3` thành công trên Chrome 114+.
- [ ] Mở video YouTube có caption tiếng Anh → side panel hiện danh sách riff trong < 3 giây (hoặc cache).
- [ ] Không caption → manual A/B vẫn loop + ghi âm + Thử lại/Câu trước/Câu sau được; **Kiểm tra** disabled vì không có câu đích.
- [ ] Click riff → phát đúng một lượt, dừng đúng chỗ; Phát lại chạy thêm một lượt; đổi rate không sai điểm kết thúc.
- [ ] Bật Bản dịch trong Cài đặt → chọn được nguồn Tự động/On-device/YouTube/AI; lỗi nguồn có hint, không crash; danh sách hiện EN+VI, thanh trạng thái chỉ hiện khi cần.
- [ ] Nguồn Tự động: video có track VI dùng track đó; không có thì `tlang=vi`; YouTube lỗi/thiếu cue mới fallback on-device; list giữ cue YouTube cho câu có cue và chỉ dịch on-device phần thiếu cue; nguồn YouTube/On-device tường minh không tự đổi. Bật **Ưu tiên AI trong Tự động**: track VI có sẵn vẫn thắng, AI chạy trước `tlang=vi` cho câu không có track VI, AI lỗi/không key hiện hint rồi mới dùng `tlang`/on-device; tắt toggle quay lại hành vi v1.20.
- [ ] Cấu hình AI trong Cài đặt → provider mặc định **Gemini** + `gemini-3.5-flash-lite`; key masked/lưu/xoá được, catalog model + giá + effort + usage; Gemini dùng catalog tĩnh, không có usage card và giá ghi **Chưa rõ giá**; key sai/hết hạn mức có copy riêng + Thử lại, không fallback.
- [ ] Nguồn AI dịch active riff, prefetch một batch 3 câu kế tiếp (kể cả ngoài viewport) rồi hàng đang thấy không trùng id, cache theo video qua lần mở panel sau; đổi model/effort không trộn cache; xoá cache/video xoá đúng key.
- [ ] Bôi đen một từ/cụm trong transcript → card nghĩa VI; từ đơn có definition/phát âm; click thường vẫn phát câu; API lỗi có Thử lại.
- [ ] Cài đặt mở từ bánh răng; theme/tự cuộn/nguồn dịch/trigger lookup persist qua lần mở panel sau.
- [ ] Bật Bản dịch → mỗi câu trong danh sách có VI: YouTube hiện đủ ngay, on-device dịch theo viewport và không dịch lại câu đã có.
- [ ] Chuyển Luyện ↔ Xem → dừng sạch loop/ghi âm/take, giữ vị trí video và câu đang chọn; Xem highlight câu đang phát, bấm câu để tua + phát, tự cuộn theo câu (toggle được); Luyện giữ card một câu và **Kiểm tra**/diff/game dùng chung.
- [ ] Nghe chép: hàng đợi ẩn chữ, một lượt phát + Phát lại + 0.75x/1x local; kiểm tra/diff từ, xem đáp án, Thử lại, Bỏ qua, toggle từ thừa đầu/cuối trong **Cài đặt → Thiết lập chung**, summary + Làm lại; phiên theo video resume qua Xem/Luyện, mất khi đóng panel; không caption có empty state sang Luyện.
- [ ] Thanh phụ đề trên trang: row dưới player (mặc định cho profile mới) hoặc overlay trong player (khi bật **Phụ đề trong video**), EN đúng câu đang phát, VI khi bản dịch sẵn sàng (YouTube/on-device/AI; AI dịch trước tối đa 3 câu kế tiếp trong một batch), tự chạy khi panel đóng; fullscreen thấy overlay; tra từ được trong thanh; ẩn khi tắt setting/Nghe chép/ads/không caption; đổi video SPA không sót câu cũ.
- [ ] Tab **Phụ đề**: preview theo placement Sáng/Tối, EN/VI đổi font/weight/italic/màu/cỡ/kiểu viền + độ đậm và nền custom áp cả hai surface, reset từng dòng/tất cả không đổi master/placement; **Tự động** cho overlay Drop Shadow, row Không, chọn kiểu cụ thể tự seed 60; style lưu toàn cục, debounce, giữ qua reload panel/đổi video; năm tab dùng được ở panel hẹp; không thêm permission/outbound/per-video storage.
- [ ] Guided drill card (v1.33): một card sticky một câu; trước ghi **Nghe mẫu** + **Ghi âm**, đang ghi **Dừng** + progress, sau ghi **Nghe mẫu** + **Nghe giọng mình** + **Thử lại** + **Kiểm tra**, sau Kiểm tra có **Máy nghe nghe được** + word diff + **Thử lại**; hàng **Câu trước / Câu sau / Bỏ qua** luôn có dưới action area như Nghe chép; không còn ba bước, A/B/A, take 2, Đạt/Luyện lại hay gate nghe; không auto-play sau thu/Thử lại/Câu trước/Câu sau/Bỏ qua; **Thử lại** giữ take cũ tới khi take mới lưu xong; Tuỳ chọn đóng mặc định; dùng được ở panel ~320px.
- [ ] Luyện **Kiểm tra** (v1.33): chỉ commit khi bấm, dùng đúng word-level diff/`Bỏ qua từ lệch đầu/cuối` của Nghe chép, không score/percentage; game dùng chung `game:dictation` và dedupe theo video+câu giữa Nghe chép/Luyện; STT trống/lỗi/unavailable và Thử lại/Câu trước/Câu sau/Bỏ qua không commit; game tắt vẫn hiện diff.
- [ ] Nghe & Nói (v1.33): đúng năm tab; **Ưu tiên AI** mặc định tắt (device, audio ở máy), bật mới dùng Gemini + key; gói tiếng Anh chỉ tải từ **Tải gói tiếng Anh** trong click; model live chỉ hiện khi bật; tab AI không còn khối live; iframe in-page có `on-device-speech-recognition` hoặc handoff **Ghi trong side panel Chrome**.
- [ ] Máy nghe (v1.30; engine v1.33): mặc định on-device + gói tiếng Anh → ghi âm Luyện hiện interim/final, audio không rời máy; bật **Ưu tiên AI** + key Gemini → live Gemini; transcript tự nó không score, **Kiểm tra** mới diff text-match; dừng sớm/lỗi/cancel/đổi riff đóng sạch và giữ bản ghi local; thiếu gói/key hiện hint; chọn engine/gói/model lưu và áp lần ghi kế; tab AI không còn khối live.
- [ ] Google TTS (v1.30): toggle + giọng + model trong Cài đặt → AI; loa lookup phát giọng Gemini có loading; tắt/lỗi fallback on-device, lookup không block.
- [ ] Lookup dài (v1.30): cụm/câu tới 500 ký tự chỉ gloss, không gọi dictionary; quá dài có copy giới hạn; từ đơn giữ definition.
- [ ] Nghe chép bỏ qua `[music]`/`♪…♪` khi so khớp, đáp án vẫn giữ chú thích.
- [ ] Game Tây Du Ký dùng chung (v1.32/v1.33; quyển v1.34): mỗi câu đã chép hoặc đã **Kiểm tra** ở Luyện tiến một kiếp tiểu yêu (0→81), boss 400 HP ở mỗi kiếp thứ 9 và chỉ đi tiếp khi boss gục; XP không bao giờ giảm; hạ boss mở trang chân kinh; boss 81 gục mở trang tổng kết; quyển đang chơi = `min(runs+1, 3)`, ván 1 Quyển 1, ván 2 Quyển 2, ván 3 Quyển 3, ván 4+ chơi lại Quyển 3 và chỉ mở id còn thiếu của Quyển 3 (id `q2-…` còn thiếu không còn nhặt được khi chơi bình thường); Luyện chỉ commit khi bấm Kiểm tra và dedupe với Nghe chép theo video+câu; HUD/stage/banner chạy bằng CSS và tôn trọng reduced motion; 320px không đẩy card nhập.
- [ ] Tàng Kinh Các (v1.32; quyển v1.34): hai tab trang/ngộ với bộ chọn quyển và counter theo quyển, quyển khoá không lộ chữ, reader chỉ trang đã mở theo thứ tự quyển → chặng → tổng kết, mở được từ HUD/Hành trình/Cài đặt và read-only khi game tắt; Hành trình có 9 chặng + companion + Thỉnh Kinh; share PNG 1080×1350 local không URL/server.
- [ ] Thỉnh Kinh giữ cấp/XP/chuỗi/trang/ngộ và tăng `runs`; Xoá hành trình chỉ xoá hai key game và counted set của game; retry/reveal/skip/check rỗng không farm; `RIFFECHO` vẫn là perfect một lần; `RIFFECHO_PERFECT` mở đủ mọi quyển (30 trang/243 ngộ), `RIFFECHO_BOSS` dừng ngay trước boss kế tiếp của quyển đang chơi và `RIFFECHO_QUYEN` nhảy tới đầu quyển kế; cả ba lệnh command-only, không cộng XP/ngộ cho câu kích hoạt, chạy cả khi game tắt, không có ô mã trong Cài đặt; `game:dictation` round-trip (id Quyển 1, 2 và 3), record hỏng/id lạ (kể cả `q4-…`) trả null; `Settings.dictationGame` + `Settings.dictationIgnoreEdgeExtras` mặc định bật.
- [ ] Ghi âm → thu ngay, không countdown; một take mỗi lần, Thử lại ghi đè và giữ take cũ tới khi take mới lưu xong; hàng Câu trước/Câu sau/Bỏ qua luôn có; không bleed ở repeat-after.
- [ ] Mỗi take +1 `attempts`; đóng/mở panel → vẫn nhớ riff/tiến độ; `good`/`again` cũ vẫn đọc/hiển thị.
- [ ] Ads/tab ẩn/video đổi không làm loop chạy sai.
- [ ] Mic denied/lần đầu → onboarding page hoặc thông báo rõ.
- [ ] Popup Cài đặt (v1.22/v1.22.1/v1.28): năm tab, readiness Dịch read-only đúng nguồn và chỉ chạy khi mở tab Dịch; ô tra từ + `LookupStack` khi lookup bật; `/btw` chat không context, chỉ trong bộ nhớ popup; **Mở side panel** mở đúng cửa sổ và đóng popup; không có drill state.
- [ ] Panel in-page (v1.24): **Hiện trên trang** chỉ bật trên YouTube `/watch`; mount panel dock phải full height, không tự mở khi vào watch; đóng/SPA watch → home unmount, home → watch không tự mount; kéo width 320–560 nhớ qua lần mở sau; chỉ một surface hoạt động (side panel dormant, Chrome 141+ đóng best-effort); theme/năm skin khớp side panel; panel không đè card lookup/thanh phụ đề.
- [ ] Panel in-page mic + translation (v1.24): lần đầu ghi âm xin quyền qua `mic-permission.html`; Permissions-Policy block hiện fallback **Ghi trong side panel Chrome** và chuyển surface an toàn; on-device translation chạy trong iframe như side panel nhờ `allow="microphone; translator; on-device-speech-recognition"`; on-device Máy nghe cũng chạy hoặc handoff **Ghi trong side panel Chrome** khi policy chặn; không thêm permission/outbound path.
- [ ] `manifest.json` là `1.35.0`; WAR thêm `sidepanel.html` cho `https://www.youtube.com/*`; required host permissions gồm YouTube + dictionaryapi.dev + opencode.ai + generativelanguage.googleapis.com, và `optional_host_permissions` có `https://*/*`, `http://localhost/*`, `http://127.0.0.1/*`; Máy nghe/Luyện/game/share không thêm permission/host/storage key/outbound.
- [ ] `pnpm test` xanh; `pnpm run build` ra `.output/chrome-mv3`.

## 15. Chế độ Xem / Luyện / Nghe chép (v1.3 #25; v1.10 #46–#52)

**Chế độ** là cách dùng panel, không phải kỹ thuật drill. `PracticeMode = 'watch' | 'practice' | 'dictation'`, lưu ở `Settings.practiceMode`, mặc định `watch` (Xem đứng đầu picker; thứ tự **Xem / Luyện / Nghe chép**). Đổi video không đổi mode.

| Mode | Nhãn | Drill | Playback |
| --- | --- | --- | --- |
| `watch` | Xem | Không | Video phát liên tục bằng control của YouTube |
| `practice` | Luyện | Có | Riff một lượt; người học bấm Nghe mẫu/Ghi âm |
| `dictation` | Nghe chép | Không | Một lượt phát cho câu đang chép; người học bấm Phát lại; không loop, không ghi âm (§19) |

- Capability thuần ở `lib/modes.ts` (`drill`, `continuousPlayback`, `dictation`, `label`, `badge`, `hint`) để UI chỉ hỏi “mode này có drill/dictation không?”. Nói đuổi sau này thêm entry + option, không sửa layout hiện tại.
- Header có segmented control **Xem / Luyện / Nghe chép** (Xem đứng trước, mặc định); chip thương hiệu đổi “Luyện nói” ↔ “Đang xem” ↔ “Nghe chép”. Side panel Chrome **fluid width**: Chrome quản lý độ rộng, layout kéo giãn khi người học kéo panel; panel in-page (v1.24) dùng cùng app, dock phải full height, kéo 320–560px và nhớ width; vẫn một cột, không dashboard.
- **Luyện:** từ v1.33 dùng **GuidedDrillCard** một câu sticky thay transport + thẻ take rời; card có **Nghe mẫu / Ghi âm / Nghe giọng mình / Thử lại / Kiểm tra** + hàng **Câu trước / Câu sau / Bỏ qua**, giữ recorder, manual A/B và hợp đồng `PLAY_RIFF` một lượt, không còn step indicator, rating hay A/B/A. Click câu = chọn + phát riff; **Câu trước**/**Câu sau**/**Bỏ qua** chỉ chọn câu, không tự phát; **Thử lại** giữ take cũ tới khi take mới lưu xong. Card có **Máy nghe** live transcription (§8.5); **Kiểm tra** chạy word-level diff text-match dùng chung Nghe chép và commit game chung, không phải điểm phát âm. Engine mặc định là Chrome on-device và Gemini chỉ bật qua **Ưu tiên AI**. Chi tiết ở §8.4.
- **Xem:**
  - Ẩn `GuidedDrillCard`, manual A/B/dialog.
  - Video do YouTube điều khiển; RiffEcho poll `GET_VIDEO_STATE` thích ứng (1s khi đang phát, 2s khi pause, 5s khi tab YouTube hoặc panel ẩn) để highlight. Panel derive câu đang phát từ clock trong store, nên chỉ re-render khi câu đổi chứ không re-render toàn panel theo từng tick.
  - `playingSegmentId(segments, currentTimeMs)` trả câu đang chứa clock; ở khoảng lặng giữ câu vừa đi qua để highlight không nhấp nháy; trước câu đầu trả `null`.
  - **Tự cuộn** (mặc định bật, toggle trong **Cài đặt → Thiết lập chung**, lưu `Settings.autoScroll`): khi câu đang phát đổi, cuộn mượt để neo hàng ở **giữa** viewport; nếu hàng đã ở giữa thì không cuộn. Tắt toggle → danh sách đứng yên khi video chạy. Tạm dừng tự cuộn khi card tra từ đang mở.
  - Click câu gửi `SEEK_TO { timeMs: startMs, play: true }`: dừng loop cũ nếu còn, cập nhật câu đang chọn + progress, tua và phát. Không dùng `PLAY_RIFF`.
  - Không transcript → notice “Xem cần phụ đề”, gợi ý chuyển Luyện để dùng A/B.
- **Nghe chép:** ẩn drill transport, recorder, rating, manual A/B và take review; hiện card chép câu + hàng đợi ẩn chữ. Câu mới/resume phiên chưa trả lời phát một lượt, **Phát lại** và Ctrl/Cmd+Enter, rate 0.75x/1x local, textarea cả câu, **Kiểm tra**/**Xem đáp án**/**Thử lại**/**Câu trước**/**Câu sau**/**Bỏ qua**, diff theo từ, toggle **Bỏ qua từ lệch đầu/cuối** trong **Cài đặt → Thiết lập chung**, summary cuối queue. Không ghi âm, không lưu kết quả, không chấm phát âm. Chi tiết ở §19.
- **Chuyển mode:** `takePlayback.cancel()`, `recorder.reset()` (dừng mic, bỏ take dở, đóng trang quyền nếu còn), `drill.cancel()`, đóng lookup/`/btw`/manual. Rời Nghe chép: huỷ playback đang chờ/đang chạy rồi gửi `STOP`; Xem nhận rate 1, Luyện nhận lại rate đã lưu (rate Nghe chép không ghi vào Luyện). Luyện→Xem dừng loop nếu đang chạy và đặt video rate 1; Xem→Luyện gửi `STOP` để pause tại chỗ. Vào Luyện lần đầu khi mở panel (mode đã lưu) hoặc đổi video SPA lúc đang ở Luyện cũng STOP một lần/mỗi tab+video ngay khi tab resolve được — Nghe chép không áp dụng vì hook tự STOP trước một lượt (recheck chủ app 2026-12-13). Không seek, không tự phát riff, giữ `activeSegmentId`. Quay lại Nghe chép resume phiên của video (§19).
- **Bản dịch:** bỏ card “Câu đang luyện” (lặp câu); nguồn dịch và nút tải/thử lại nằm trong **Cài đặt → Dịch**; ngoài panel chỉ còn thanh trạng thái mảnh khi cần. Trong panel, danh sách là nơi duy nhất hiện EN+VI (trừ đáp án Nghe chép đã mở); thanh phụ đề trên trang là surface đọc-only riêng. Ở Xem, target dịch là câu đang phát (fallback câu đang chọn trước câu đầu); ở Luyện là câu đang chọn; ở Nghe chép chỉ câu đã kiểm tra/xem. Cache text dùng chung controller/list.
- **Thanh phụ đề trên trang (v1.12; placement + style v1.17; auto AI v1.21):** content script tự theo player clock — Xem/Luyện là câu đang phát, Nghe chép tắt hẳn; không transcript/ads → bar ẩn. VI hiện khi bản dịch đang bật và sẵn sàng: YouTube dùng track VI có sẵn nếu bật ưu tiên, ngược lại `tlang=vi`; on-device dùng Translator API trong trang khi có, AI gọi qua background (key/cache ở đó) và dịch trước tối đa 3 câu kế tiếp trong một batch. Nguồn tường minh không fallback ngầm; `Tự động` chuyển bước theo thứ tự đã chọn, và với ưu tiên AI thì track VI có sẵn → AI → `tlang=vi` → on-device (không tự tải gói), lỗi hiện trạng thái ở panel chứ không lên bar. Mặc định row full-width dưới player theo theme sáng/tối của YouTube; bật **Phụ đề trong video** để đưa vào player như caption YouTube, chữ trắng, viền Drop Shadow kiểu YouTube, tự hiện trong fullscreen. Style EN/VI + nền chỉnh trong **Cài đặt → Phụ đề**, áp cho cả hai surface (§20.1). Bôi đen/click đúp trong EN mở card tra từ ngay trong bar. Tắt bằng **Cài đặt → Phụ đề** (`pageSubtitle` / `pageSubtitleInVideo`); đóng panel không ảnh hưởng.
- **Không đổi:** loop engine, recorder state machine, `PLAY_RIFF`/`STOP`/`SET_RATE`, storage transcript/progress, privacy của transcript/translation on-device/YouTube (tra từ, AI, `/btw`, TTS lookup và live audio là các ngoại lệ opt-in ở §6.7/§8.5/§16). Drill state machine v1.33 bỏ take2/rated/Đạt; **Kiểm tra** sống ở hook panel (`checkResult`/`drillCheckGate`), không thêm phase vào máy drill.
- **Để sau:** nút play/pause riêng trong panel Xem, auto-scroll thông minh tạm dừng khi người học tự cuộn, shadowing.

## 16. Cài đặt + tra từ/cụm từ + kiểu giao diện + AI (v1.4–v1.33)

**Cài đặt** là một dialog trong side panel, mở bằng bánh răng ở header; từ v1.22 cùng bộ setting này cũng là **popup** mở bằng click icon extension. Không có trang options riêng. Header còn logo, chip mode, **Xem/Luyện/Nghe chép**, video đã lưu và bánh răng. Theme, kiểu giao diện, bật/tắt + nguồn dịch, tự cuộn, phụ đề trên trang/style và trigger tra từ nằm trong cả hai surface; thay đổi áp dụng ngay, lưu `chrome.storage.local`. Từ v1.33 cả hai chia **năm tab ngang** theo thứ tự **Thiết lập chung → Dịch → Phụ đề → Nghe & Nói → AI**, mặc định **Thiết lập chung**; thanh tab cố định dưới header, cuộn ngang khi panel/popup hẹp và tự đưa tab đang mở vào tầm nhìn. Dialog trong panel cao cố định 580px (co còn 85dvh khi cửa sổ thấp) để đổi tab không nhảy chiều cao; nội dung tab cuộn trong surface; tab đang mở giữ nguyên khi đóng/mở lại dialog trong cùng phiên panel.

| Tab | Nội dung |
| --- | --- |
| Thiết lập chung | Kiểu **Sổ tay (mặc định, đứng đầu)** / Comic / Phòng thu / Tạp chí / Băng từ; chế độ Sáng / Tối / Hệ thống; tự cuộn transcript khi Xem (`Settings.autoScroll`); **Bỏ qua từ lệch đầu/cuối** cho Nghe chép (`Settings.dictationIgnoreEdgeExtras`, mặc định bật); **Game Nghe chép** (`Settings.dictationGame`, mặc định bật) + dòng **Tàng Kinh Các** read-only khi profile có trang/ngộ; bật/tắt tra từ, trigger bôi đen/click đúp, tự mở kết quả, tra trên mọi trang, disclosure API ngoài |
| Dịch | Bật/tắt bản dịch, nguồn Tự động/On-device/YouTube/AI, ưu tiên phụ đề VI có sẵn, ưu tiên AI trong Tự động (v1.21), trạng thái + tải gói/thử lại |
| Phụ đề | Preview **Trong video / Dưới video**; master **Phụ đề trên trang** (`Settings.pageSubtitle`) + placement **Phụ đề trong video** (`Settings.pageSubtitleInVideo`); card EN/VI (font, weight, italic, màu, cỡ, kiểu viền + độ đậm, reset từng dòng); nền auto/custom + **Khôi phục tất cả** (`Settings.pageSubtitleStyle`, §20.1) |
| Nghe & Nói (v1.33) | **Ưu tiên AI** (`Settings.aiLivePreferAi`, mặc định tắt = Chrome on-device, audio không rời máy; bật = Google Gemini, audio rời máy khi ghi, cần key); trạng thái gói tiếng Anh on-device + **Tải gói tiếng Anh** (`SpeechRecognition.install({ langs, processLocally: true, quality })` trong click, quality fallback `command` khi dictation không hỗ trợ; không tải ngầm); trạng thái key Google Gemini + link sang tab AI; **Model nghe trực tiếp** (`Settings.aiLiveModel`) chỉ khi Ưu tiên AI bật; sau các hàng Máy nghe: nhóm **Phát âm** Google TTS toggle **Ưu tiên AI** + model/giọng chỉ hiện khi bật (#226 chuyển từ tab AI; #232 engine Gemini cố định không phụ thuộc provider tab AI, cùng storage key). Tab tự probe gói qua `useDeviceSpeech`, không phụ thuộc drill controller |
| AI | Bật `/btw`, system prompt `/btw` cho panel (mặc định/lưu/khôi phục), provider, key (masked/lưu/xoá), model + giá, effort, usage, disclosure, **Xoá cache AI** (bản dịch phụ đề + giải thích câu). Không còn Provider/Model nghe trực tiếp (đã chuyển sang tab Nghe & Nói v1.33) và nhóm **Phát âm**/Google TTS (đã chuyển sang tab Nghe & Nói #226) |

- **Popup Cài đặt + tra từ + `/btw` (v1.22, bổ sung v1.22.1, v1.24, v1.28, v1.33):** click icon mở `popup.html` (~420×580, cùng theme/font với panel) render đúng component **năm tab** của dialog; không có trang options riêng. Khi `lookupEnabled` hoặc `aiBtwEnabled`, popup hiện ô tra từ ngay dưới header; submit tra từ mở `LookupStack` trong popup, `/btw` mở `BtwDialog` với `showContext=false`, description/empty hint/placeholder riêng, `POPUP_BTW_SYSTEM_PROMPT` cố định và chỉ gửi câu hỏi + lịch sử chat. Chat sống trong bộ nhớ popup, không persist, bị huỷ khi popup đóng; mở popup/lookup/chat không gọi `GET_VIDEO_STATE`/`FETCH_TRANSCRIPT`. Header có hai nút surface: **Mở side panel** gọi `chrome.sidePanel.open({ windowId })` trong gesture rồi đóng popup (Chrome 114–115 hiện thông báo cần 116+ thay vì fail im lặng); **Hiện trên trang** chỉ bật khi tab này là YouTube `/watch`, ghi `panelSurface = 'in-page'`, đóng side panel best-effort (Chrome 141+) và route `OPEN_IN_PAGE_PANEL` tới tab, rồi đóng popup khi host xác nhận; tab không phải watch hiện hint thay vì fail. Tab Dịch **chỉ khi được mở** mới probe readiness read-only: `GET_VIDEO_STATE` cho tab đang mở, `FETCH_TRANSCRIPT` `translateTo=vi` để biết video có track VI có sẵn hay chỉ `tlang=vi`, storage cho AI key/provider, và `Translator.availability()` cho gói on-device; kết quả là status/label/hint thật ngay trong popup, không cần mở side panel. **Tự động** hiện đúng nguồn đã resolve như panel (ví dụ badge **YouTube** + “YouTube tự dịch từ phụ đề tiếng Anh (tlang=vi).”, hoặc **AI**/**On-device** khi fallback); nguồn YouTube tường minh cũng hiện provenance native/tlang. Không có video → **Chưa có video**; video không có phụ đề tiếng Anh → **Không có nguồn dịch** (không claim AI/on-device vì không có gì để dịch); thiếu key → **Thiếu API key**; gói chưa tải → **Cần tải gói** kèm hint tải trong side panel; probe lỗi tạm thời → **Chưa rõ nguồn** thay vì bịa nguồn. Popup không tải gói, không Thử lại, không gọi AI, không yêu cầu dịch AI và không gửi text ngoài lookup/chat người học chủ động; caption probe (kể cả `tlang=vi`) chỉ để biết nguồn và dùng đúng đường YouTube của panel, không thêm permission hay outbound path. Mọi control dùng chung hook/storage với side panel.
- **Kiểu giao diện:** `themeStyle` (`notebook` mặc định và đứng đầu từ v1.28 / `comic` / `studio` / `editorial` / `cassette`) độc lập với `theme` sáng-tối. Mỗi skin chỉ override token và một số utility (typography, border, shadow, radius, nền), không fork component. `data-theme-style` trên `<html>` (panel) hoặc wrapper trong Shadow DOM (card trên trang); `theme-init.js` đọc mirror `localStorage` trước paint. Giá trị `minimal` cũ tự chuyển `studio`.
- **Tab Phụ đề (v1.17):** master + placement chuyển từ tab Học (nay đã gộp) sang đây; tự cuộn nằm ở tab **Thiết lập chung**. Preview khởi tạo theo placement hiện tại và đi theo toggle đến khi người học tự chọn surface; preview thanh dưới theo theme Sáng/Tối của Cài đặt. Điều khiển style và rules auto/custom ở §20.1. Style ghi debounce ~150ms và flush khi đóng Cài đặt, panel ẩn (`pagehide`/`visibilitychange`) hoặc unmount; click thắng lần đọc index chậm.
- **Tra từ trong panel:** bôi đen text tiếng Anh trong danh sách câu, và trong đáp án Nghe chép đã mở (§19). Selection phải bắt đầu trong `[data-lookup-text]`; timestamp, trạng thái và bản dịch VI không phải vùng tra. Click đúp một từ là trigger tuỳ chọn (extension giữ nguyên hai trigger này; bấm 1 lần vào chữ để tra là hành vi riêng của mobile, #210). Toggle **Dừng video khi tra từ** (`Settings.pauseVideoOnLookup`, mặc định bật, cả hai nền tảng — quyết định chủ app 2026-12-13): bật thì card tra mở thật trong panel gửi STOP dừng video và đóng hết card phát lại từ thời điểm hiện tại nếu chính lookup đã dừng nó; tắt thì không đụng trạng thái phát, video đang chạy phát tiếp sau card. Thanh phụ đề trên trang (cả row dưới player lẫn overlay trong video) áp dụng toggle này cho lookup chọn trong thanh — ngoại lệ duy nhất của strip chỉ-đọc (quyết định chủ app 2026-12-13, ghi ở Hard rule 16); overlay tra từ mọi trang không áp dụng. Row là vùng chữ thụ động: bấm vào chữ không phát/chọn câu nữa — chỉ nút **Phát** riêng từng dòng mới phát/chọn câu (kể cả hàng Nghe chép ẩn chữ), và drag chọn chữ không phát.
- **Tra từ trên trang:** content script riêng (`lookup.content.tsx`, `matches: <all_urls>`) dựng card trong Shadow DOM để không đụng CSS/JS của trang. Cùng trigger, card và API với panel; bỏ qua selection trong input/textarea/contenteditable; selection bắt đầu trong card mở card con (xem §17), không đóng card. `lookupPage` mặc định bật; tắt trong Cài đặt thì content script không mount UI. Host permission của API vẫn hẹp; quyền đọc mọi trang đến từ `content_scripts.matches` và hiện cảnh báo khi cài. Card pin token `--spacing`/`--text-*`/`--radius` về baseline 16px trên wrapper Shadow DOM, vì `rem` vẫn tính theo `<html>` của trang host (YouTube dùng 10px).
- **Cầu nối content script:** `chrome.storage.local` bị giới hạn `TRUSTED_CONTEXTS`, nên background đọc `Index.settings` và gửi slice lookup/theme + translation source qua runtime message; content script không đọc storage trực tiếp. Background nhận `LOOKUP_DICTIONARY` (fetch hộ vì CSP `connect-src` của trang), `LOOKUP_AI_GLOSS` (key không rời storage) và `SENTENCE_EXPLAIN` (cùng lý do; chỉ câu đã chọn đi qua, background tự dựng prompt/cắt 15 giây); slice settings mang thêm `aiConfigured` (probe key/manual-endpoint, không fetch catalog) để content script quyết định có mở offer giải thích hay tra từ. On-device chạy trong content script vì `Translator` là window API. Background không giữ cache bền; cache session nằm ở phía gọi (panel/content script).
- **Card:** neo theo `Range.getBoundingClientRect()`, ưu tiên dưới vùng chọn, đổi lên trên khi thiếu chỗ; tối đa ~340px, cuộn trong card. Từ đơn hiện nghĩa VI, phiên âm, definition + ví dụ (tối đa 3 nghĩa, 2 definition/mỗi nghĩa) và nút nghe phát âm bằng TTS trên máy; cụm từ chỉ hiện nghĩa VI nhưng vẫn nghe được cả cụm. Nút loa dùng **Google TTS** khi `aiTtsEnabled` bật, provider có `tts` + key và request thành công; mọi trường hợp khác fallback `speechSynthesis` on-device, lookup không block. Không dùng audio CDN của dictionary (URL hiện trả 404). Card có ô nhập query tại chỗ; sửa + Enter thay query card đó, cắt card con, giữ card cha. Đóng bằng X (đóng card đó + con), click ra ngoài, scroll ngoài, Escape (đóng card trên cùng; còn card gốc thì đóng cả), đổi video hoặc đổi mode.
- **Nguồn (v1.26, #93):** `api.dictionaryapi.dev` chỉ cho definition/phát âm của từ đơn. Nghĩa VI lấy theo thứ tự: **AI tường minh** (`translationSource === 'ai'`, Dịch bật) → **AI khi `auto` + Ưu tiên AI** → **on-device nếu `Translator.availability()` đúng `available`** → chỉ definition + hint. Explicit AI lỗi/thiếu key không fallback im lặng; `auto` + Ưu tiên AI fallback on-device kèm hint nguồn. Lookup không tự tải gói, không gọi AI khi chưa bật ưu tiên/nguồn AI. Panel fetch dictionary và gọi AI trực tiếp; card trên trang nhờ background fetch dictionary/AI hộ, còn on-device chạy trong content script. Cache session 1 giờ theo text + gloss plan + provider/model; kết quả không có bản dịch không được cache để thêm key/gói xong là thử lại được. Dictionary lỗi vẫn giữ nghĩa VI; gloss lỗi vẫn giữ definition; cả hai lỗi → card lỗi + Thử lại. Card ghi nguồn gloss (**AI** / **On-device**) và hint hành động khi không có.
- **Chuẩn hoá:** gộp whitespace, bỏ dấu câu bao ngoài, giới hạn **500 ký tự**; từ đơn cho phép apostrophe/hyphen. Cụm/câu (nhiều hơn một từ) bỏ qua `dictionaryapi.dev` vì dictionary chỉ có từ đơn, chỉ resolve gloss. Không tra chuỗi rỗng/quá dài; copy quá dài nêu rõ giới hạn 500. Card trên trang đóng khi click ngoài, scroll, Escape hoặc navigation (`popstate`/`yt-navigate-finish`).
- **Riêng tư:** có bốn đường text ra ngoài và một đường audio, đều opt-in và có disclosure. Tra từ chỉ gửi chữ đã chọn tới `dictionaryapi.dev`; nghĩa VI chạy on-device (local) hoặc qua provider AI khi nguồn AI/Ưu tiên AI bật, bật/tắt trong Cài đặt; bật tra trên mọi trang nghĩa là chữ bôi đen ở bất kỳ trang nào cũng có thể được gửi khi người học chủ động tra, tắt toggle thì content script không mount UI. Google TTS chỉ gửi text lookup tới Gemini khi toggle bật, provider có key và người học bấm loa; nếu không, phát âm ở on-device. Bản dịch AI chỉ gửi text của riff (panel) hoặc câu đang hiện trên thanh phụ đề, kèm câu EN ngay trước làm ngữ cảnh và tối đa 3 câu kế tiếp được dịch trước trong một batch (thanh phụ đề, qua background), hoặc text đã chọn khi lookup dùng AI, tới provider BYOK; `/btw` panel chỉ gửi câu hỏi + ngữ cảnh người học chọn + system prompt tuỳ chỉnh (nếu có), chat chỉ giữ trong phiên panel; `/btw` popup chỉ gửi câu hỏi + lịch sử chat, không có video context, dùng prompt nhanh cố định và chat chỉ trong bộ nhớ popup. Live audio chỉ rời máy khi người học bật **Ưu tiên AI** (engine Gemini), bấm ghi trong Luyện và có key Gemini; engine on-device mặc định không gửi audio hay gọi token. Token request không chứa nội dung người học; RiffEcho không lưu audio/transcript. Key và prompt panel lưu local, không sync, không log. Bản dịch on-device/YouTube và các nguồn phát âm on-device vẫn local.
- **Không làm trong v1.6:** lưu từ/cụm vào vocab list, Alt+click, options page, từ điển offline, đồng bộ setting giữa nhiều cửa sổ; provider AI khác trong UI, streaming token, sync key/cache.

## 17. Tra từ nhập tay + lồng nhau (v1.7, issue #39)

Một **lookup stack** là chuỗi card cùng một nhánh: card gốc từ ô nhập tay hoặc selection ngoài card, rồi card con khi người học bôi đen/click đúp trong card trước. Tối đa **3 card** (gốc + 2 con); quá 3 thì query mới thay card trên cùng. Stack chỉ sống trong session panel/card, không lưu storage.

- **Panel:** ô nhập cố định ngay dưới header, trên vùng transcript; hiện khi `lookupEnabled` hoặc `aiBtwEnabled` (ẩn hoàn toàn ở Nghe chép, §19); placeholder “Tra từ hoặc cụm…” / “Tra từ… hoặc /btw để hỏi AI” / “Gõ /btw để hỏi AI…” theo trạng thái; Enter hoặc nút search để tra. Submit thay toàn bộ stack bằng card gốc neo vào ô nhập và fetch ngay, kể cả khi `lookupAutoOpen` tắt; `/btw` mở chat hỏi AI (drawer/dialog, §18) thay vì tạo card. Khi mở card con, card cha **vẫn nằm dưới** và card con đè lên (lệch 12px/lớp, z-index tăng dần); không có nút back, X đóng card hiện tại và các card con, card cha lộ ra nguyên kết quả.
- **Page:** không có ô nhập cố định; card con neo vào vùng chọn trong card cha, lệch 12px/lớp, z-index tăng dần, clamp trong viewport; card cha vẫn thấy. Quá 3 card thì thay query card trên cùng thay vì mở thêm.
- **Sửa query tại card:** input hiển thị query hiện tại; sửa + Enter thay query card đó, đóng toàn bộ card con, giữ card cha, fetch ngay. Query trùng card hiện tại hoặc rỗng bị bỏ qua; giới hạn `MAX_LOOKUP_LENGTH`.
- **Trigger lồng nhau:** dùng lại `lookupSelection` (bôi đen) và `lookupDoubleClick` (click đúp); không thêm single-click. Card con vẫn theo `lookupAutoOpen`: tắt thì hiện nút preview “Tra …”, bấm mới fetch. Hai trigger đều tắt thì chỉ còn đường sửa query trong card.
- **Đóng:** click ngoài card, scroll ngoài card, đổi video/navigation đóng cả stack. Escape đóng card trên cùng; nếu chỉ còn card gốc thì đóng cả. Click hoặc bôi đen bên trong card không tự đóng. Selection vắt qua ranh giới card hoặc bắt đầu trong input/textarea/contenteditable bị bỏ qua.
- **Async:** mỗi request có generation; kết quả chỉ settle card còn tồn tại và đúng generation, nên request cũ không mở lại card đã đóng hay ghi đè query mới.
- **Code:** `lib/lookup-stack.ts` là reducer thuần (`root`, `push`, `replace`, `start`, `ready`, `error`, `back`, `close`, `closeAll`) với max 3; `useTextLookup` sở hữu DOM listener, phân loại selection ngoài card → root / trong card → con, fetch và generation. `LookupStack` render toàn chuỗi ở cả panel và page. `PanelLookupInput` lấy anchor từ rect của ô nhập. Page/panel khác nhau ở root scope (panel chỉ nhận text trong `[data-lookup-text]`), không fork state machine.
- **Shadow DOM:** card trên trang nằm trong shadow root; `window.getSelection()` trả selection collapsed/range rỗng khi bôi đen trong card. Đọc selection bằng `ShadowRoot.getSelection()` (Chromium) khi pointer down/up cùng một card; nếu thiếu API này thì fallback `window.getSelection()` và selection trong card không mở được. `data-lookup-card-id` + composed path xác định card nguồn, nên click/scroll trong card không đóng stack.
- **Không đổi:** API, cache session, privacy, quyền, storage, translation/drill; không thêm AI lookup, vocab hay history.
- **Không làm trong v1.7:** lưu lịch sử tra, ghim card, kéo thả card, tra nhiều nhánh song song.

## 18. `/btw` chat nối tiếp theo video (v1.8–v1.9, issues #41 + #42 + #44)

- **Toggle:** `aiBtwEnabled` trong **Cài đặt → AI**, mặc định tắt; dùng chung provider/key/model/effort với bản dịch AI. Bật mới nhận lệnh `/btw`; tắt thì text đi đường tra từ bình thường. Tắt toggle khi chat đang mở thì đóng chat.
- **System prompt:** ô trong **Cài đặt → AI**, mặc định `BTW_SYSTEM_PROMPT`, tối đa 4.000 ký tự, có **Lưu** + **Khôi phục mặc định**; để trống = mặc định. Giá trị lưu ở `Settings.aiBtwSystemPrompt` (local, không sync) và được gửi làm system message đầu mỗi request. Prompt đóng băng ở lượt gửi đầu của mỗi cuộc chat; sửa setting không đổi chat đã có câu trả lời, **Cuộc trò chuyện mới** mới nhận prompt mới. Lượt gửi lỗi hoặc bị huỷ trước câu trả lời không khoá prompt — lần gửi lại dùng setting hiện tại. Không áp dụng cho bản dịch.
- **Entry point:** ô nhập panel hiện khi `lookupEnabled || aiBtwEnabled` (trừ Nghe chép, §19). `/btw` hoặc `/btw <câu hỏi>` (không phân biệt hoa thường) mở chat — bottom drawer ở panel hẹp (dưới 768px), dialog ở panel rộng; câu hỏi điền sẵn vào ô nhập, `/btw` một mình giữ câu đang gõ nếu có; `/btwfoo` không phải lệnh. Tắt tra từ nhưng bật `/btw` thì submit thường bị bỏ.
- **Phạm vi:** chat gắn với `videoId`, sống trong bộ nhớ panel (Map LRU tối đa 10 video gần nhất). Đóng chat hoặc chuyển video rồi quay lại vẫn còn tin nhắn và câu đang gõ; đóng panel/reload mất. Không ghi storage, không thành lịch sử vĩnh viễn; mỗi video một cuộc chat, không chạy song song nhiều chat.
- **Ngữ cảnh:** **Không** (mặc định, chỉ câu hỏi), **Câu này** (title/channel + câu đang học, đóng băng lúc mở chat, kèm mốc thời gian), **Cả video** (title/channel + transcript join, cắt còn 12.000 ký tự kèm ghi chú). Chọn một lần cho cả cuộc chat; khoá sau câu trả lời đầu tiên và hiện badge; **Cuộc trò chuyện mới** mở lại chip và chụp câu hiện tại. Chip disable khi thiếu câu/transcript. Context block dựng một lần ở lượt gửi đầu và gửi kèm mọi request; các lượt sau chỉ gửi lịch sử + câu mới.
- **Lịch sử:** tối đa 12 lượt (24 message) gần nhất mỗi chat; cắt cặp cũ nhất khi vượt. Context block không bị cắt nên model vẫn giữ ngữ cảnh video.
- **Request:** `complete` của adapter với system prompt mặc định hoặc tuỳ chỉnh + text thuần; câu hỏi tối đa 2.000 ký tự. Chưa có key → `not-configured`, không gọi mạng. Request bị abort khi **Dừng**, **Cuộc trò chuyện mới**, đổi video hoặc unmount; đóng chat **không** abort — câu trả lời vẫn vào chat của video đó. Đổi video khi đang chờ: abort, đóng chat, chat cũ giữ câu hỏi trong ô nhập; response cũ bị bỏ.
- **Trả lời:** bong bóng **Bạn** phải / **AI** trái, vùng chat cuộn được và tự xuống cuối; Enter gửi, Shift+Enter xuống dòng, tôn trọng IME tiếng Việt; đang chờ có “Đang trả lời…” + **Dừng**. Lỗi trả câu hỏi về ô nhập + **Thử lại**, không thêm lượt lỗi vào lịch sử; lỗi map qua `aiFailureCopy` (riêng `not-configured` nhắc Cài đặt → AI).
- **Không lưu:** không ghi câu hỏi/trả lời vào storage, không cache, không markdown/streaming, không đụng lookup stack/cache bản dịch/drill.

## 19. Nghe chép — dictation (v1.10, issues #46–#52)

**Mode và capability.** **Nghe chép** là chế độ dùng panel thứ ba, không phải drill: không ghi âm, không rating, không chạy drill loop, không mở transport/manual A/B/take review. `lib/modes.ts` thêm `dictation` vào `PRACTICE_MODES` theo thứ tự picker **Xem / Luyện / Nghe chép**; `PRACTICE_MODE_CAPABILITIES.dictation` có `label`/`badge` là **Nghe chép**, `hint` “Nghe một câu rồi gõ lại”, `drill: false`, `continuousPlayback: false`, `dictation: true`. UI đọc capability, không đọc chuỗi mode. `Settings.practiceMode` nhận `dictation` qua zod enum; preference persist, mặc định vẫn `watch`. Rời mode: huỷ playback đang chờ/đang chạy, gửi `STOP`, đóng lookup/`/btw`/manual; Xem nhận rate 1, Luyện nhận lại rate đã lưu — rate 0.75x/1x của Nghe chép không bao giờ ghi vào rate Luyện. Quay lại mode resume phiên của video; mở lại panel tạo phiên mới vì không có storage.

**Hàng đợi và phiên.** Mỗi video có một **phiên nghe chép** trong bộ nhớ panel: câu hiện tại, rate local, giá trị mirror của `dictationIgnoreEdgeExtras`, draft và entry của từng câu. Map phiên là LRU tối đa **10 video** (dùng chung `lib/lru.ts` với `/btw`), key theo `videoId`; không ghi `chrome.storage.local`, không thêm field vào `Progress`/`VideoRecord`, mất khi đóng/reload panel. Vào mode khi chưa có phiên: bắt đầu ở câu đang phát (fallback câu đang chọn), không có thì câu đầu. Queue chạy tuần tự cả video; **Câu trước**/**Câu sau** không wrap; bấm row = chọn câu + phát một lượt; **Bỏ qua** đánh dấu `skipped` rồi sang câu kế (ở câu cuối thì ở lại). `skipped` **không phải done**, không tính accuracy, và không đè entry checked/revealed đã có. Đổi video mở phiên riêng; quay lại video cũ trong LRU 10 vẫn còn phiên; chuyển qua Xem/Luyện rồi quay lại giữ nguyên câu, draft và kết quả.

**Hàng đợi ẩn chữ.** Ở Nghe chép, list là **hàng đợi concealed**: mỗi row chỉ hiện số câu, timestamp, trạng thái (`Đã kiểm tra` / `Đã xem` / `Bỏ qua`) và `Hiện tại`; không English, không bản dịch, không riff progress, không nút Phát, không lookup hook. `aria-label` dựng từ `dictationRowLabel` nên cũng chỉ có số câu, khoảng thời gian và trạng thái — không đọc chữ hay bản dịch. Đáp án chỉ xuất hiện trong card sau khi kiểm tra hoặc xem.

**Playback.** Một câu phát đúng **một lượt** qua `playRangeOnce` (kèm rate override) và `stopRiff`; không loop, không tự chuyển câu. Tự phát một lượt khi vào câu, vào/resume mode, Câu trước/Câu sau/Bỏ qua, bấm row, **Thử lại** và **Làm lại từ đầu**. Câu đã checked/revealed chỉ phát khi người học chủ động điều hướng tới (row/Câu trước/Câu sau/Bỏ qua); effect resume/ad/visibility không phát lại câu đã trả lời — **Phát lại** và **Ctrl/Cmd+Enter** là đường tường minh, kể cả khi đã trả lời. Recap cuối queue không tự phát. Tốc độ **0.75x/1x** local trong phiên, áp cho audio đang chạy và lượt kế; rate Luyện đã lưu không đổi. Kiểm tra/xem đáp án dừng lượt đang phát. Ad: dừng và retry khi ad hết. Tab/panel ẩn: dừng lượt đang chạy; khi hiện lại hoặc tab YouTube được kích hoạt, chỉ lần phát **chưa start được** (autoplay bị chặn/đang pending) mới retry — lượt đã start rồi bị dừng vì ẩn tab không tự chạy lại. Autoplay bị chặn thì giữ pending và retry theo visibility/tab. Không mở micro, không chạy recorder.

**Nhập và kiểm tra.** Card nhập nằm trong **footer cố định** của panel, ngoài vùng cuộn; hàng đợi concealed cuộn phía trên và tự căn giữa câu hiện tại mà không kéo card đi. Card tự cuộn bên trong khi panel thấp (tối đa 60vh). Người học gõ **cả câu** vào một textarea; draft được giữ theo từng câu khi điều hướng. Trước khi kiểm tra chỉ hiện số từ cần chép và hint “Enter để kiểm tra”, không gợi ý chữ đầu/ô trống. **Enter** kiểm tra khi đang gõ; input rỗng hoặc chỉ có dấu câu là no-op, không đánh dấu câu. Enter lúc IME đang ghép (`isComposing`/keyCode 229) không bao giờ kiểm tra hay phát lại. **Ctrl/Cmd+Enter** phát lại mà không rời input. Sau khi checked/revealed, textarea readOnly và không kiểm tra lại cho tới **Thử lại**; khi đã trả lời, Enter đi tiếp nếu có câu kế.

**Chấm và diff** (owner decision 2026-12-24: khó chép hay nói lại đúng từng chữ, nên chấm theo nghĩa của lời nói; thay LCS + ghép theo vị trí của v1.10). Trước khi tokenize, bỏ các span chú thích không lời **đã đóng** — `[...]` (`[music]`, `[Applause]`, `[laughs]`) và `♪…♪` — trên **cả câu gốc lẫn draft**, nên chú thích không bao giờ tính missing/wrong/extra; riêng `[ __ ]` (từ bị che) là một chỗ có từ. Bracket hoặc note chưa đóng được giữ nguyên, ngoặc tròn không bị bỏ, đáp án vẫn render nguyên văn. Sau đó chuẩn hoá NFKC, lowercase, gộp whitespace, bỏ dấu câu bao ngoài, bỏ apostrophe trong từ (`can't` → `cant`), tách hyphen/dash; số giữ nguyên dấu (`1,000`, `3.5`, `3:30`, `$20`, `5%`), `&` là một từ. Căn chỉnh bằng **một phép align có trọng số** (`lib/dictation-align.ts`), ghép được cả nhóm từ hai phía (tới 5 từ; số lớn đọc bằng chữ tới 14 từ); quy tắc từ ở `lib/dictation-words.ts`.

- **Tính là đúng:** viết tắt hai chiều (`I'm`/`I am`, `don't`/`do not`, `it's`/`it is`/`it has`, `he'd`, `can't`/`cannot`/`can not`, `won't`, `let's`, `gonna`, `wanna`, `gotta`, `kinda`, `'cause`, `'em`, `lemme`, `dunno`), có hay không apostrophe (`were`, `well`, `its`, `ill`… vẫn là từ thường, chỉ khớp dạng có apostrophe cùng chữ); cùng chữ viết liền/rời (`everyday`/`every day`); số chữ/số (0 tới hàng triệu, `1,000`, thứ tự, năm `twenty nineteen`, `$20`, `5%`, `3:30`, `5:00`/`five o'clock`, thập niên `1990s`/`the nineties`, `$1.5 million`/`one point five million dollars`, đọc từng chữ số từ 3 số `911`/`nine one one`, `101`/`one oh one`); `till`/`until`, `alright`/`all right`, `cos`/`cuz`/`because`, `rock 'n' roll`; `&`/`and`, `ok`/`okay`, `Mr`/`Mister`, `Mrs`/`Missus`, `Dr`/`Doctor`, `vs`/`versus`, `etc`; chính tả Anh/Mỹ theo danh sách nhỏ và hậu tố an toàn (không đụng `four`, `your`).
- **Không tính điểm** (kind `ignored`: ngoài `Y`, không phạt, không phải extra): filler `um, uh, erm, er, hmm, mm, uh-huh` ở cả hai phía; từ hoặc cặp từ lặp liền trong câu gốc (`that that`, `I was I was`) khi chỉ gõ một lần, và từ/cặp từ gõ/nghe lặp lại phần đã khớp; `[ __ ]` (nhận luôn một từ gõ); **từ lệch đầu/cuối** (dưới).
- **Gần đúng:** từ ≥ 4 ký tự sai 1, từ ≥ 8 ký tự sai 2, chỉ khác biến tố `s/es/ed/d/ing` cùng gốc, tên riêng (viết hoa, không đứng đầu câu) sai tới một phần ba số chữ. Không bao giờ áp cho số khác giá trị (`four`/`for`), phủ định (`can`/`can't`, `want`/`won't`, `never`/`ever`), cặp chỉ khác tiền tố phủ định `un/in/im/ir/il/dis/non` (`possible`/`impossible`), `increase`/`decrease` và các dạng, hai thứ trong tuần hay hai tháng khác nhau. Khi một trong hai là **từ thông dụng** (danh sách đóng trong `lib/dictation-words.ts`: they/them/then/than, this/these/those, there/where, were, when, would/could, some/same, more/most, want/went, have/has/had… và từ chức năng tương tự) thì không tính lệch ký tự, chỉ còn luật biến tố. **Gõ nhầm quen tay** (owner decision 2026-12-24) là một danh sách đóng trong `lib/dictation-words.ts`, chỉ gồm chuỗi không phải từ tiếng Anh: thiếu chữ `wich, ther, whith, shoud, woud, coud, befor, throught, betwen, anothr, witout, nver, becase, nothin` và đảo chữ `thier, becuase, freind, recieve, beleive, wierd, definately, untill, tommorow, realy, alot` — mỗi mục chỉ gần đúng với đúng từ nó gõ hỏng (`alot` với `a lot`, không tính là viết liền), không bắc qua phủ định hay từ trái nghĩa, và kể cả khi từ gốc là từ thông dụng. Gần đúng luôn được highlight và đếm riêng; nó **chỉ tính là đúng** trong `Đúng X/Y`, tổng kết và accuracy của game khi **ít nhất nửa số từ được chấm đúng hẳn** (`dictationRightWords`); ngược lại vẫn hiện gần đúng nhưng không tính (sửa sau review 2026-12-24).

Từ sai được ghép với một từ đã gõ để không bị tính đúp thành thiếu + thừa; từ gõ dư không có cặp là `extras`. UI hiện `Đúng X/Y từ` (X gồm cả gần đúng khi được tính, Y là số từ được tính điểm), `N gần đúng`, `N thiếu`, `N sai`; khi có từ không tính điểm, chúng hiện mờ + nghiêng kèm dòng “Chữ mờ không tính điểm.”. Câu không còn từ nào để tính không hiện dòng `Đúng X/Y từ` và không được commit cho game. Đây vẫn là so chữ: không điểm số, không phần trăm, không gate 100%, không auto-advance, không chấm phát âm.

**Từ lệch đầu/cuối** (follow-up #52; mở rộng 2026-12-24 vì tiếng có thể sớm/trễ một hai từ so với phụ đề). Toggle **Bỏ qua từ lệch đầu/cuối** nằm trong **Cài đặt → Thiết lập chung** (`Settings.dictationIgnoreEdgeExtras`, toàn cục), mặc định **bật** cho profile mới/thiếu field; card không còn toggle riêng. `useDictation` tạo phiên mới với giá trị hiện tại và mirror thay đổi vào mọi phiên đang giữ, nên Thử lại, Làm lại từ đầu hay đổi video đều theo setting. Khi bật: (1) từ gõ dư trước từ đúng đầu tiên và sau từ đúng cuối cùng vào `ignoredExtras` (dòng muted **Ngoài câu (bỏ qua)**, không vào `extras`, `Đúng X/Y`, near/missing/wrong hay summary), trừ từ phủ định; (2) câu 5–9 từ được tha tối đa **1** từ **thiếu** ở mỗi đầu, câu từ 10 từ tối đa **2**, câu dưới 5 từ không tha, và chỉ khi phần còn lại đúng hẳn ít nhất một nửa — từ được tha thành `ignored`. Chỉ tha chỗ tiếng bị lệch, không tha chỗ nói khác: đầu nào có từ sai, hoặc có từ thiếu đi kèm một từ gõ dư, thì đầu đó không được tha (thay từ). Không bao giờ tha từ phủ định, cả gốc lẫn gõ (`not, no, never, none, nothing, nobody, cannot`, mọi `n't`). Câu có từ gốc được tha giữ nguyên số đúng và accuracy nhưng **không phải perfect** (`DictationResult.edgeForgiven`); từ gõ dư được bỏ qua, filler và lặp không ảnh hưởng perfect. Từ thừa hay sai **giữa câu** luôn strict. Tắt toggle = strict cả hai đầu. (Owner decision 2026-12-24, sửa sau review.)

**Xem đáp án, Thử lại, Bỏ qua.** **Xem đáp án** dùng được khi câu chưa checked/revealed, kể cả câu vừa `skipped`. Reveal giữ draft: draft không rỗng nhận cùng diff nhưng **không có dòng accuracy**; draft rỗng hiện đáp án trơn. Ghi chú “Đã xem đáp án — không tính điểm.”; câu revealed bị loại khỏi accuracy và khoá kiểm tra. Check và reveal không ghi đè lên nhau. **Thử lại** xoá entry + draft, phát lại một lượt và mở lại kiểm tra (từ thừa theo `Settings.dictationIgnoreEdgeExtras` hiện tại). **Bỏ qua** giữ nguyên entry checked/revealed nếu có, chỉ chuyển câu.

**Dịch, tra từ và AI.** Chừng nào câu chưa checked/revealed, toàn bộ chữ, diff và bản dịch bị ẩn; chỉ câu đã `exposed` mới được dịch (cả active lẫn row translation bị suppress khi ẩn) và mới bật selection lookup. Hàng đợi không bao giờ được dịch. Vùng đáp án trong card mang `data-lookup-scope`/`data-lookup-text`; dòng từ thừa, `Ngoài câu (bỏ qua)` và bản dịch không mang hook. Ô tra từ cố định và `/btw` **không xuất hiện trong suốt mode**; `/btw` vẫn dùng ở Xem/Luyện. Bản dịch AI theo đúng opt-in/privacy hiện có và chỉ nhận text của câu đã mở; draft và kết quả Nghe chép không được lưu hay gửi đi. Không thêm đường text ra ngoài riêng cho Nghe chép.

**Tổng kết.** Khi **mọi câu hiện tại** đều có entry (checked/revealed/skipped), summary hiện ở **cuối vùng cuộn của hàng đợi**, ngay trên card nhập cố định — card cuối không bị thay, nên diff cuối và **Thử lại** vẫn dùng được. Recap: `Đã chép X/Y` (attempted/total), `Đúng A/B từ`, `gần đúng`, `đã xem`, `bỏ qua`; `attempted = checked + revealed`; khi không có từ nào được chấm (mọi câu đã xem/bỏ qua) thì bỏ `Đúng A/B từ` và `gần đúng`; accuracy (gồm gần đúng theo luật trên, xét từng câu) và near chỉ cộng từ checked; revealed/skipped đứng riêng và bị loại khỏi accuracy. Entry của segment không còn trong transcript bị bỏ qua. **Làm lại từ đầu** tạo phiên mới ở câu đầu, rate 1, toggle từ thừa theo setting hiện tại, và phát một lượt.

**Empty state.** Video không có transcript giữ nguyên Nghe chép và hiện **“Nghe chép cần phụ đề”** với mô tả + nút **Chuyển sang Luyện** (manual A/B). Không bao giờ để panel trống hoặc tự đổi mode.

**Pattern tham khảo.** Từ các app dictation (Yabla Scribe, eJOY, Speechling, DailyDictation) giữ lại: ẩn đáp án, nghe–gõ từng câu, phản hồi word-level, xem đáp án/thử lại, queue một lượt. Cố ý không bê: account/cloud, lưu lịch sử từng câu, gate 100%, streak/combo/leaderboard, chấm phát âm hay AI grading.

**Không làm ở v1.10:** lưu kết quả/lịch sử, giữ phiên qua lần đóng panel, gate 100% hoặc auto-advance, streak/combo, chấm phát âm/AI grading, shadowing, persist rate theo từng câu, thêm đường text ra ngoài.

**Code:** `lib/dictation.ts` là engine + session thuần (tokenize, check/diff, reveal/retry/skip, summary, từ lệch đầu/cuối, LRU 10 qua `lib/lru.ts`; align ở `lib/dictation-align.ts`, quy tắc từ ở `lib/dictation-words.ts`); `features/dictation/hooks/useDictation.ts` sở hữu phiên, auto-play và rate; `features/dictation/components/{DictationCard,DictationSummary,DictationEmptyState}.tsx`; `SegmentList` có nhánh `concealed`; `lib/modes.ts` giữ capability. Test: `tests/lib/dictation.test.ts`, `tests/lib/lru.test.ts`, `tests/lib/modes.test.ts`. Từ v1.32, `useDictation` có thêm callback optional `onChecked` (gọi sau một check thành công, mang `videoId`, `segment`, `DictationResult`); đây là seam duy nhất cho game layer (§22), reveal/skip/check rỗng không gọi và hành vi Nghe chép cũ không đổi. Game hook tự dedupe theo key nên `onChecked` vẫn bắn khi check lại sau Xoá hành trình.

## 20. Thanh phụ đề trên trang (v1.12; placement + style v1.17)

**Mục đích.** Một strip **đọc-only** trên watch page để người học thấy câu đang phát mà không phải liếc sang panel. Mặc định là **row full-width ngay dưới player** như v1.12; bật **Phụ đề trong video** thì thành overlay trong player neo sát đáy (`bottom: 0`, padding trong 4px), dưới thanh điều khiển. v1.16 từng đặt overlay làm mặc định; v1.17 đổi **current default** về row cho profile mới/thiếu setting, còn overlay là opt-in (profile v1.16 đã lưu `true` được giữ nguyên). Đây là strip đọc-only duy nhất trên trang YouTube; panel in-page (§21) là surface điều khiển riêng, còn mọi thao tác vẫn nằm trong panel. Thanh chạy độc lập: đóng panel không remove nó.

**Host và vị trí.** Content script riêng `entrypoints/page-subtitle.content.tsx`, `matches: *://*.youtube.com/*`, `runAt: document_idle`, `cssInjectionMode: 'ui'`; chỉ hoạt động khi `location.pathname === '/watch'` (Shorts/mobile inert). Host Shadow DOM có hai nhà, chỉ dùng id `#movie_player`/`#below`, không bind class layout:

- `pageSubtitleInVideo = false` (mặc định cho profile mới/thiếu field): host là **first child của `#below`** — row dưới player, trên tiêu đề/metadata, như v1.12.
- `pageSubtitleInVideo = true` (opt-in; hoặc profile v1.16 đã lưu `true`): host là con của `#movie_player`, absolute full-width, canh giữa, neo sát đáy player (**bottom 0**, padding trong 4px — chủ app 2026-12-15, giống mobile), z 58 (trên video 10, **dưới chrome 59** để thanh điều khiển đang hiện vẫn nhận click/seek, dưới settings menu 2300). Vì host nằm trong player nên fullscreen tự hiện; khi controls hiện, controls nằm trên và điều khiển được, overlay trở lại rõ khi controls ẩn.

Script mount thủ công (không dùng `autoMount`) và một keep-alive 1s đặt `data-riff-page-subtitle-placement` rồi reparent nếu YouTube xoá/di chuyển host; đổi setting reparent ngay. `#movie_player`/`#below` chưa có thì start retry 2s. Đi từ trang chủ sang watch bằng SPA không reload document, nên script match toàn bộ YouTube và bắt đầu bằng `yt-navigate-finish`/poll; rời watch thì stop/remove.

**Nguồn dữ liệu.** Content script độc lập với side panel. Nó xin `GET_PAGE_SUBTITLE_SETTINGS` (enabled, `inVideo`, `practiceMode`, `theme`/`themeStyle`, `translationEnabled`/`translationSource`/`preferVietnameseCaptions`/`preferAiOverOnDevice`, v1.17 `style`, lookup slice) từ background; background broadcast `PAGE_SUBTITLE_SETTINGS_CHANGED` mỗi khi index đổi. Transcript lấy qua `PAGE_SUBTITLE_TRANSCRIPT` → background route `FETCH_TRANSCRIPT` tới `sender.tab`, giữ Android fallback; kết quả cache trong bộ nhớ content script theo video. Script đọc `#movie_player video` mỗi 250ms, dùng `playingSegmentId`; ads (`ad-showing`/`ad-interrupting`), không caption hoặc không có câu → ẩn. Đổi video SPA → clear + fetch lại, không sót câu cũ. Không fetch khi ad đang giữ player; khi ad hết, lần tick kế tiếp tải lại ngay.

**Retry.** Lỗi tải EN tạm thời (`empty-track`, `parse-failed`, `fetch-failed`, reply lỗi/không có reply) được thử lại với backoff 1s → 30s cho tới khi video đổi; `no-captions` chỉ final khi không có ad, `no-video` cũng được thử lại vì player có thể chưa mount sau SPA, còn `blocked`/`login-required`/`live-unsupported`/`not-translatable` dừng hẳn. Trong khi ad, lỗi không tính vào backoff: ad hết là một lượt tải sạch. Fetch VI lỗi tạm thời được nhớ rỗng kèm backoff 5s → 60s và tự thử lại cho câu đang hiện; lỗi dứt khoát của nguồn mới bỏ hẳn. Đổi video xoá cả backoff EN lẫn VI; đổi nguồn dịch hoặc đổi ưu tiên VI xoá riêng backoff VI (transcript EN không phụ thuộc hai setting này). Đóng panel không ảnh hưởng.

**Nội dung và dịch.** EN luôn hiện; VI chỉ khi `translationEnabled` và nguồn trả kết quả:

- **YouTube:** nếu `preferVietnameseCaptions` bật và có track VI, fetch track VI trước (manual trước, ASR sau); không có hoặc tải lỗi mới fetch cue `tlang=vi` trên track EN. Cả hai đều map bằng `translationForRange`.
- **On-device:** `Translator` API trong trang nếu `available`; không tự tải gói, không có gói thì chỉ EN.
- **AI:** gửi `PAGE_SUBTITLE_TRANSLATE_AI { videoId, text, context, contextAfter }` tới background; context là câu EN ngay trước (rỗng ở đầu transcript), contextAfter là câu EN ngay sau (rỗng ở cuối transcript), cả hai chỉ dùng làm ngữ cảnh. Khi nguồn AI bật, thanh dịch câu đang hiện bằng một request riêng rồi gửi **một** `PAGE_SUBTITLE_TRANSLATE_AI_BATCH` cho tối đa 3 câu kế tiếp (500ms sau khi câu đổi), mỗi câu mang câu trước và câu sau làm context; response là JSON array đúng thứ tự, sai/thiếu thì fallback từng câu qua đường single. Background đọc key/provider/model/effort một lần, chỉ gọi provider cho dòng thiếu cache, ghi từng dòng và flush một lần. Chuỗi dừng khi đổi video/nguồn/tắt dịch hoặc một câu lỗi; không gửi full transcript/title/channel. Key không rời storage, không log. Nguồn AI tường minh lỗi/không key → chỉ EN, không fallback ngầm; `Tự động` + **Ưu tiên AI trong Tự động** chuyển sang `tlang=vi` rồi on-device (nếu available) và chỉ prefetch AI cho các câu chưa được track VI có sẵn phủ.
- **Tự động:** mặc định YouTube trước (track VI có sẵn nếu bật ưu tiên, ngược lại `tlang=vi`); YouTube lỗi hoặc thiếu cue mới fallback on-device nếu `available`; không tự tải gói, AI không được chọn tự động khi toggle tắt. Bật **Ưu tiên AI trong Tự động** thì thứ tự là track VI có sẵn → AI (qua background) → `tlang=vi` → on-device; AI lỗi/không key chuyển bước, không tự tải gói; prefetch AI chỉ cho các câu chưa được track VI có sẵn phủ.

Không hiện trạng thái/lỗi dịch trên bar; đổi câu nhanh khi seek được debounce 250ms trước khi gọi dịch.

**Tra từ / giải thích câu.** Bôi đen hoặc click đúp (theo `lookupSelection`/`lookupDoubleClick`) trong dòng EN mở card tra từ ngay trong Shadow DOM của bar, dùng cùng `PageLookupOverlay`/`LookupStack`: dictionary và AI gloss đi qua background (`LOOKUP_DICTIONARY`/`LOOKUP_AI_GLOSS`), on-device chạy ngay trong content script; lựa chọn từ hai từ trở lên khi `aiConfigured` bật mở offer **Giải thích câu này** (`SENTENCE_EXPLAIN`, cùng SentenceExplainCard với page-wide overlay) thay cho card tra từ, chuyển sang tra từ bằng nút phụ không phát lại video (lựa chọn lồng trong card tra từ cũng vậy, card con nối đúng card đang mở). Chỉ dòng EN mang `data-lookup-text`; dòng VI/card chrome không kích hoạt. Ở overlay, host/bar để `pointer-events: none`, chỉ dòng EN nhận chuột để bôi đen; dòng VI và vùng trống click xuyên qua play/pause, còn card tra từ tự bật pointer-events. Page-wide lookup bỏ qua gesture trong bar (`data-riff-page-subtitle`) để không mở card trùng. Card tra từ được đưa vào top layer bằng Popover API khi mở (re-show khi vào fullscreen), nên không bị thanh điều khiển hay block nào của player/trang che; fallback `z-index` tối đa nếu trình duyệt không hỗ trợ top layer. Không click-to-seek, không seek/điều khiển player — ngoại lệ duy nhất theo toggle **Dừng video khi tra từ** (#210): card mở thật thì pause `#movie_player video`, đóng hết card thì play lại nếu lookup đã pause (chủ app 2026-12-13).

**Mode.** Xem/Luyện: câu theo player clock (khi riff đang phát là câu của riff). Nghe chép: tắt hẳn vì mode ẩn đáp án. Manual A/B: vẫn hiện câu theo clock nếu có; không transcript/không caption: ẩn.

**Theme và layout.** **Row dưới (mặc định):** bám theme sáng/tối của YouTube — attribute `dark` trên `<html>` qua `MutationObserver`; từ v1.17 resolver nhận theme đã resolve và trả màu cụ thể (EN `#0f0f0f`/`#f1f1f1`, VI `#606060`/`#aaaaaa`, nền `#ffffff`/`#0f0f0f`), chỉ viền dùng `--yt-spec-10-percent-layer` với fallback theo `data-theme`; font Roboto/YouTube Sans; full-width row trong `#below`, EN 18px/VI 14px, viền dưới 1px. **Overlay (khi bật):** chữ EN/VI trắng, bóng đen mềm nhiều lớp bằng `text-shadow`, không nền/không viền; EN `clamp(18px, 1.65vw, 28px)`, VI `clamp(14px, 1.2vw, 20px)`, bar full-width padding `0 7% 4px`, neo sát đáy video (chủ app 2026-12-15), text wrap. Chữ không theo theme YouTube; card tra từ vẫn dùng token/skin của extension (import `app/sidepanel/style.css`). Fullscreen: overlay hiện; row dưới ẩn vì host ngoài player. Từ v1.17 các giá trị trên là **auto defaults**; style EN/VI + nền có thể override cả hai surface (§20.1).

**Cài đặt.** `Settings.pageSubtitle` mặc định `true`; toggle **Phụ đề trên trang** nằm trong **Cài đặt → Phụ đề** (v1.17 chuyển master/placement sang tab Phụ đề). `Settings.pageSubtitleInVideo` mặc định `false` cho profile mới/thiếu field; toggle con **Phụ đề trong video** chỉ hiện khi master bật và bật overlay làm opt-in; giá trị `true` đã lưu từ v1.16 không bị migration lật. Tắt/bật → broadcast → content script remove hoặc reparent ngay cả khi panel đóng. Style EN/VI + nền cũng nằm trong tab này (§20.1). Không cần mở panel để bar chạy; panel chỉ là nơi đổi setting. Toggle **Ưu tiên phụ đề VI có sẵn** nằm ở **Cài đặt → Dịch** và áp dụng cho cả bar.

### 20.1. Style phụ đề (v1.17; edge v1.23)

**Shape và phạm vi.** `Settings.pageSubtitleStyle` là **một style toàn cục**, không theo video: `en`/`vi` line style + `background` dùng chung cho overlay và row. Mỗi line giữ `fontFamily` (`youtube`/`nunito`/`bangers`/`serif`/`mono`), `fontWeight` 300–900, `italic`, `color` (`auto` hoặc `#rrggbb`), `sizePercent` 75–160, `edge` (`auto`/`none`/`drop-shadow`/`raised`/`depressed`/`outline`) và `shadow` (`auto` hoặc 0–100, độ đậm viền). Background giữ `mode` (`auto`/`custom`), `color` (`#rrggbb`) và `opacity` 0–100. Không có style per-video/per-channel; không thêm permission hay đường text ra ngoài.

**Defaults (pixel-equivalent v1.16; edge v1.23; VI italic 2026-12-15).** Font YouTube/Roboto; weight EN 500 / VI 400; EN italic tắt, VI italic bật mặc định (chủ app 2026-12-15 — field thiếu nhận `true`, giá trị `false` đã lưu giữ nguyên); màu auto; size 100%; edge auto; shadow auto; background auto. Auto trên overlay: text trắng, edge **Drop Shadow** kiểu YouTube ở intensity 60, bar trong suốt. Auto trên row: EN `text-primary`, VI `text-secondary`, edge **None**, nền YouTube base, viền dưới 1px 10%-layer. Background custom mặc định đen 60% trước khi người học đổi. Profile cũ thiếu `edge` nhận `auto`; row mặc định vẫn phẳng, overlay đổi sang Drop Shadow. Row đã tuỳ chỉnh riêng độ đậm từ trước sẽ không còn viền cho tới khi chọn một kiểu viền.

**Điều khiển.** Font preset **YouTube (Roboto) / Nunito / Bangers / Serif / Mono**; weight 300–900; italic; màu auto/custom + color picker + ô hex; size 75–160%; **Kiểu viền** select **Tự động / Không / Đổ bóng / Nổi / Chìm / Viền** cho từng line; **Độ đậm viền** auto/custom + 0–100 (luôn màu đen), chỉ hiện khi edge resolve khác `none`; auto = 60 khi edge cụ thể, còn theo surface khi edge auto; background auto/custom + color + opacity 0–100. Chọn một kiểu viền cụ thể tự seed intensity 60 nếu đang auto, để row và overlay cùng thấy viền; `Không`/`Tự động` giữ intensity đã lưu cho lần đổi sau. Custom áp cho **cả hai** surface. Khi background là custom, màu chữ đang auto resolve thành **trắng trên cả hai**; row bỏ viền dưới; màu chữ người học đã chọn vẫn thắng. Bangers chỉ có face 400 thật, các weight khác do trình duyệt tổng hợp — UI hiện hint khi chọn. `font-synthesis: weight style` chỉ bật trên hai dòng để italic/weight tổng hợp hoạt động.

**Resolver.** `lib/page-subtitle-style.ts` là module thuần: nhận style + surface (`in-video`/`below`) + theme YouTube đã resolve (`light`/`dark`), trả màu/font/weight/style/size scale/edge/text-shadow/background/border. `sizePercent` nhân với base responsive của từng surface (overlay dùng clamp, row 18px/14px). `edge` auto resolve **Drop Shadow** trên overlay và **None** trên row; chọn cụ thể thì thắng trên cả hai. Mỗi edge là chồng lớp `text-shadow` đen với geometry `em` (scale theo cỡ chữ): Drop Shadow lệch xuống mềm, Raised lệch xuống đặc, Depressed lệch lên, Outline bốn hướng; intensity 0 hoặc edge `none` = không viền, 1–100 scale alpha quanh baseline 60. Hex + opacity đổi thành `rgba()`. Content script và preview dùng chung resolver + CSS variables nên không drift.

**Preview.** Tab **Phụ đề** có switch **Trong video / Dưới video**; preview khởi tạo theo placement hiện tại và đi theo toggle placement đến khi người học tự bấm chọn surface, sau đó lựa chọn tay thắng. Preview thanh dưới theo theme Sáng/Tối đang dùng trong Cài đặt; preview dùng base size đại diện (không theo viewport panel) để phần trăm có nghĩa. Preview cập nhật ngay theo state panel, không chờ storage.

**Lưu và reset.** Panel giữ style local để preview tức thì; ghi storage debounce ~150ms và flush khi đóng Cài đặt, panel ẩn (`pagehide`/`visibilitychange`) hoặc unmount. Lần đọc index chậm không đè thay đổi người học vừa bấm. Mọi lần ghi là **full style**; zod default từng field nested nên index cũ/partial nhận defaults, guard/equality broadcast so sánh cả object. **Khôi phục mặc định** từng dòng chỉ reset dòng đó; **Khôi phục tất cả** reset cả hai dòng + background. Cả hai **không** đổi master/placement.

**Tab và panel hẹp.** Cài đặt có năm tab (Thiết lập chung, Dịch, Phụ đề, Nghe & Nói, AI); **Phụ đề** giữ master + placement + style, **Thiết lập chung** giữ tự cuộn transcript, **Nghe & Nói** giữ engine/gói/key/model của Máy nghe và nhóm **Phát âm** TTS. Ở panel ~280px thanh tab cuộn ngang, tab active được cuộn vào tầm nhìn; dialog không tràn ngang.

**Không làm ở v1.16:** overlay điều khiển/click-to-seek, chỉnh offset bằng tay, tự ẩn khi YouTube CC đang bật, miniplayer/mobile/Shorts riêng, lưu câu/bản dịch vào storage, thêm đường text ra ngoài ngoài AI translation đã opt-in, tra từ trên dòng VI.

**Không làm ở v1.17:** style theo video/kênh; font free-text/Google Fonts/tải font qua mạng; text stroke/outline, màu shadow, background image/gradient, border/radius/padding; style cho transcript panel, translation bar, lookup card, `/btw` hay phần còn lại của YouTube; preset/theme một click, animation, import/export hay sync style; đổi visibility rules (ads/Nghe chép/không câu/fullscreen) hay auto-hide YouTube CC.

**Code:** `lib/page-subtitle.ts` giữ settings slice + validate request/response; `lib/page-subtitle-style.ts` giữ defaults/guard/equality + resolver thuần; `entrypoints/page-subtitle.content.tsx` sở hữu vòng đời, mount/reparent theo placement, player clock, translation và lookup; `entrypoints/background/ai-translation.ts` gọi AI hộ; `features/page-subtitle/components/PageSubtitleBar.tsx` render strip + lookup overlay (top layer khi card mở) và gắn CSS variables từ resolver; `PageSubtitleSettings.tsx` + `PageSubtitlePreview.tsx` là tab Phụ đề; `lib/page-subtitle-settings.ts` giữ patch/reset/preview constants thuần (dùng chung với mobile); `usePageSubtitleStylePreference.ts` sở hữu style local + debounce; `components/PreferenceToggle.tsx` là toggle dùng chung; slider forward `aria-label` tới range input; `styles/page-subtitle.css` có hai layout (row dưới + overlay) và CSS variables style. Test: `tests/lib/page-subtitle.test.ts`, `tests/lib/page-subtitle-style.test.ts`, `tests/lib/transcript-retry.test.ts`, `tests/lib/storage.test.ts`, `tests/lib/lookup-settings.test.ts`, `tests/lib/translation.test.ts`, `tests/features/page-subtitle/settings-view.test.ts`, `tests/entrypoints/content/transcript.test.ts`.

## 21. Panel luyện trong trang YouTube (v1.24, spec #87, tickets #88–#92)

**Mục đích.** Người học không phải rời video hay chuyển cửa sổ: panel luyện đầy đủ có thể dock bên phải watch page, full chiều cao, kéo rộng được, đóng được. Nội dung là **chính `sidepanel.html`** nhúng iframe, nên parity 100% với Chrome side panel: Luyện/Xem/Nghe chép, ghi âm, tra từ, `/btw`, Cài đặt, theme sáng/tối + năm skin. Không có bản rút gọn, không fork component.

### 21.1. Surface model và entry point

- **Surface** là container chạy app panel, không phải practice mode. `Settings.panelSurface: 'side' | 'in-page'` (mặc định `side` cho profile cũ/thiếu field) và `Settings.inPagePanelWidth` (mặc định **360**, clamp **320–560**). Cả hai toàn cục, không theo video, không sync.
- **Chỉ một surface hoạt động** tại một thời điểm. Mọi entry point chuyển surface trước khi surface kia chạy tiếp, nên hai panel không cùng poll player, cùng phát riff hay tranh micro. Riêng **Mở side panel** gọi `chrome.sidePanel.open` trước trong gesture rồi mới ghi `side` + đóng host (xem dưới), vì chờ write/close sẽ làm mất user activation.
- **Popup** có hai nút: **Mở side panel** (giữ hành vi v1.22; Chrome 116+) và **Hiện trên trang**. Nút in-page chỉ enabled khi tab đang mở là YouTube `/watch` (`isYouTubeWatchUrl` chỉ nhận host `youtube.com`/`www.youtube.com`, pathname `/watch`; Shorts/embed/live/trang chủ bị loại). Tab khác hiện hint, không fail im lặng. **Không auto-open** khi vào watch page, kể cả khi surface đã nhớ là `in-page`.
- **Mở in-page:** popup lưu surface cũ, ghi `panelSurface = 'in-page'`, gọi `chrome.sidePanel.close` best-effort nếu API có (Chrome 141+; Chrome cũ để side panel dormant, không giả vờ đã đóng), rồi route `OPEN_IN_PAGE_PANEL` tới tab. Host xác nhận `{ ok: true }` thì popup đóng; lỗi thì popup hiện copy và khôi phục surface cũ nếu trước đó không phải `in-page`.
- **Mở side panel:** popup gọi `chrome.sidePanel.open({ windowId })` **trước**, ngay trong gesture (Chrome 116+; 114–115 hiện thông báo cần cập nhật), rồi ghi `panelSurface = 'side'`, gửi `CLOSE_IN_PAGE_PANEL` (tab watch đang kiểm tra nếu có, nếu không để router resolve active tab) và đóng popup. Nếu mở thất bại, surface/host in-page giữ nguyên và popup chỉ hiện lỗi; nếu ghi surface lỗi sau khi mở, popup đóng side panel best-effort (Chrome 141+) và giữ lỗi.
- Side panel Chrome đọc `panelSurface` trước khi mount controller. Khi surface là `in-page`, nó chỉ hiện **“Đang mở trên trang”** + **Chuyển về side panel**; không poll/loop/record/lookup. Chuyển về ghi `side`, gửi close, rồi mount controller bình thường. Chrome side panel không có API đóng trước 141 nên “một surface hoạt động” được enforce bằng setting + trạng thái dormant, không chỉ bằng lệnh đóng.

### 21.2. Host, mount/close lifecycle và resize

- Content script `entrypoints/in-page-panel.content.ts` (`*://*.youtube.com/*`, `document_idle`) chỉ dựng host khi nhận `OPEN_IN_PAGE_PANEL`. Host là một `<div data-riff-in-page-panel>` **fixed** bên phải, full height `100dvh`, z-index rất cao, chứa **closed Shadow DOM**: bar 32px (brand + nút **×** đóng), iframe, và handle kéo 8px ở cạnh trái. Host không đọc/điều khiển `<video>`, không chạm `#movie_player`/`#below`.
- Iframe trỏ `chrome.runtime.getURL('sidepanel.html?surface=in-page')`, `title="RiffEcho — panel luyện"`; **`allow="microphone; translator; on-device-speech-recognition"`**. Host chuyển focus vào iframe sau khi mount.
- **Host chrome theo theme:** bar 32px và gutter/handle 8px lấy `background`/`foreground`/`accent`/`shadow` từ palette của `theme` + `themeStyle` (kể cả `system` qua `prefers-color-scheme`), không hardcode nền đen và không theo theme của YouTube. Slice `GET_IN_PAGE_PANEL_SETTINGS` mang thêm `theme`/`themeStyle`; broadcast đổi theme repaint host ngay, nên panel light không còn viền/thanh tối.
- **Mount chỉ khi tường minh.** Host xin slice settings từ background (content script không đọc được trusted storage), kiểm tra lại `explicitOpen + surface === 'in-page' + /watch`, rồi mount. Page load, SPA navigation và thay đổi setting **không bao giờ** mount. Ads không unmount (app bên trong xử lý `isAd` như hiện tại).
- **Đóng:** nút **×** của host unmount iframe + host, giữ nguyên surface/width đã nhớ. Rời `/watch` unmount; quay lại watch vẫn đóng chờ lần mở sau. Broadcast `IN_PAGE_PANEL_SETTINGS_CHANGED` chỉ đóng khi surface đổi sang `side`, không mở; broadcast width đến giữa lúc kéo bị bỏ qua để pointer giữ width.
- **Resize:** Pointer Events trên handle; kéo sang trái làm panel rộng thêm. Clamp 320–560, mặc định 360. Keyboard: `ArrowLeft`/`ArrowRight` ±16px, `Home`/`End` về min/max; handle có `role="separator"`, `aria-orientation`, `aria-valuemin/max/now`, `aria-controls` tới iframe. Width ghi debounce ~300ms qua `SET_IN_PAGE_PANEL_WIDTH`; background clamp lại trước khi lưu; flush khi đóng/unmount. Mở lại dùng đúng width đã lưu. Full height, **không reflow** trang YouTube; panel che masthead/right rail là hành vi có chủ đích.

### 21.3. Iframe policy, on-device translation và speech parity

Iframe là **extension origin, cross-origin với trang**. Mặc định Chrome chỉ cho Translator API và on-device Web Speech ở top-level/same-origin frame; thiếu policy `translator` thì `Translator.availability()` **trả `unavailable` im lặng**, còn thiếu policy speech thì `SpeechRecognition.start()` lỗi `not-allowed`/`service-not-allowed` và Máy nghe trông như hỏng trong panel in-page. Vì vậy host luôn đặt `allow="microphone; translator; on-device-speech-recognition"`:

- `microphone` delegate quyền micro cho iframe (vẫn có thể bị Permissions-Policy của trang chặn, xem §21.4);
- `translator` khôi phục đúng hành vi on-device như side panel, không gửi text ra ngoài, key/cache vẫn ở extension origin;
- `on-device-speech-recognition` cho Chrome on-device **Máy nghe** chạy trong iframe; nếu trang chặn, card đưa handoff **Ghi trong side panel Chrome** thay vì fallback ngầm.

Không có đường text mới: mọi request dịch/tra từ/`/btw` vẫn chạy trong app như side panel và dùng đúng background/provider hiện có.

### 21.4. Mic trong in-page và fallback Chrome side panel

- Recorder dùng nguyên flow cũ; lần đầu vẫn xin quyền từ `mic-permission.html` (extension origin), sau đó `getUserMedia` chạy trong iframe.
- YouTube có thể gửi Permissions-Policy chặn micro dù iframe có `allow="microphone"`. `classifyMicFailure` tách **policy-blocked** khỏi người học từ chối: `permissionsPolicy.allowsFeature('microphone') === false` là nguyên nhân chắc chắn; nếu API policy không có, một `NotAllowedError` bị reject quá nhanh để Chrome kịp hiện prompt (trong khi permission đang `prompt`/`granted`) cũng là policy block. `denied` chậm, `not-found`, lỗi khác giữ nguyên đường cũ (mic-settings/onboarding).
- Khi policy block, Guided drill card hiện **“Trang YouTube chặn micro trong panel nhúng (Permissions-Policy).”** + nút **Ghi trong side panel Chrome**. Nút chỉ có trong iframe in-page và chạy trong gesture: `chrome.sidePanel.open()` trước (Chrome 116+; cũ hơn toast), rồi ghi `panelSurface = 'side'`, rồi gửi close host. Nếu write surface lỗi, iframe ở lại để không có hai controller. Không lách policy bằng offscreen document hay quyền mới.

### 21.5. WAR và tradeoff bảo mật

`wxt.config.ts` thêm **một** static WAR:

```json
{ "resources": ["sidepanel.html"], "matches": ["https://www.youtube.com/*"] }
```

Không thêm permission hay host permission (vẫn `storage` + `sidePanel` + bốn host hiện có). Không dùng `use_dynamic_url`, không thêm CSP `frame-ancestors`: giữ static WAR đơn giản theo spec. (WXT vẫn tự sinh các entry CSS content-script có từ trước — `lookup.css` cho `<all_urls>` và `page-subtitle.css` cho YouTube — kèm `use_dynamic_url: true`; đó là CSS để dựng Shadow DOM, không phải document/HTML mới. Entry static duy nhất cho YouTube là `sidepanel.html`.)

**Tradeoff đã biết:** bất kỳ trang `youtube.com` nào cũng có thể nhúng `sidepanel.html` và về lý thuyết clickjack một người dùng đang thao tác. Giảm thiểu: chỉ match YouTube; panel chỉ mount từ thao tác **Hiện trên trang** (không auto-open); host trong closed Shadow DOM; iframe **cross-origin** nên trang không đọc được nội dung, không đọc được `chrome.storage.local`, key AI vẫn nằm ở extension origin và UI vẫn mask. Không có quyền đọc trang mới, không có outbound path mới. Đây là tradeoff được chấp nhận, ghi cả ở store privacy.

### 21.6. Coexistence và phạm vi

- Panel in-page và **thanh phụ đề trên trang** (§20) cùng tồn tại: host fixed không sửa DOM player/`#below`; thanh phụ đề vẫn tự chạy theo player clock và có thể bị panel che một phần ở cạnh phải (layout, không phải điều khiển). Lookup bên trong panel chạy trong document extension, không đụng page-wide lookup; thanh phụ đề/lookup card vẫn hoạt động như cũ.
- Cùng app nên theme Sáng/Tối + năm skin, bố cục một cột, và mọi setting áp ngay cho cả hai surface.
- **Ngoài phạm vi v1.24:** YouTube ngoài watch page (home/Shorts/embed/live), Firefox/Edge, Chrome <114; reflow layout YouTube; đồng bộ take đang thu giữa hai surface (chuyển surface giữa chừng bắt đầu lại flow ghi âm); offscreen document/quyền mới/server/tài khoản; auto-open khi vào watch; thay đổi engine loop/recorder/transcript ngoài fallback surface; panel in-page trong fullscreen; lookup/`/btw` trong popup; rebrand.

**Code:** `lib/in-page-panel.ts` giữ surface/width/lifecycle + message contract/guard thuần; `lib/youtube.ts` thêm `isYouTubeWatchUrl`; `lib/background-router.ts` resolve strict `/watch` cho open/close; `entrypoints/background.ts` route settings/width + broadcast; `entrypoints/in-page-panel.content.ts` sở hữu host/iframe/resize/SPA; `app/popup/rules.ts` + `use-popup-controller.ts` gate và plan surface; `app/sidepanel/rules/panel-surface.ts`, `hooks/usePanelSurface.ts`, `hooks/useMicPolicyHandoff.ts`, `components/dormant-panel.tsx` giữ một-surface/dormant/handoff; `lib/recorder.ts` + `features/drill/*` giữ policy fallback. Test: `tests/lib/in-page-panel.test.ts`, `tests/lib/storage.test.ts`, `tests/lib/background-router.test.ts`, `tests/lib/youtube.test.ts`, `tests/lib/recorder.test.ts`, `tests/app/popup/rules.test.ts`, `tests/app/sidepanel/panel-surface.test.ts`.

## 22. Game Tây Du Ký — Nghe chép + Luyện (v1.32; Luyện từ v1.33; Quyển 2 v1.34; Quyển 3 v1.35; spec #118/#128/#139/#148, tickets #119–#126/#129–#132/#140–#146/#149–#151)

**Mục tiêu.** Cho Nghe chép và Luyện một hành trình quen thuộc: người học là **Tôn Ngộ Không** (Tề Thiên) trên đường thỉnh kinh, mỗi câu chép xong hoặc **Kiểm tra** xong là một **kiếp nạn**, cứ chín kiếp nạn gặp một **boss chặng**, hạ boss mở một trang **chân kinh** hài hước để sưu tầm và chia sẻ. Đây là **lớp trình bày + lưu local** trên hai diff, không phải một cách chấm thứ hai: word-level diff/accuracy vẫn là nguồn sự thật, game không bao giờ đọc lại text, không đổi accuracy, reveal/retry/skip, card Luyện, translation, playback hay lookup. Game không có server, account, PvP, permission/host/outbound mới; mọi state nằm trong `chrome.storage.local` và bộ nhớ panel.

**Quyển (v1.34, spec #139).** Nội dung game chia thành **quyển** (volume). Một quyển là một bộ đủ: 9 chặng, 9 boss (tên, danh hiệu, câu khiêu khích), roster companion, 81 dòng ngộ, 9 trang chân kinh dạng truyện ngắn có **Tâm pháp** và 1 trang tổng kết; 3 tiểu yêu dùng chung cho mọi quyển. Ba quyển đã ship: **Quyển 1** (nội dung v1.32–v1.33.1, giữ nguyên chữ và id), **Quyển 2 · Hậu Thỉnh Kinh** (phần đời sau khi “về đích”: lên chức, lập gia đình, mang nợ, lớn tuổi) và **Quyển 3 · Truyền Kinh** (v1.35, spec #148: bần tăng từ 41 tới 62 tuổi — mắt lão, con vào đại học, đám cưới con, trông cháu, về hưu). Quyển đang chơi là **`min(runs + 1, số quyển)`**, tính thuần từ `journey.runs` bằng `dictationGameVolumeForRuns`, **không có field lưu**: ván 1 chơi Quyển 1, mỗi **Thỉnh Kinh** mở quyển kế, và ván từ quyển cuối trở đi chơi lại quyển cuối. Người chơi cũ lấy quyển từ `runs` của họ — `runs = 0` vẫn ở Quyển 1, `runs = 1` ở Quyển 2, `runs ≥ 2` vào thẳng Quyển 3 ngay khi cập nhật — và **không mất** ngộ/trang/cấp/XP/chuỗi nào. Engine, banner, Hành trình, Tàng Kinh Các và lệnh ẩn đều đọc chặng/boss/ngộ/trang **qua quyển** (`lib/dictation-game/volume.ts`), không đọc thẳng mảng Quyển 1; nhịp boss (9, 18 … 81), XP, HP, combo, cap cấp 99 và dedupe video+câu mỗi phiên panel **không đổi** ở mọi quyển, và năm hình dạng Tôn Ngộ Không theo kiếp nạn cũng dùng chung. Thêm quyển sau là thêm một entry data (`volume-N.ts`) + art, không sửa engine hay UI.

**Chơi lại quyển cuối (quyết định 2026-12-12; quyển cuối là Quyển 3 từ v1.35).** Ván từ quyển cuối trở đi (ván 4+ khi có ba quyển, tức `runs ≥ 3`) vẫn chấm, đánh boss và tính XP như mọi ván, và **vẫn mở ngộ, trang chặng, trang tổng kết của quyển cuối mà người chơi chưa có** — id đã lưu thì không mở lại và dialog thưởng không bật; chỉ người đã giữ đủ mọi thứ mới không nhận gì mới. Quy tắc này thay bản đầu của #139/#142 (“ván 3+ không mở gì mới”) và giữ nguyên khi quyển cuối đổi từ Quyển 2 sang Quyển 3 (#148). **Hệ quả cho người chơi cũ, nói thẳng:** ai có `runs ≥ 2` và đang chơi lại Quyển 2 chuyển sang Quyển 3 ngay khi cập nhật và giữ nguyên mọi thứ đã có, nhưng chơi lại chỉ mở phần còn thiếu **của quyển cuối**. Vì vậy id `q2-…` còn thiếu **không còn nhặt được khi chơi bình thường**: Quyển 2 không còn được chơi lại (`runs` chỉ tăng, quyển đang chơi chỉ suy ra từ `runs`, nên không có đường quay về). Chỉ còn hai cách ngoài luồng chơi: lệnh ẩn `RIFFECHO_PERFECT` (ghi mọi id) hoặc **Xoá hành trình** rồi chơi lại từ đầu (mất cả hành trình). Đây là hệ quả có chủ ý của `min(runs + 1, số quyển)`, không phải lỗi; muốn đủ Quyển 2 phải gom xong trong ván 2 (`runs = 1`). Thẻ Thỉnh Kinh ở quyển cuối nói rõ ván sau chơi lại quyển đó, trang/ngộ còn thiếu của nó vẫn mở tiếp, và quyển sau đang được chép.

**Hành trình và nhịp boss.** Một hành trình có **81 kiếp nạn**. Ở kiếp tiểu yêu mỗi câu được tính tăng đúng một kiếp nạn, ở kiếp boss chỉ câu hạ boss mới tăng; `tribulation` là số đã hoàn thành (0–81), `chapter = floor((tribulation - 1) / 9) + 1`. Các kiếp nạn **9, 18, 27, 36, 45, 54, 63, 72, 81** là boss chặng; các kiếp nạn còn lại gặp minion luân phiên (3 tiểu yêu). Ở 81 hành trình dừng (check thêm vẫn cộng XP/combo/nộ và nâng thẻ, nhưng `tribulation` giữ 81 và không có battle mới) cho tới khi **Thỉnh Kinh**. Hành trình và profile là **toàn cục**, không theo video; đổi video/đóng panel chỉ unmount hook.

**Quyển 1.**

| # | Chặng | Boss | Companion sau chặng | Chủ đề · trang kinh |
|---|---|---|---|---|
| 1 | Thạch Hầu Xuất Thế | Hỗn Thế Ma Vương | Đường Tăng (từ đầu) | Ma mới công sở: thử việc, làm quen, nhóm chat công ty · *Kinh Thử Việc* |
| 2 | Ngũ Hành Sơn | Hắc Phong Quái | Bạch Long Mã | Để mai tính, động lực thoái hóa, sáng thứ Hai · *Kinh Để Mai* |
| 3 | Cao Trang | Trư Bát Giới | Trư Bát Giới | Ra mắt, xem mắt, bao giờ cưới · *Kinh Bao Giờ Cưới* |
| 4 | Lưu Sa Hà | Sa Tăng | Sa Tăng | Nhóm chat, đã xem không trả lời, mạng xã hội · *Kinh Đã Xem* |
| 5 | Hỏa Diệm Sơn | Ngưu Ma Vương | — | Deadline, sếp, họp hành, tăng ca · *Kinh Deadline* |
| 6 | Ba Tiêu Động | Thiết Phiến Công Chúa | — | Tết, họ hàng hỏi han, con nhà người ta · *Kinh Họ Hàng* |
| 7 | Bạch Cốt Động | Bạch Cốt Tinh | — | Giao tiếp giả trân, xã giao, sống ảo · *Kinh Giả Trân* |
| 8 | Tiểu Lôi Âm | Hoàng Mi Quái | — | Thầy chữa lành, khóa học làm giàu · *Kinh Chữa Lành* |
| 9 | Linh Sơn | Lục Nhĩ Mi Hầu | — | Tuổi băm, sức khỏe, nghĩ nhiều, làm người lớn · *Kinh Làm Người Lớn* |

**Quyển 2 · Hậu Thỉnh Kinh** (`lib/dictation-game/volume-2.ts`; địa danh và yêu quái lấy từ nguyên tác public domain, chọn theo tình tiết gốc khớp chủ đề). Cả bốn companion có mặt từ kiếp nạn 0.

| # | Chặng | Boss · danh hiệu | Chủ đề · trang kinh |
|---|---|---|---|
| 1 | Bình Đỉnh Sơn | Kim Giác & Ngân Giác · Hai Sếp Hồ Lô | Lên làm sếp: giao việc, nhắn “Em rảnh không?”, nhân viên Gen Z · *Kinh Làm Sếp* |
| 2 | Tỳ Bà Động | Bò Cạp Tinh · Nữ Chúa Bên Nội Bên Ngoại | Sau khi cưới: bên nội bên ngoại, bao giờ có tin vui, sổ tiền mừng · *Kinh Bên Nội Bên Ngoại* |
| 3 | Hỏa Vân Động | Hồng Hài Nhi · Tiểu Vương Tại Sao | Làm cha mẹ: con hỏi tại sao, nhóm chat phụ huynh, quỹ lớp · *Kinh Tại Sao* |
| 4 | Kim Đâu Động | Thanh Ngưu Tinh · Chủ Nợ Kim Cương Trác | Mua nhà, nợ ngân hàng, lãi thả nổi, trả góp · *Kinh Trả Góp* |
| 5 | Bàn Tơ Động | Nhện Tinh · Bà Hoàng Chia Sẻ | Bố mẹ lên mạng: tin giả, gọi video, ảnh chào buổi sáng · *Kinh Nguồn Đâu* |
| 6 | Ô Kê Quốc | Thanh Sư · Đức Vua Chưng Cất | AI vào công ty: chưng cất bản thân, làm nhanh gấp đôi, ai thật ai giả · *Kinh Chưng Cất* |
| 7 | Thiên Trúc Quốc | Ngọc Thố · Thỏ Hưu Non | Nghỉ việc, hưu non, thất nghiệp chữa lành, chuyển nghề làm nội dung · *Kinh Hưu Non* |
| 8 | Ba Nguyệt Động | Hoàng Bào Quái · Ông Hoàng Họp Lớp | Họp lớp 10 năm: khoe, so, mâm xoay · *Kinh Họp Lớp* |
| 9 | Thông Thiên Hà | Rùa Trắng · Cụ Rùa Hỏi Tuổi | Tuổi 40: khám tổng quát, kẹp giữa bố mẹ và con, bớt vội · *Kinh Bốn Mươi* |

Trang tổng kết Quyển 2 (`q2-final`, *Chân Kinh Đủ Chỉ Tiêu*) parody kiếp nạn thứ 81 có thật trong nguyên tác: sổ mới đủ 80 kiếp, chưa đủ 9×9, nên bổ sung một kiếp (cả phòng đi tất niên trên sông, thuyền chao, hồ sơ rơi xuống nước) và màn phong chức cuối truyện thành buổi xét thăng chức cuối năm. Boss Quyển 2 đều là nhân vật mới trong game, portrait vẽ mới (xem **Art và bản quyền**).

**Quyển 3 · Truyền Kinh** (`lib/dictation-game/volume-3.ts`, v1.35; địa danh và yêu quái lấy từ nguyên tác public domain, chọn theo tình tiết gốc khớp chủ đề; ba boss là nhóm — Tam Tiên, Tê Giác Tinh, Mộc Tiên Tứ Lão — nên danh hiệu và câu khiêu khích nói bằng một nhân vật đại diện). Bần tăng ở đây là chính người “bố mẹ dùng mạng” của Quyển 2. Cả bốn companion có mặt từ kiếp nạn 0.

| # | Chặng | Boss · danh hiệu | Chủ đề · trang kinh |
|---|---|---|---|
| 1 | Hoàng Phong Lĩnh | Hoàng Phong Quái · Gió Vàng Kính Lão | Dấu hiệu tuổi: mắt lão, chữ to, tóc bạc, con chê bố là đồ cổ · *Kinh Kính Lão* |
| 2 | Hoàng Hoa Quán | Bách Nhãn Ma Quân · Ông Bố Trăm Mắt | Bố lên mạng: “Bố đây.”, ảnh chào buổi sáng, hỏi AI cách nói chuyện với con · *Kinh Bố Đây* |
| 3 | Xa Trì Quốc | Tam Tiên Xa Trì · Tam Tiên Đoán Đề | Mùa thi: đứng cổng trường, đoán đề, đoán điểm chuẩn, chọn nguyện vọng · *Kinh Đoán Đề* |
| 4 | Ẩn Vụ Sơn | Kim Tiền Báo · Đại Vương Chuyển Khoản | Con vào đại học: ở trọ xa, xin tiền, nhà vắng · *Kinh Chuyển Khoản* |
| 5 | Tỳ Khưu Quốc | Bạch Lộc Tinh · Quốc Trượng Thần Dược | Khám sức khỏe, hội thảo tặng quà, “thần dược” giá cắt cổ (chỉ châm biếm lời chào hàng) · *Kinh Thần Dược* |
| 6 | Kim Bình Phủ | Tê Giác Tinh · Tam Tê Trưởng Đoàn | Tour trung niên: xe bốn lăm chỗ, karaoke, khăn choàng, điểm mua sắm · *Kinh Mời Đoàn Di Chuyển* |
| 7 | Bích Ba Đàm | Cửu Đầu Trùng · Phò Mã Chín Ý Kiến | Đám cưới con: hai họ, chín ý kiến, mã QR trên thiệp, sổ tiền mừng · *Kinh Hai Họ* |
| 8 | Sư Đà Lĩnh | Bạch Tượng · Đại Vương Vòi Quà | Trông cháu: cháu vòi, ông bà chiều, bố mẹ trẻ nuôi theo sách · *Kinh Trông Cháu* |
| 9 | Kinh Cức Lĩnh | Mộc Tiên Tứ Lão · Tứ Lão Rủ Rê | Về hưu: ngày đầu không ai giao việc, hội hưu trí, cờ, thơ, dân vũ · *Kinh Về Hưu* |

Trang tổng kết Quyển 3 (`q3-final`, *Chân Kinh Truyền Lại*) nhại hồi 100 của nguyên tác: cây ổi trước sân ngoảnh ra đường báo tụi nhỏ sắp về (cây ngoảnh hướng đông), và bần tăng vừa mở trang kinh đầu thì bị bé Mít kéo tay áo gọi ra sân chơi (Tam Tạng bị gọi đi giữa lúc giảng kinh); bé Mít phong “Ông giỏi nhất nhà”, còn ba cuốn sổ đem kê chân bàn ăn; Tâm pháp: cả đời gom ba cuốn sổ, không dạy được ai điều gì, được cái kê bàn rất vững. Boss Quyển 3 đều là nhân vật mới trong game, portrait vẽ mới (xem **Art và bản quyền**).

Bốn companion cosmetic (không đổi XP/HP/đòn/cách chấm): **Đường Tăng** có từ đầu, **Bạch Long Mã** gia nhập ngay khi hạ boss chặng 2 (kiếp nạn 18), **Trư Bát Giới** sau chặng 3 (kiếp nạn 27), **Sa Tăng** sau chặng 4 (kiếp nạn 36). Trư Bát Giới và Sa Tăng từng xuất hiện làm boss chặng trước khi đi cùng — “đánh xong mới được đi cùng”. Thứ tự chặng/boss là game remix, không phải biên niên sử; đừng “sửa” thành kể lại nguyên tác.

**Đồng hành ở Quyển 2.** Bốn companion đã gia nhập ở Quyển 1 đi cùng người chơi **từ kiếp nạn 0** của Quyển 2 (`joinsAfterChapter: 0`); Hành trình hiện họ là “đã đồng hành” kèm dòng giải thích rằng họ theo từ quyển trước và chỉ là nhịp truyện, không đổi cách chấm. Danh hiệu theo quyển: Đường Tăng là **Sư Phụ Kể Kinh** (Quyển 1) và **Sư Phụ Làm Sếp** (Quyển 2); Bạch Long Mã “Chiến Mã Chở Cả Nhà”; Trư Bát Giới và Sa Tăng giữ “Đồng Nghiệp Ham Vui” / “Đồng Nghiệp Trầm Tính”. Thẻ nhân vật chính của Hành trình ghi **Đại đồ đệ** (Tôn Ngộ Không), khớp luật người kể bên dưới.

**Đồng hành ở Quyển 3.** Cả bốn companion đi cùng **từ kiếp nạn 0** (`joinsAfterChapter: 0`, Hành trình hiện “đã đồng hành” như Quyển 2) với danh hiệu mới hợp tuổi: Đường Tăng là **Sư Phụ Lên Chức Ông** (đeo kính lão, nhờ con chỉnh cỡ chữ, rồi lên chức ông), Bạch Long Mã **Chiến Mã Chở Cháu** (gắn thêm ghế cho cháu), Trư Bát Giới **Chủ Quán Ham Vui** (mở quán cơm, sau quán có sân chơi), Sa Tăng **Bạn Già Trầm Tính** (xách đồ cho cả đoàn, giờ xách thêm túi bỉm). Vẫn chỉ là nhịp truyện, không đổi XP/HP/damage/cách chấm; thẻ nhân vật chính vẫn ghi **Đại đồ đệ**.

**XP, cấp, combo và trận đấu (luật 2026-12-24, chủ app chọn “A + B, C nhẹ”; thay luật counterattack/trừ XP cũ; phần “C nhẹ” là nhiệm vụ ngày, chủ app đã bỏ cùng ngày).**

- **XP chỉ tăng.** XP câu = `10 * (correct + near)`; **perfect** (mọi từ đúng, không near/missing/wrong/extras, không có từ đầu/cuối được tha) +**50**; hạ boss +**100**. Không còn phạt, counterattack, mất XP hay tụt cấp. Curve giữ nguyên: cấp `N` cần `100 + (N - 1) * 50` XP để lên `N + 1`, cap **99** (XP dư ở 99 bị bỏ). Accuracy = số từ tính đúng / `total`, gần đúng chỉ tính khi `correct * 2 >= total`; `total` không gồm từ không tính điểm, câu `total = 0` không được tính.
- **Combo** (`streak`): accuracy >= **0.8** +1; từ **0.5** tới dưới 0.8 giữ nguyên; dưới 0.5 về 0. `bestStreak` giữ max.
- **Kiếp 1–8 của chặng:** một câu, một tiểu yêu, **luôn đi tiếp**. Accuracy >= 0.5 thì tiểu yêu bị hạ, thấp hơn thì nó chạy mất (chỉ là chữ).
- **Kiếp 9 của chặng:** boss **400 HP**. Đòn = `max(20, round(100 * accuracy * (1 + 0.05 * min(combo, 10))))` (nhân tối đa 1,5; 2026-12-24: học viên 80% cần khoảng 4 câu mỗi boss, 50% khoảng 8), combo tính sau câu đó. HP giữ qua câu, video và lần mở lại. Boss còn sống thì `tribulation` đứng yên và không mở ngộ; boss gục thì `tribulation` tăng, ngộ và trang chặng mở. Không câu nào làm mất thứ đã có, nên ván mới luôn lấy đủ mọi trang.
- **Nộ 0–100:** mỗi câu `+round(15 * accuracy)`, perfect thêm +5. Người học chọn **một chiêu** trước khi kiểm tra (chọn lại để bỏ); nộ chỉ bị trừ khi câu đó được tính **và chiêu có tác dụng**: **Hộ Thể** (30) giữ combo lẽ ra bị về 0; **Hỏa Nhãn** (40) thẻ của câu này cao hơn một bậc; **Phân Thân** (60) đòn x2, chỉ với boss. Ba chip chiêu trong bảng trận đấu bật/tắt chiêu (xem **Bảng trận đấu**).
- **Thẻ:** mỗi ngộ là một thẻ **Thường** (mặc định, kể cả mọi ngộ mở trước đây), **Hiếm** (accuracy >= 0.8) hoặc **Cực phẩm** (perfect), không rút ngẫu nhiên. Câu được tính mà **không mở ngộ mới** (boss còn đứng, ván chơi lại, đã ở 81) và accuracy >= 0.8 thì nâng một thẻ đang giữ lên một bậc: bậc thấp nhất trước, rồi quyển đang chơi, rồi số nhỏ nhất.

**Ngộ, trang chân kinh và trang tổng kết.** Giọng nội dung: hài, châm biếm triết lý sống đời thường — công sở, họ hàng, giao tiếp, làm người lớn — bằng tiếng Việt tự nhiên, quen tai; được mượn thẳng câu cửa miệng/slang đang trend trên mạng (“+1 máy”, “thua đời 1:0”, “deadline dí”, “giả trân”, “chữa lành”, “hên lắm mới xui được vậy”…), kể cả từ mượn tiếng Anh đã thành văn nói (deadline, OT). Không IP có bản quyền, không người thật/thương hiệu, không chế giễu Phật giáo. **Luật giọng Tâm pháp và ngộ (owner 2026-12-24):** câu đùa mặt tỉnh, logic “sai sai mà đúng”; bài học để ngầm; không giảng đạo (“bần tăng ngộ ra…”, “không phải… mà là…”), không chen “Trong truyện…” (yêu quái vào thẳng tình huống); ngộ không bao giờ lộ trước câu đùa của trang cùng quyển (`volume.test.ts` chặn trùng 6 từ liên tiếp ở Quyển 2–3); chỉ vài trang kết ấm. **Running gag nối các trang:** chậu cây héo (Q1 chặng 1 → Q2 chặng 1 → Q3 chặng 9), câu hỏi tất niên của bác bảo vệ (Q1 chặng 1 → tổng kết Q2), ông ngân hàng (Q2 chặng 4 → tổng kết Q3), “Nguồn đâu?” (Q2 chặng 5 → Q3 chặng 4 và 5), hoa sen, file “final”. **Người kể** ở mọi quyển là **Đường Tăng**, xưng **“bần tăng”**; kiếp này sư phụ “tu ở công ty” nên có đời thường (xem mắt, cưới, con). Người chơi là **Tôn Ngộ Không** — đại đồ đệ hộ tống sư phụ; anh Bát ứng Trư Bát Giới, anh Tĩnh ứng Sa Tăng, chiếc xe máy ứng Bạch Long Mã; **sếp** là người khác, không phải Đường Tăng. Không viết người kể thành khỉ/Ngộ Không; Lục Nhĩ Mi Hầu (bản sao của Ngộ Không) chỉ xuất hiện làm boss người chơi đánh. Hai tầng thưởng:

- **Ngộ** — mỗi kiếp nạn đã tính mở đúng dòng của kiếp nạn đó trong **quyển đang chơi** (`ngo-1`…`ngo-81` ở Quyển 1, `q2-ngo-1`…`q2-ngo-81` ở Quyển 2, `q3-ngo-1`…`q3-ngo-81` ở Quyển 3; ở kiếp boss thì mở khi boss gục) và thêm id vào `journey.ngos` nếu chưa có. Nội dung deterministic theo index, 9 dòng/chặng, mỗi dòng **≤110 ký tự** (`DICTATION_GAME_NGO_MAX_LENGTH`, content test chặn dòng dài) và giọng đời thường, không modal: ngộ vừa mở hiện thành thẻ lật trong bảng trận đấu (xem **Bảng trận đấu**), và drawer Hành trình giữ nhật ký **Ngộ gần đây** (tối đa 4 dòng mới nhất) để xem lại.
- **Trang chân kinh** — chỉ mở khi **hạ boss chặng** của quyển đang chơi: `chapter-1`…`chapter-9` (Quyển 2: `q2-chapter-1`…`q2-chapter-9`; Quyển 3: `q3-chapter-1`…`q3-chapter-9`) vào `journey.scriptures`. Boss còn đứng thì chưa có trang. Mỗi trang (kể cả `final`) là **một truyện ngắn**: 4–6 đoạn cách nhau bằng dòng trống, 700–2.400 ký tự, người kể “bần tăng” với dàn nhân vật lặp lại (anh Bát ham vui, anh Tĩnh trầm tính, sếp, mẹ, dì Ba), kết bằng một dòng **Tâm pháp** (`moral`, ≤140 ký tự) hiện trong khung riêng dưới truyện; `validateDictationGameContent` chặn truyện sai khuôn. Trang `final` gọi lại “kinh không chữ”: chữ đã nằm trên 81 kiếp nạn. Trang tự lưu trước khi mở; nó hiện **toàn màn hình** (**Hạ boss!** + chân dung boss + trang + `+X XP · Combo ×n`), chạm bất kỳ đâu ngoài nút, nút **Đóng** hoặc Escape đều đóng và không mất trang. Mobile dùng cùng trang này (Back của Android cũng đóng).
- **Trang tổng kết** `final` (`q2-final` ở Quyển 2, `q3-final` ở Quyển 3) — mở khi boss kiếp nạn 81 gục, **bất kể** còn thiếu trang nào (profile cũ, lệnh ẩn): nếu đủ 9 trang chặng **của quyển đó** là bản **đầy đủ**, nếu thiếu là bản **còn thiếu N trang** kèm danh sách chặng thiếu (tên chặng lấy từ chính quyển). Check lại/prestige không mở lại trang đã có (id đã lưu không bật dialog); thứ tự mở đầu tiên được giữ. Ở ván chơi lại, id của quyển cuối còn thiếu vẫn mở như trên, nên bản “còn thiếu” có thể thành “đầy đủ” khi nhặt nốt trang.

**Luật nội dung Quyển 3 (v1.35).** Ngoài giọng chung ở trên, Quyển 3 chốt thêm: (1) **không ai trong nhà qua đời** — người già yếu đi nhưng luôn ấm áp (mẹ ngoài chín mươi vẫn ra cổng đợi con cháu về Tết); (2) **không tên app hay thương hiệu, kể cả trong slang** (chỉ dùng từ chung như “mã QR”, “story”, AI, hay câu trend như “6-7”, “aura”); (3) **không lời khuyên y tế** — chặng 5 chỉ châm biếm lời chào hàng “thần dược”, không bàn thuốc hay bệnh; (4) **không dùng chi tiết nguyên tác tàn nhẫn hoặc chống Phật giáo**, chỉ mượn địa danh/yêu quái làm gợi ý nhẹ; (5) **con dâu (Na) và cháu (bé Mít) luôn đáng mến**, câu đùa rơi vào ông bà (bần tăng), không vào hai người; (6) người kể vẫn là **bần tăng** — chỗ người kể tự gọi mình là “ông” phải viết “bần tăng”, còn lời thoại của cháu như “Ông ơi” thì giữ; dàn nhân vật nối Quyển 1–2 (cu Bo, vợ, mẹ, anh Bát, anh Tĩnh, sếp cũ, em Vy, dì Ba) cộng Na và bé Mít. `volume-3.test.ts` chặn người kể xưng “tôi” ngoài ngoặc kép, từ khoá qua đời/lời khuyên y tế/thương hiệu/IP cấm trong mọi chuỗi, và truyện sai khuôn.

**Id có tiền tố quyển.** Id Quyển 1 giữ nguyên để profile cũ không cần migrate: `ngo-1`…`ngo-81`, `chapter-1`…`chapter-9`, `final`. Quyển N ≥ 2 thêm tiền tố `qN-` (Quyển 2: `q2-ngo-N`, `q2-chapter-N`, `q2-final`; Quyển 3: `q3-ngo-N`, `q3-chapter-N`, `q3-final`; Quyển 4 chưa có nên `q4-…` bị từ chối), còn boss id là `boss-…` và phải unique giữa mọi quyển nên một id đủ để suy ra quyển. Kiểu id ngộ/trang là hợp của id Quyển 1 và id có tiền tố; **guard thật là tập id của các quyển đã ship** (ở storage và ở resolver). Schema `game:dictation` giữ **`version: 1` và strict**: nhận đúng id của các quyển đã ship, cap **30 trang / 243 ngộ** suy ra từ số quyển của manifest (`DICTATION_GAME_VOLUME_COUNT`, test pin bằng `DICTATION_GAME_VOLUMES.length`), vẫn bắt unique và vẫn từ chối `q4-…`; shape đầy đủ, rủi ro hạ về bản cũ (bản cũ coi record là hỏng, xoá key và bắt đầu hành trình mới) và việc thêm quyển chỉ là thêm data nằm ở §9. **Rủi ro hạ phiên bản (lặp lại ở v1.35):** bản không biết `q3-` (mọi bản trước v1.35) coi id `q3-…` là id lạ, nên profile đã có Quyển 3 bị coi là hỏng — bản cũ drop record, xoá key `game:dictation` và bắt đầu hành trình mới (mất cả cấp/XP/chuỗi lẫn id Quyển 1–2). Không migrate, không đổi version; chấp nhận vì extension tự cập nhật.

**Tàng Kinh Các.** Là **một trang riêng**, không chỉ tab phụ trong drawer. Mở từ ba nơi: icon sách trên HUD, nút trong **Hành trình**, và dòng **Tàng Kinh Các** trong **Cài đặt → Thiết lập chung** (dòng chỉ hiện khi profile đã có ít nhất một trang/ngộ ở **bất kỳ quyển nào đã ship**; tóm tắt của dòng đếm mọi quyển, ví dụ `x/27 trang · y/243 ngộ`, kể cả khi quyển sau còn khoá — chỉ là con số, không lộ chữ). Cả hai tab mở đầu bằng **bộ chọn quyển** (`ScriptureVolumeSelector`, ToggleGroup tên truy cập “Chọn quyển”, mỗi mục `flex-1 min-w-0` để vừa 320px; phím trái/phải di chuyển, Space chọn). Mặc định mở **quyển đang chơi**; lựa chọn của người học giữ tới khi đóng Tàng Kinh Các. Phần còn lại của tab mô tả đúng quyển đang chọn:

- **Quyển chưa mở** là quyển mà run chưa tới (`runs` chưa đạt) **và** profile không giữ id nào của nó (Quyển 2 và Quyển 3 trên profile mới chưa Thỉnh Kinh). Quyển ấy vẫn chọn được nhưng chỉ hiện gợi ý **“Thỉnh Kinh để mở Quyển N”** (N là số quyển đang khoá; cùng một câu cho Quyển 2 và Quyển 3, kể cả khi Quyển 3 còn cách hai lần Thỉnh Kinh): không card, không dòng ngộ, không tiêu đề, không counter — view model trả danh sách rỗng, nên chữ không thể lên màn hình. Một quyển được mở khi run đã tới nó **hoặc** profile đang giữ bất kỳ id nào của nó (chỉ id đã kiếm được hoặc id debug mới nằm được trong storage), nên sau `RIFFECHO_PERFECT` trên profile mới cả Quyển 2 và Quyển 3 đọc/chia sẻ được dù `runs = 0`; quyển ấy không phải quyển đang chơi nên không highlight chặng hiện tại.
- **Trang kinh** — 9 trang chặng + trang tổng kết của quyển đang chọn, tiến độ riêng theo quyển `x/9 trang`; trang chưa mở là silhouette + “Hạ boss chặng X để nhận”; trang đã mở bấm để đọc. Quyển đã mở nhưng chưa có trang nào: ở **quyển đang chơi** hiện “Chưa có trang kinh nào. Hạ boss đầu tiên để mở.” kèm nút **Quay lại luyện**; ở quyển đã mở khác (ví dụ người chơi Quyển 2 chưa có trang Quyển 1) chỉ hiện dòng trung tính “Quyển này chưa mở trang kinh nào.” không CTA và không khẳng định chơi lại không mở gì (chơi lại quyển cuối vẫn mở id còn thiếu).
- **Ngộ** (2026-12-24, bộ sưu tập thẻ; chung hai app trong `components/game/NgoCardGrid.tsx`) — 81 thẻ của quyển đang chọn theo 9 chặng, tiến độ riêng `y/81 ngộ`. Đầu mỗi chặng **Chặng N · tên · n/9** là nút mở/thu; mặc định mở chặng đang đi và chặng đã có thẻ (quyển chưa có gì thì mở chặng 1), chặng thu không dựng thẻ. Lưới ba cột ở 320px. Thẻ đã mở mang khung và màu của bậc, `#N`, dấu **○ / ◇ / ☆**, tối đa bốn dòng đầu và tên bậc (nhận ra bậc không cần màu); chạm mở thẻ lớn của bảng trận đấu (huy chương, toàn bộ dòng, **Chia sẻ**, **Đóng**). Thẻ chưa mở úp mặt, chỉ còn số (không render chữ); trình đọc màn hình nghe lý do: quyển đang chơi “qua kiếp nạn N của quyển này để nhận”, quyển đã qua “quyển này đã qua, không nhận được nữa”, quyển chưa tới “chưa tới quyển này”. Quyển đang chơi chưa có thẻ nào hiện một dòng mời lật thẻ đầu tiên. Bậc đọc từ `game:play` (thiếu hoặc hỏng = Thường). Chỉ quyển đang chơi highlight chặng hiện tại.

Reader chỉ duyệt các trang **đã mở** của các quyển đã mở, theo thứ tự **quyển → chặng 1…9 → tổng kết** của từng quyển (thứ tự canonical, không theo thứ tự đã mở; trang chưa mở của bất kỳ quyển nào, kể cả quyển còn khoá, không bao giờ vào reader); có **Trang trước/Trang sau**, phím trái/phải, focus trap, Escape và trả focus về nơi mở; layout full-height sheet ở panel hẹp, dialog ở panel rộng. Phím trái/phải dùng listener **capture-phase** trên `document` vì popup Dialog/Drawer của Base UI chặn lan phím mũi tên lên document; vì capture thấy phím trước control đang focus, listener **nhường** khi target là input/textarea/select/contenteditable, hoặc có role `tab`/`slider`/`spinbutton` (`features/dictation-game/keys.ts`; chỉ các control với tới được khi reader modal đang mở — bộ chọn quyển nằm sau modal nên không cần). Trang kinh hiển thị stamp **có tên quyển** ở mọi quyển: “Quyển 1 · Chặng 1 · …”, “Quyển 2 · Chặng 1 · Bình Đỉnh Sơn”, “Quyển 3 · Chặng 1 · Hoàng Phong Lĩnh”, “Quyển 3 · Tổng kết · 81 kiếp nạn”, và bộ đếm của trang tổng kết ghi quyển (“Tàng Kinh Các · Quyển 3 · 3/9 trang chặng”). Toàn bộ **read-only**: không cộng XP, không sửa nội dung, không đụng phiên Nghe chép. Tàng Kinh Các mở được **cả khi game tắt** vì nó đọc profile trực tiếp, không cần `useDictationGame`, và vẫn đọc được cả ba quyển.

**Hành trình.** Drawer từ HUD của **quyển đang chơi** (nhãn ván “Ván N · Quyển M”, bản đồ có tên truy cập “Bản đồ 9 chặng · Quyển M”): bản đồ 9 chặng theo thứ tự với boss/danh hiệu, trạng thái **đã qua** (có trang), **đã qua, chưa mở trang** (đã qua kiếp nạn 9 của chặng nhưng thiếu trang — chỉ gặp ở profile cũ hoặc sau lệnh ẩn), **đang ở**, **sắp tới**; bốn companion với beat/trạng thái gia nhập; stats cấp/XP/chuỗi và **thẻ của quyển đang chơi** (2026-12-24, thay số ngộ trơn: “Thẻ Quyển 2” `y/81`, rồi ba ô **○ Thường n / ◇ Hiếm n / ☆ Cực phẩm n** mang khung của bậc; chung hai app, `components/game/TierCounts.tsx`); mục **Ngộ gần đây** liệt kê tối đa 4 dòng ngộ mới nhất của **bất kỳ quyển nào** (mới nhất trước, mỗi dòng ghi quyển, id lạ bị bỏ qua) làm nhật ký sau mỗi check. Nút mở Tàng Kinh Các đóng drawer trước để chỉ một modal surface. Ở 81 drawer hiện card **Thỉnh Kinh**; **Xoá hành trình** nằm trong drawer với xác nhận.

**Quyển trên màn hình.** HUD hàng chặng hai dòng (nhãn nhỏ “QUYỂN 2 · CHẶNG 1” trên tên chặng; dòng đầy đủ “Quyển 2 · Chặng 1 · Bình Đỉnh Sơn” có ở tooltip và text cho trình đọc màn hình), banner chặng 1.5s cũng hai dòng, boss intro có nhãn “Boss · Quyển 2 · Chặng 1”; banner chặng còn bật khi quyển đổi (Thỉnh Kinh, `RIFFECHO_QUYEN`) dù số chặng không đổi. Tất cả hiển thị Quyển 1 giống Quyển 2 và Quyển 3, không ẩn nhãn.

**Thỉnh Kinh và Xoá hành trình.** **Thỉnh Kinh** chỉ khả dụng khi `tribulation >= 81`: đưa `tribulation` về 0, `runs + 1` (mở quyển kế, hoặc chơi lại quyển cuối), giữ nguyên level/XP/streak/bestStreak/totalSentences/totalPerfect/`scriptures`/`ngos` của **mọi quyển** và nộ/bậc thẻ, chỉ xoá `bossDamage`; counted set của **game hook** trong phiên panel **vẫn giữ**, nên câu đã tính không trả thưởng lại trong ván mới. Card Thỉnh Kinh xuất hiện ở cả drawer lẫn dialog trang tổng kết, có eyebrow “Thỉnh Kinh · Quyển M”; **số ván** là `completedRun = runs + 1` (ván vừa xong) và `nextRun = runs + 2` (ván sắp bắt đầu) — trước #144 card lệch một ván (lần đầu ghi “Ván 0 xong”); dòng kế nói ván sau mở quyển nào (“Ván 2 mở Quyển 2 · Hậu Thỉnh Kinh — chặng, boss và dòng ngộ mới.” ở cuối Quyển 1; “Ván 3 mở Quyển 3 · Truyền Kinh — chặng, boss và dòng ngộ mới.” ở cuối Quyển 2) hoặc, ở quyển cuối (Quyển 3), “Ván 4 chơi lại Quyển 3; trang hay ngộ còn thiếu vẫn mở tiếp. Bần tăng đang chép quyển sau.”; thẻ tổng kết đếm trang/ngộ trên **mọi quyển** (ví dụ `3/27 trang · 4/243 ngộ`) và dòng còn thiếu ghi quyển (“Quyển 2 còn thiếu …”). **Xoá hành trình** thay cả `game:dictation` lẫn `game:play` bằng default, xoá counted set + thao tác đang chờ ghi; **không** đụng phiên Nghe chép, draft, kết quả, video progress, translation hay lookup. Vì game hook là chủ sở hữu dedupe duy nhất, check lại sau reset thật sự trả thưởng lại.

**Share PNG local.** Từ reader hoặc thẻ lớn của một ngộ đã mở, nút **Chia sẻ** render **1080×1350** (dọc) trên canvas local rồi tải PNG (`toBlob` → object URL → `<a download>` → revoke). Tên file: Quyển 1 `riffecho-chang-N.png`, `riffecho-ngo-N.png`, `riffecho-tong-ket.png`; Quyển N ≥ 2 thêm tiền tố id để không ghi đè ảnh đã tải: Quyển 2 `riffecho-q2-chang-N.png`, `riffecho-q2-ngo-N.png`, `riffecho-q2-tong-ket.png`; Quyển 3 `riffecho-q3-chang-N.png`, `riffecho-q3-ngo-N.png`, `riffecho-q3-tong-ket.png`. Card gồm stamp chặng/kiếp nạn (Quyển 2 và 3 thêm tên quyển: “Quyển 2 · Chặng 1 · …”, “Quyển 3 · Tổng kết · …”, “Ngộ #N · Chặng M” có tiền tố quyển; stamp và tên file Quyển 1 **không đổi** để ảnh share cũ giữ nguyên), tiêu đề, nội dung (trang kinh dùng dòng **Tâm pháp** vì cả truyện không vừa khung; ngộ dùng nguyên dòng), dòng đầy đủ/thiếu của trang tổng kết, và brand **RiffEcho · Nghe chép**; palette lấy token skin hiện tại với fallback ấm. Không URL, không tên video/kênh, không dữ liệu cá nhân, không server/permission; dòng ngộ chưa mở không thể thành card/vào canvas. Đây là ảnh tĩnh nên reduced motion không có gì để tắt. Một đường vẽ canvas cho cả hai app (`components/game/share-canvas.ts`); app chỉ khác cách xuất PNG. **Ảnh ngộ mang bậc thẻ** (2026-12-24): Thường khung mảnh mờ; Hiếm nền `accent` 25% và khung mực đậm; Cực phẩm nền `secondary` 30% và khung đôi; phía trên chân ảnh là huy chương **○ / ◇ / ☆** kèm chữ **Thẻ {bậc}** (Tạp chí không có vàng nên huy chương Cực phẩm là mực). Ảnh trang chân kinh và tổng kết giữ nguyên, tên file không đổi.

**Lưu trữ và Cài đặt.** Profile là hai key toàn cục `game:dictation` + `game:play` (shape ở §9), validate zod strict ở biên storage; record hỏng bị drop và lần đọc sau trả `null` (shape orb v1.31 chưa từng ship cũng bị loại, không migrate). `Settings.dictationGame` mặc định **bật**, có trong tab **Thiết lập chung** dùng chung panel/popup: tắt thì ẩn HUD, dừng tính câu nhưng **không xoá** dữ liệu; dòng Tàng Kinh Các read-only vẫn mở được. Không có game state per-video, không thêm field vào `Progress`/`VideoRecord`, không đụng draft/kết quả Nghe chép.

**Lệnh hành trình ẩn (v1.32.1; `RIFFECHO_QUYEN` v1.34).** Không có ô mã trong Cài đặt. Bốn phrase nằm trong `lib/dictation.ts` (`DICTATION_BYPASS_PHRASE`, `DICTATION_UNLOCK_PHRASE`, `DICTATION_BOSS_PHRASE`, `DICTATION_VOLUME_PHRASE`), được trim/case-insensitive, nhận space/hyphen thay `_` và gộp `_` lặp; **không nhận** biến thể có `!`. `useDictation` gắn `bypass: 'sentence' | 'unlock' | 'boss' | 'volume' | null` vào `DictationCheckedEvent`. Luyện **Kiểm tra** luôn gửi `bypass: null`, nên lệnh chỉ chạy được từ Nghe chép.
- `RIFFECHO`: perfect check bình thường; game tính XP/streak/dedupe như mọi check.
- `RIFFECHO_PERFECT`: command-only. command đặt `tribulation = 81` và ghi **đủ mọi quyển đã ship** — 30 id `scriptures` (mỗi quyển `chapter-1`…`chapter-9` + `final`, Quyển 2 và 3 có tiền tố `q2-` / `q3-`) và 243 id `ngos` — theo thứ tự canonical, ngộ mới ở bậc Thường, không cộng XP/ngộ cho câu kích hoạt. Quyển đang chơi không đổi (vẫn từ `runs`), nên QA Tàng Kinh Các/reader/share Quyển 2 và Quyển 3 không cần chơi nhiều vòng.
- `RIFFECHO_BOSS`: command-only. Đặt `tribulation` ngay trước boss kế tiếp **của quyển đang chơi** (8, 17 … 80); ở 81 giữ nguyên; không mở các trang/ngộ đã bỏ qua; boss về đủ HP.
- `RIFFECHO_QUYEN`: command-only, nhảy tới **đầu quyển kế**: cùng patch với Thỉnh Kinh nhưng không cần đạt 81 — `runs + 1`, `tribulation = 0`, giữ level/XP/streak/bestStreak/totals và mọi id đã mở, boss về đủ HP; không cộng XP/ngộ cho câu kích hoạt. Ở **quyển cuối** nó vẫn cộng một run (ván sau chơi lại quyển đó). Lần áp đầu phân giải một **target run tuyệt đối** rồi ghim lại (`applyDictationGameCommand`), nên ghi lại sau một lần ghi lỗi không nhảy thêm một quyển.
Cả ba lệnh giữ level/XP/streak/bestStreak/totalSentences/totalPerfect và counted set của phiên (`RIFFECHO_PERFECT`/`RIFFECHO_BOSS` cũng giữ `runs`; `RIFFECHO_QUYEN` chủ động cộng `runs`), và mỗi lệnh đọc lại storage trước khi áp nên một lần đọc chậm không ghi đè được lệnh. Bốn luồng của `RIFFECHO_QUYEN` đều phải đúng: **live**; **đang tải** (hai lệnh liên tiếp cho `runs + 2`); **game tắt** (vẫn đọc/ghi profile đã lưu, vì Tàng Kinh Các đọc được khi game tắt); **game tắt rồi bật lại**. Khi game tắt, check thường (kể cả `RIFFECHO`) không đụng profile. Popup không có Nghe chép nên không thể kích hoạt. Không thêm permission, host hay outbound path.

**Seam và chống cộng trùng.** `useDictation` nhận callback optional `onChecked`, gọi **sau** khi một check thành công (listener chạy cuối, không thể làm hỏng check/playback), mang `videoId`, `segment`, `DictationResult` và hành động `bypass` (`sentence` / `unlock` / `boss` / `volume` / null); nó không giữ hay gửi cờ dedupe. Reveal, skip, check rỗng và check trên câu đã reveal không gọi. `lib/dictation-game/store.ts` (dùng chung extension và mobile, hai hook chỉ bọc React) là **chủ sở hữu duy nhất** của dedupe, chiêu đang chọn và mọi ghi, theo key `videoId|segmentId` (video null dùng key no-video) trong **phiên panel**: Thử lại/restart/check lại cùng câu vẫn hiện diff nhưng không cộng XP/kiếp nạn lần hai; **Thỉnh Kinh giữ** counted set, **Xoá hành trình xoá** set nên check lại sau reset trả thưởng lại. Mỗi thay đổi là một thao tác áp lên bản vừa đọc trong `updateDictationGame` (§9): đọc lỗi thì không ghi gì (không bao giờ ghi default đè hành trình), ghi lỗi thì thao tác nằm chờ và chạy lại cùng lần ghi sau, HUD vẫn hiện phần vừa đạt (trang chân kinh đã đóng không bật lại khi thao tác chạy lại). Riêng **Xoá hành trình** và **Thỉnh Kinh** ghi lỗi thì bỏ hẳn, không chạy lại (người học đã được báo lỗi). Web Lock bị từ chối (iframe in-page khi chặn cookie bên thứ ba) thì vẫn ghi, chỉ xếp hàng trong trang đó. Hai panel đếm riêng counted set của mình.

**Hidden Nghe chép phrases.** `lib/dictation.ts` owns `DICTATION_BYPASS_PHRASE = 'RIFFECHO'`, `DICTATION_UNLOCK_PHRASE = 'RIFFECHO_PERFECT'`, `DICTATION_BOSS_PHRASE = 'RIFFECHO_BOSS'`, `DICTATION_VOLUME_PHRASE = 'RIFFECHO_QUYEN'` and `dictationBypassAction` (actions `sentence` / `unlock` / `boss` / `volume`). Normalization: trim, uppercase, runs of spaces/hyphens → `_`, collapse repeated `_`. **No `!` variant is accepted.** All four are diffed with the **original text**, so they always produce a perfect dictation result; a revealed answer stays locked (check returns the session unchanged). `RIFFECHO` counts as a normal perfect check for the game; the three commands do **not** add XP/ngộ for that sentence. No code UI; the phrases are discoverable only from source. This is an implementation/testing fact, not an outbound path.

**Bảng trận đấu (2026-12-24, ticket giao diện của luật trên; dùng chung extension và mobile trong `components/game/`).** Một panel: chân dung Tề Thiên bên trái (huy hiệu **số cấp** ở góc dưới, huy hiệu chiêu ở góc trên, cả hai treo mép ngoài để không che mặt và không chạm tên địch; trình đọc màn hình vẫn nghe **Cấp N**), địch bên phải; giữa là tên địch (boss thêm vương miện), thanh máu kèm số (boss `máu/400`, tiểu yêu `Kiếp n/9`, ở 81 là `81/81` tại Linh Sơn), **Combo ×n** và thanh **Nộ** (thanh Nộ và thanh đường tới Linh Sơn tô màu mực `foreground`: tương phản với rãnh ≥3:1 ở cả năm skin, sáng và tối); dưới là ba chip chiêu có tên, giá và trạng thái không chỉ bằng màu (**đang bật**: nền đặc + dấu tích + “Đang bật · giá”; **bấm được**: viền liền; **chưa bấm được**: viền đứt + ổ khoá + “Cần N nộ” hoặc “Chỉ boss · 60”). Chữ nhỏ nhất 11px, chip cao 44px. Sau khi kiểm tra, cùng ô chip lần lượt hiện: các ô từ rơi xuống (**Trúng r/t từ**, không quá 900ms), con dấu sát thương `−N` / **Hạ!** / **Chạy!**, thanh máu tụt, combo nảy; rồi thẻ ngộ lật ra với tên bậc và dấu (**○ Thường / ◇ Hiếm / ☆ Cực phẩm**) và 2 dòng chữ, chạm để mở lớn (thẻ lớn giữ nguyên khung và màu của bậc trên nền đặc, thêm một huy chương mang dấu của bậc; Tạp chí không có vàng nên huy chương Cực phẩm là mực; chữ trên nền của bậc đạt ≥4.5:1 ở cả năm skin, sáng và tối); không có thẻ thì hiện một dòng ghi chú kết quả. Kết quả chỉ ở đúng câu vừa kiểm tra; sang câu khác là về địch kế. Kết quả mang theo tên câu đã kiểm tra (video, câu, chế độ — chung hai app, 2026-12-24), nên kết quả ghi xong muộn không nhảy sang câu kế. Lên cấp thì chữ **+N XP** của lượt đó thành **Lên cấp N** (cấp trên chân dung vẫn chỉ là số; lượt ấy bỏ thanh Nộ, giữ chữ **Nộ n**, để hàng vừa 320px). **Trang hạ boss** (2026-12-24, chung hai app) chỉ mở sau khi đòn đánh chạy xong (900ms; reduced motion thì mở ngay) để người học thấy cú kết liễu; rời câu trong lúc chờ (Câu sau/trước, Bỏ qua, hàng đợi, đổi chế độ) thì mở ngay lúc đó, đúng một lần, và không bao giờ mở đè lên bản đang ghi. Trang đưa focus vào tiêu đề (Tab, Enter, PageDown ở trong trang; đóng thì focus trả về chỗ cũ), boss trên trang là boss đã gục (xám, con dấu **Hạ!**, kể cả trang tổng kết). Chạm bất kỳ để đóng, nhưng bỏ qua chạm trong 400ms đầu và cú click kết thúc một lần bôi đen chữ; trong 400ms đó **Đóng** cũng bỏ qua cú bấm bằng chuột/ngón tay, còn Enter/Space trên **Đóng**, Escape và Back Android không bao giờ bị chặn. Panel cao cố định trong mọi trạng thái (mobile gồm hàng tiến độ: 111px Comic, 109px bốn skin kia trừ Băng từ 112px, thu gọn 37–40px; extension 128/126px gồm hàng chặng), không modal, không chặn **Câu sau**. Trên mobile, khi ô gõ đang focus hoặc đang ghi âm, panel thu còn một hàng ≤40px (địch, thanh máu, số, chiêu đang bật, combo). Extension giữ hàng chặng hai dòng với nút Tàng Kinh Các và **Hành trình** phía trên, và banner chặng/boss phủ lên hàng đấu. Panel bỏ cấp/XP tích luỹ, dòng thưởng cũ và chân dung đồng hành (vẫn xem trong Hành trình). Game tắt thì không vẽ gì.

**Animation, accessibility và reduced motion.** Bảng trận đấu là panel comic trong skin đang dùng; chapter banner **1.5s** (“Chặng 2 · Ngũ Hành Sơn”), boss intro **1.2s** (tên/danh hiệu/taunt) ở extension; đòn đánh gói trong **900ms** (từ rơi, Tề Thiên lao tới vung gậy, địch rung, máu tụt, combo nảy) rồi thẻ lật; chỉ CSS transform/opacity, không vòng rAF, không canvas (canvas chỉ cho share). `prefers-reduced-motion: reduce` hiện thẳng trạng thái cuối. Hình, ô từ và thanh Nộ là `aria-hidden`, thanh máu (hay đường tới Linh Sơn) là `role="img"` có nhãn đọc số; tên/số/Cấp/XP/Nộ là text thật; **một** vùng `role="status"` đọc đúng một câu cho mỗi lần kiểm tra (trúng bao nhiêu từ, địch ra sao, trang/thẻ mới, chiêu, XP, lên cấp); chip dùng `aria-pressed`; dialog thẻ/trang/reader/drawer dùng focus trap, Escape, trả focus; không truyền đạt thông tin chỉ bằng màu hay chuyển động; mượt ở panel **320px**.

**Art và bản quyền.** Tên, quan hệ và đặc điểm kinh điển của Tây Du Ký là **public domain** và được dùng. Mọi portrait/stage là **art vector gốc vẽ trong repo** (registry **34 khoá**: Tề Thiên, 9 boss Quyển 1 — Trư Bát Giới và Sa Tăng dùng lại portrait boss khi thành companion, 9 boss Quyển 2 mới, 9 boss Quyển 3 mới, 2 companion riêng, 3 tiểu yêu + 1 fallback), dựa trên mô tả kinh điển + ngôn ngữ mực/giấy/vàng của app; có thể gợi archetype nhưng nét/pose/palette là gốc. 9 portrait Quyển 2 dùng lại hệ bust/frame chung: Kim Giác & Ngân Giác là **một portrait đôi** (hai đầu trong một khung), Thanh Ngưu Tinh và Hoàng Bào Quái dùng lại family bull/demon, còn Bò Cạp, Hồng Hài Nhi, Nhện, Thanh Sư, Ngọc Thố, Rùa Trắng thêm family/accent/detail mới; mọi màu là `var(--token)` nên theo năm skin sáng/tối, SVG `aria-hidden`, không animation mới (nên reduced motion không cần xử lý thêm); **9 portrait Quyển 3** (`hoang-phong-quai`, `bach-nhan-ma-quan`, `tam-tien-xa-tri`, `kim-tien-bao`, `bach-loc-tinh`, `te-giac-tinh`, `cuu-dau-trung`, `bach-tuong`, `moc-tien-tu-lao`) cũng nằm trong cùng registry với family mới (chồn, rết, mèo lớn dùng chung cho hổ và báo, hươu, tê giác, chim, voi, thông), accent mới (điện thoại xa, ô, tờ tiền, hộp quà, cờ, kẹo, chén trà) và detail mới (kính lão, mắt, búi tóc, tiền xu, mũ quan, khăn choàng, hoa cài áo, vỏ cây); boss nhóm (Tam Tiên, Tê Giác Tinh, Tứ Lão) vẽ **một nhân vật đại diện**, không vẽ cả nhóm; entity `boss-…` map sang khoá portrait như cũ và id lạ vẫn rơi về fallback. **Không** trace/copy tạo hình adaptation: phim 1986, phim 1961, Dragon Ball, Doraemon hay anime/game khác; không áo cam/kanji/tóc Super Saiyan, không 7 ngọc. Miễn phí/phi thương mại **không** miễn trừ bản quyền/thương hiệu; muốn dùng đúng tạo hình của một bộ phim cụ thể phải có license. Không AI-generated art nguồn gốc không rõ. Giọng và khuôn nội dung kinh/ngộ theo mục **Ngộ, trang chân kinh và trang tổng kết** ở trên (truyện ngắn + Tâm pháp, slang trend được phép); ở đây chỉ thêm: không giễu Phật/kinh, không toxic hay chê ngoại hình người khác (câu hỏi kiểu họ hàng nhắm vào chính người kể là trope Tết, được phép), không lời khuyên y tế. `DICTATION_GAME_BANNED_TERMS` + content test chặn Dragon Ball/Goku/Saiyan/Doraemon/ngọc rồng/orb trong mọi trang/ngộ và mọi chuỗi chặng/boss/companion/tiểu yêu.

**Ngoài phạm vi.** Quyển 4 trở đi — **quyển sau chỉ là data + art**: thêm bằng một entry data (`volume-4.ts` + id `q4-…` + portrait boss) đăng ký vào `DICTATION_GAME_VOLUMES` và tăng `DICTATION_GAME_VOLUME_COUNT`, không sửa engine/UI/storage logic (v1.35 đã chứng minh cách này với Quyển 3), không làm trong v1.35; sửa nội dung Quyển 1–2; đổi hình dạng Tôn Ngộ Không theo quyển; tiểu yêu riêng theo quyển; quyển được chọn tay để chơi (quyển đang chơi chỉ suy ra từ `runs`, ngoài lệnh ẩn); PvP/ghost duel, account/server/matchmaking/leaderboard; sound effect/nhạc/voice/audio asset; nội dung kinh do AI sinh; bất kỳ outbound request mới; Dragon Ball/Doraemon/IP có bản quyền, 7 ngọc, thiết kế giống Goku; game layer cho Xem; profile/journey per-video; visual novel/cutscene đầy đủ; replay chặng ngoài thứ tự; migrate nhánh v1.31 đã bỏ; localization ngoài tiếng Việt; share qua server/URL; tìm kiếm/lọc nâng cao trong Tàng Kinh Các; store assets/submission trong slice này.

**Code và test.** `lib/dictation-game/` gồm `profile.ts` (curve/XP/combo/nộ/boss/thẻ/journey/ngộ/scripture/prestige/reset; đọc quyển từ `runs`), `play.ts` (hằng và kiểu của `game:play`: nộ, chiêu, bậc thẻ; không chứa chữ truyện), `cadence.ts` (hằng 81/9/9, chặng/boss theo kiếp nạn), `journey.ts` (chapter/foe/companion/validation theo quyển), `data.ts` (Quyển 1: 9 chặng/boss/companion + 3 minion dùng chung + player), `content.ts` (Quyển 1: 81 ngộ + 9 trang + final + banned-term/structural guard + tiền tố id), `volume.ts` (kiểu quyển, `DICTATION_GAME_VOLUMES`, quyển theo `runs`, id canonical, resolver id→quyển, `validateDictationGameVolumes`), `volume-2.ts` / `volume-3.ts` (data Quyển 2 / Quyển 3), `manifest.ts` (id/số quyển không chứa chữ truyện, `lib/storage.ts` chỉ import file này), `battle.ts` (đòn boss và kết cục trận), `store.ts` (dedupe/chiêu/ghi/đồng bộ, dùng chung extension và mobile), `unlock.ts` (patch thuần cho lệnh ẩn: mở toàn bộ collection của mọi quyển, nhảy tới trước boss kế tiếp, sang đầu quyển kế, kích hoạt bởi `RIFFECHO_PERFECT` / `RIFFECHO_BOSS` / `RIFFECHO_QUYEN`, cùng `applyDictationGameCommand`); `features/dictation-game/` gồm hook `useDictationGame` (bọc React quanh store), các hook banner/share/preference/library và view model thuần `rules/story/journey/library/share/share-canvas/copy/art/keys` + component HUD/StoryBanner/BossPage/JourneyDrawer/ScriptureLibrary/ScriptureVolumeSelector/ScriptureReader/PrestigeCard/Portrait + CSS banner/drawer/dialog; `components/game/` (dùng chung hai app) gồm `BattlePanel`, `BattleDialogs` (thẻ lớn, trang boss), view model thuần `battle-view.ts`, nhịp 900ms `use-beat.ts` và `battle.css`. `lib/storage.ts` thêm `game:dictation` + `game:play` + `Settings.dictationGame` + `Settings.dictationIgnoreEdgeExtras` (schema dựng tập id từ `manifest.ts` — text-free, số quyển là `DICTATION_GAME_VOLUME_COUNT` — nên chữ truyện của mọi quyển không vào bundle background/lookup/page-subtitle; `tests/lib/storage-bundle.test.ts` giữ guard này. Đo 2026-12-12 bằng `pnpm run build` khi thêm Quyển 3: `background.js` 119,035 B, `content-scripts/lookup.js` 291,706 B, `content-scripts/page-subtitle.js` 310,445 B, không đổi so với trước Quyển 3); `features/dictation/hooks/useDictation.ts` thêm `onChecked`, `features/dictation/hooks/useDictationIgnoreEdgeExtrasPreference.ts` giữ toggle toàn cục, `features/dictation-game/journey.ts` thêm `dictationGameJourneyRecentNgos` cho nhật ký; `app/sidepanel/use-panel-state.ts` nối hook, `panel-footer.tsx` đặt HUD trên card pinned, `panel-dialogs.tsx` mở trang boss/drawer/library. Test: `tests/lib/dictation-game/{engine,pace,store,data,content,unlock,manifest,volume,volume-2,volume-3}.test.ts` và `tests/features/dictation-game/{rules,story,art,copy,journey,library,share,keys}.test.ts`, `tests/components/game/{battle-view,battle-panel,use-beat}.test.ts` (engine thuần nhận một profile + check/Thỉnh Kinh/lệnh ẩn rồi assert profile và reward; mọi quyết định của hook nằm trong store đã test; hook mobile có `mobile/tests/use-dictation-game.test.ts`, hook extension do checklist QA bên dưới).

**Checklist QA Quyển 2 (v1.34; chạy tay trên Chrome thật, cả side panel và in-page; các mục đếm 20/162 và luật chơi lại đã cập nhật sang ba quyển, phần riêng của Quyển 3 nằm ở checklist ngay dưới).**
- [ ] **Panel 320px:** HUD hai dòng chặng, banner chặng/boss intro, drawer Hành trình, thẻ Thỉnh Kinh, Tàng Kinh Các (hai tab) và reader không tràn ngang; bộ chọn quyển vừa hàng, tên chặng dài cắt bằng ellipsis và còn đọc được ở tooltip/Hành trình.
- [ ] **Bộ chọn quyển (tab quyển):** có ở cả tab **Trang kinh** và **Ngộ**; mặc định đúng quyển đang chơi; phím trái/phải đổi focus, Space chọn; Quyển 2 khi `runs = 0` và profile chưa có id `q2-…` nào chỉ hiện “Thỉnh Kinh để mở Quyển 2”, còn có id (ví dụ sau `RIFFECHO_PERFECT`) thì mở và đọc được — không card, dòng ngộ hay counter; counter tách riêng `x/9 trang` / `y/81 ngộ` theo quyển; đóng rồi mở lại về quyển đang chơi; reader duyệt quyển → chặng → tổng kết và phím trái/phải vẫn chạy trong dialog (listener capture), nhưng không cướp phím của bộ chọn quyển.
- [ ] **9 portrait mới:** Kim Giác & Ngân Giác (đôi), Bò Cạp Tinh, Hồng Hài Nhi, Thanh Ngưu Tinh, Nhện Tinh, Thanh Sư, Ngọc Thố, Hoàng Bào Quái, Rùa Trắng hiện đúng ở boss intro, bảng trận đấu, Hành trình và HUD ở năm skin sáng/tối; không rơi về fallback; không chi tiết nào giống Dragon Ball hay phim 1986/1961; reduced motion không có chuyển động mới.
- [ ] **Quyển ở mọi nơi:** HUD, banner, Hành trình (“Ván N · Quyển M”), stamp reader/dialog, tên file share (`riffecho-q2-chang-N.png`, `riffecho-q2-ngo-N.png`, `riffecho-q2-tong-ket.png`; Quyển 1 không đổi), thẻ Thỉnh Kinh (“Ván 1 xong”, “Ván 2 mở Quyển 2…”; ở quyển cuối “chơi lại… quyển sau đang được chép”).
- [ ] **Nội dung + luật:** `runs = 0` mở `ngo-N`/`chapter-N`/`final`; `runs = 1` mở `q2-…`; `runs = 2` mở `q3-…`, `runs ≥ 3` chơi lại Quyển 3 và chỉ mở id chưa có (id đã có không bật dialog; xem checklist Quyển 3); bốn companion có mặt từ kiếp nạn 0 của Quyển 2; Thỉnh Kinh giữ cấp/XP/chuỗi và mọi id; Xoá hành trình xoá mọi quyển sau xác nhận; tắt game vẫn đọc được mọi quyển.
- [ ] **`RIFFECHO_PERFECT`** mở đủ 30 trang/243 ngộ của ba quyển, Quyển 2 và Quyển 3 đọc/share được; **`RIFFECHO_BOSS`** dừng ngay trước boss kế của quyển đang chơi.
- [ ] **`RIFFECHO_QUYEN` — bốn luồng:** (1) *live*: gõ trong Nghe chép khi game bật → HUD sang đầu quyển kế, `tribulation 0`, giữ cấp/XP/chuỗi/id, banner chặng bật, không XP cho câu; (2) *đang tải*: gõ ngay khi mở panel trước khi profile đọc xong → kết quả vẫn đúng một quyển (hai lệnh liền → hai quyển); (3) *game tắt*: lệnh vẫn ghi profile đã lưu, mở Tàng Kinh Các thấy quyển mới, HUD vẫn ẩn; (4) *game tắt rồi bật*: tắt, gõ lệnh, bật lại ngay → HUD hiện quyển mới, không bị lần đọc muộn kéo về. Ở quyển cuối lệnh vẫn cộng một run.
- [ ] **Release:** `manifest.json` không thêm permission/host; DevTools network không có request từ game/share; bundle không có chuỗi 7 ngọc/Dragon Ball; `pnpm run compile` + `pnpm test` + `pnpm run build` xanh.

**Checklist QA Quyển 3 (v1.35; chạy tay trên Chrome thật, cả side panel và in-page).**
- [ ] **Bộ chọn ba quyển ở 320px:** ở cả tab **Trang kinh** và **Ngộ**, ba mục “Quyển 1 / 2 / 3” vừa một hàng (mỗi mục `flex-1 min-w-0`, không cuộn ngang, `document.scrollWidth` = 320); nhóm có tên “Chọn quyển”; mục khoá đọc “Quyển 3, chưa mở”; phím trái/phải di chuyển focus giữa ba mục, Space/Enter chọn; counter tách riêng `x/9 trang` / `y/81 ngộ` theo từng quyển; Quyển 3 khoá chỉ hiện “Thỉnh Kinh để mở Quyển 3”, không lộ chữ.
- [ ] **9 portrait mới:** Hoàng Phong Quái, Bách Nhãn Ma Quân, Tam Tiên Xa Trì, Kim Tiền Báo, Bạch Lộc Tinh, Tê Giác Tinh, Cửu Đầu Trùng, Bạch Tượng, Mộc Tiên Tứ Lão hiện đúng ở boss intro, bảng trận đấu, Hành trình và HUD ở năm skin sáng/tối; không rơi về portrait fallback; ba boss nhóm (Tam Tiên, Tê Giác Tinh, Tứ Lão) chỉ vẽ một nhân vật đại diện; không chi tiết nào giống Dragon Ball hay phim 1986/1961; reduced motion không có chuyển động mới. Ghi chú đã biết: mặt Bạch Tượng/Bạch Lộc dùng `var(--background)` nên ở skin tối “trắng” thành tối với nét sáng (giống Ngọc Thố, Bạch Long Mã), và skin Tạp chí là thang xám nên hổ/báo/chồn chỉ khác nhau bằng hoa văn.
- [ ] **`RIFFECHO_QUYEN` từ Quyển 2 sang Quyển 3:** ở Quyển 2 gõ lệnh trong Nghe chép → HUD, banner chặng, Hành trình (“Ván 3 · Quyển 3”) và tên chặng “Hoàng Phong Lĩnh” sang Quyển 3, `tribulation 0`, giữ cấp/XP/chuỗi/id, không XP cho câu kích hoạt; chạy đủ bốn luồng (live, đang tải, game tắt, game tắt rồi bật) ít nhất một lần ở bước Quyển 2 → Quyển 3; ở Quyển 3 lệnh vẫn cộng một run (ván sau vẫn là Quyển 3).
- [ ] **Thẻ Thỉnh Kinh:** cuối Quyển 2 ghi “Ván 3 mở Quyển 3 · Truyền Kinh — chặng, boss và dòng ngộ mới.”; cuối Quyển 3 ghi “Ván 4 chơi lại Quyển 3; trang hay ngộ còn thiếu vẫn mở tiếp. Bần tăng đang chép quyển sau.”; tổng đếm trên cả ba quyển (`x/27 trang · y/243 ngộ`) và dòng thiếu ghi quyển.
- [ ] **Luật chơi lại và người chơi cũ:** `runs = 2` chơi Quyển 3, `runs ≥ 3` chơi lại Quyển 3 và chỉ mở id Quyển 3 còn thiếu; hồ sơ có `runs ≥ 2` từng chơi lại Quyển 2 vào thẳng Quyển 3 khi cập nhật và không mất trang/ngộ nào; id `q2-…` còn thiếu không nhặt được khi chơi (chỉ `RIFFECHO_PERFECT` hoặc Xoá hành trình).
- [ ] **Nội dung Quyển 3:** đọc nhanh 9 truyện + trang `q3-final`: người kể là bần tăng (không xưng “ông”/“tôi” ngoài lời thoại), không ai trong nhà qua đời, không tên app/thương hiệu, không lời khuyên y tế (chặng 5 chỉ châm biếm lời chào hàng), không chi tiết tàn nhẫn/chống Phật giáo của nguyên tác, Na và bé Mít luôn đáng mến; share PNG Quyển 3 có stamp “Quyển 3 · …” và tên file `riffecho-q3-chang-N.png` / `riffecho-q3-ngo-N.png` / `riffecho-q3-tong-ket.png`.
- [ ] **Storage và release:** profile có `q3-…` đọc lại nguyên vẹn, `q4-…` bị drop; nhắc rủi ro hạ phiên bản (bản cũ xoá `game:dictation` khi gặp `q3-…`); `manifest.json` không thêm permission/host; bundle `background.js` / `content-scripts/lookup.js` / `content-scripts/page-subtitle.js` không đổi kích thước (119,035 / 291,706 / 310,445 B) và không chứa chữ truyện; `pnpm run compile` + `pnpm test` + `pnpm run build` xanh.
