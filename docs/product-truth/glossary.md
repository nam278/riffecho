---
title: RiffEcho Glossary
status: current
last_updated: 2026-12-12
document_type: glossary
---

# RiffEcho Glossary

Từ vựng dùng chung của sản phẩm. Định nghĩa canonical nằm ở đây; `design-spec.md` chỉ dùng lại các thuật ngữ này.

## 1. Thuật ngữ

| Thuật ngữ | Định nghĩa |
| --- | --- |
| **riff** | Một đoạn lời nói **4–12 giây** (target 4–8 giây) lấy từ video, là đơn vị học của sản phẩm. Mọi drill đều chạy trên riff. |
| **segment** | Một câu được chia từ caption, có `id`, `startMs`, `endMs`, `text`. Riff là một segment được chọn để drill. |
| **caption track** | Một track phụ đề YouTube. Ưu tiên track `en` do người làm (`kind !== "asr"`, `vssId` không bắt đầu `a.`), sau đó track `en` auto. |
| **transcript** | Tập caption đã capture, parse (srv3/json3) và gộp thành segment. |
| **loop mark** | Cặp `startMs`/`endMs` do người dùng đặt thủ công khi không có caption hoặc muốn drill một đoạn khác. |
| **drill** | Một kỹ thuật luyện trên riff. Hiện có **Nhắc lại (repeat-after)** trong chế độ Luyện; **Nghe chép** là chế độ riêng (không phải drill trong Luyện); sau này thêm nói đuổi, ngữ điệu, cụm từ. |
| **chế độ Xem** | Cách dùng panel để xem video liên tục như YouTube: transcript + bản dịch, highlight câu đang phát, bấm câu để tua + phát. Không ghi âm, không phải drill. Lưu ở `Settings.practiceMode = 'watch'`, mặc định. |
| **chế độ Luyện** | Cách dùng panel để drill repeat-after: chọn câu, nghe mẫu, ghi âm, nghe giọng mình, thử lại, **Kiểm tra** hoặc câu tiếp (card một câu từ v1.33). **Máy nghe** mặc định chạy Chrome on-device; Gemini chỉ khi bật **Ưu tiên AI**. Lưu ở `Settings.practiceMode = 'practice'`. |
| **Máy nghe** | Khối live transcript trong Luyện (v1.30, engine v1.33): hiện đúng chữ engine đang nghe — mặc định Chrome on-device (audio không rời máy), hoặc Gemini Live khi bật **Ưu tiên AI** + có key (audio gửi Google khi ghi). Bản thân transcript không phải score/percentage và không tự so câu đích; **Kiểm tra** sau đó mới chạy word-level diff với câu đích. Không lưu audio/transcript; transcript chỉ thuộc lần ghi hiện tại. |
| **Gemini Live** | Phiên WebSocket constrained của Gemini dùng ephemeral token do background mint; panel gửi PCM16 mono 16 kHz (~100 ms/chunk), nhận `setupComplete`, interim/final transcription, `error`/`goAway`. Model live mặc định `gemini-3.5-transcribe-live`; lỗi không chặn bản ghi local. |
| **Google TTS / Gemini TTS** | Phát âm lookup bằng native Gemini TTS (`gemini-3.8-flash-lite-tts` mặc định hoặc `gemini-3.8-flash-tts`) với một trong 30 giọng prebuilt (mặc định `Kore`). Toggle `aiTtsEnabled` mặc định tắt; chỉ gửi text khi bật + bấm loa; lỗi/thiếu key fallback `speechSynthesis` on-device. |
| **Nghe chép** | Kỹ thuật nghe một câu rồi gõ lại toàn bộ câu; chấm word-level diff, bỏ qua chú thích không lời `[music]`/`♪…♪` khi so khớp, và ẩn đáp án tới khi kiểm tra/xem. Là chế độ dùng panel thứ ba, **không phải drill trong Luyện**; không ghi âm, không chấm phát âm. Từ v1.32 có thể bật **lớp game Tây Du Ký** (mặc định bật) đọc diff này nhưng không đổi cách chấm; từ v1.33 game dùng chung với Luyện **Kiểm tra**. |
| **chế độ Nghe chép** | Cách dùng panel cho Nghe chép: hàng đợi câu tuần tự theo video, card chép câu, rate 0.75x/1x local, phiên theo video. Lưu ở `Settings.practiceMode = 'dictation'`; mặc định vẫn `watch`. |
| **phiên nghe chép** | Trạng thái Nghe chép của **một video** trong bộ nhớ panel: câu hiện tại, rate, giá trị mirror của `dictationIgnoreEdgeExtras`, draft và entry từng câu. Giữ tối đa 10 video (LRU), không ghi storage, mất khi đóng/reload panel; khác **session** 8–10 phút. |
| **quyển** | Một bộ nội dung đủ của hành trình Tây Du Ký (v1.34; Quyển 3 v1.35): 9 chặng, 9 boss, roster companion, 81 **ngộ**, 9 trang **chân kinh** dạng truyện ngắn và 1 trang tổng kết; 3 tiểu yêu dùng chung. Có ba quyển: **Quyển 1** (id không tiền tố), **Quyển 2 · Hậu Thỉnh Kinh** (id `q2-…`) và **Quyển 3 · Truyền Kinh** (id `q3-…`). Quyển đang chơi là `min(runs + 1, số quyển)`, suy ra từ `journey.runs` chứ không lưu: mỗi **Thỉnh Kinh** mở quyển kế, ván từ quyển cuối (hiện là Quyển 3) trở đi chơi lại quyển cuối, nên Quyển 2 không còn chơi lại được. Thêm quyển sau chỉ là thêm data + art. Khác **chặng** (một trong 9 đoạn *trong* một quyển) và khác **Hành trình** (drawer xem quyển đang chơi). |
| **kiếp nạn** | Một câu đã được tính trong hành trình game Tây Du Ký: Nghe chép đã checked hoặc Luyện đã **Kiểm tra** (v1.33 dùng chung). Một hành trình (một ván, một quyển) có **81 kiếp nạn** (`journey.tribulation` 0–81); retry/reveal/skip/check rỗng, Câu trước/Câu sau/Bỏ qua và STT trống-lỗi-unavailable không tính. |
| **chặng** | Một trong **9** đoạn của hành trình trong một **quyển**, mỗi chặng 9 kiếp nạn và kết thúc bằng boss; `chapter = floor((tribulation - 1) / 9) + 1`. Mỗi chặng có tên, chủ đề, boss và nhịp companion. |
| **chân kinh** | Phần thưởng dạng trang, mỗi trang là một truyện ngắn kết bằng dòng **Tâm pháp**: mỗi **quyển** có 9 trang chặng (`chapter-1`…`chapter-9`; Quyển 2 `q2-chapter-1`…`q2-chapter-9`; Quyển 3 `q3-chapter-1`…`q3-chapter-9`) chỉ mở khi hạ boss chặng của quyển đang chơi, cộng trang tổng kết (`final` / `q2-final` / `q3-final`) mở ở 81 (full nếu đủ 9 trang của quyển đó, partial nếu thiếu), nên ba quyển lưu tối đa 30 id trang (27 trang chặng + 3 tổng kết; bộ đếm trang chặng là `x/9` mỗi quyển, Cài đặt cộng `x/27`). Một id đã mở không mở lại; ở ván chơi lại quyển cuối, trang còn thiếu vẫn mở. Lưu trong `journey.scriptures`, đọc trong **Tàng Kinh Các** theo quyển, share được thành PNG. |
| **ngộ** | Dòng ngắn mở sau mỗi kiếp nạn — mỗi **quyển** có 81 dòng (`ngo-1`…`ngo-81`; Quyển 2 `q2-ngo-1`…`q2-ngo-81`, Quyển 3 `q3-ngo-1`…`q3-ngo-81`, tổng 243) — lưu trong `journey.ngos`; dòng mới hiện ngay dưới dòng thưởng HUD, nhật ký **Ngộ gần đây** nằm trong Hành trình, và toàn bộ đọc trong tab **Ngộ** của Tàng Kinh Các, theo từng quyển. Mỗi câu chỉ mở dòng của quyển đang chơi; dòng đã mở không mở lại. Khác **chân kinh**: ngộ mở mỗi câu, trang chân kinh chỉ mở khi hạ boss. |
| **Tàng Kinh Các** | Trang đọc-only hai tab **Trang kinh** / **Ngộ** trong panel (sheet ở panel hẹp, dialog ở panel rộng), mỗi tab có bộ chọn **quyển** (mặc định quyển đang chơi; quyển chưa mở chỉ hiện “Thỉnh Kinh để mở Quyển N”, không lộ chữ); mở từ HUD, Hành trình hoặc Cài đặt, đọc profile `game:dictation` trực tiếp nên vẫn mở được khi game tắt; không cộng XP hay sửa nội dung. |
| **Hành trình** | Drawer bản đồ 9 chặng + boss + companion + stats của **quyển** đang chơi, mở từ HUD; là nơi có **Thỉnh Kinh** và **Xoá hành trình**, và là một trong các lối mở Tàng Kinh Các. |
| **Thỉnh Kinh** | Nghi thức ở kiếp nạn 81 bắt đầu ván mới: `tribulation = 0`, `runs + 1` (mở **quyển** kế, hoặc chơi lại quyển cuối là Quyển 3), giữ level/XP/streak/scriptures/ngộ của mọi quyển; counted set của game hook trong phiên panel vẫn giữ để chống farm. Khác **Xoá hành trình** (xoá sạch profile game, xoá luôn counted set). |
| **đáp án** | Câu gốc tiếng Anh của câu đang chép. Ẩn hoàn toàn trước khi kiểm tra/xem; khi đã checked/revealed thì hiện trong card, kèm diff theo từ. |
| **đã kiểm tra** | Entry `checked`: người học gửi draft không rỗng bằng **Kiểm tra**/Enter. Có `Đúng X/Y từ`, gần đúng/thiếu/sai, được tính accuracy; textarea khoá tới **Thử lại**. |
| **đã xem đáp án** | Entry `revealed`: người học bấm **Xem đáp án**. Hiện đáp án + diff (nếu có draft) nhưng **không tính accuracy** và khoá kiểm tra tới **Thử lại**. |
| **bỏ qua (nghe chép)** | Entry `skipped`: rời câu mà không kiểm tra/xem. Vẫn **chưa done**, không tính accuracy; câu đã checked/revealed giữ nguyên trạng thái khi bấm Bỏ qua. |
| **từ thừa** | Từ người học gõ không khớp từ gốc trong câu. Từ thừa giữa câu luôn hiện đỏ/gạch; từ thừa đầu/cuối có thể được bỏ qua. |
| **từ thừa đầu/cuối** | Từ gõ thêm trước từ khớp đầu tiên hoặc sau từ khớp cuối cùng **sau khi ghép substitution trong gap**, điển hình do audio lọt sang câu bên cạnh. Khi toggle **Bỏ qua từ thừa đầu/cuối** trong **Cài đặt → Thiết lập chung** (`Settings.dictationIgnoreEdgeExtras`) bật, chúng vào `ignoredExtras`, hiện muted “Ngoài câu (bỏ qua)” và không tính vào extras/accuracy/near/missing/wrong. |
| **gần đúng** | Từ gốc dài ≥ 4 ký tự và từ gõ khác đúng 1 ký tự (edit distance 1). Được highlight nhưng **không tính là đúng**. |
| **tổng kết nghe chép** | Recap cuối hàng đợi khi mọi câu đều có entry: `Đã chép X/Y`, `Đúng A/B từ`, gần đúng, đã xem, bỏ qua. Chỉ checked tính accuracy; **Làm lại từ đầu** tạo phiên mới. |
| **repeat-after** | Kỹ thuật mặc định của v1: nghe hết riff → video pause → bấm **Ghi âm** để nói lại. Riff phát **một lượt**; nghe lại bằng **Nghe mẫu**. UI gọi là **Nhắc lại**. |
| **shadowing** | Kỹ thuật nói **đồng thời** với speaker, trễ khoảng 0,5–1 giây, bắt chước rhythm/stress/ngắt. V1 **không** làm; để v1.1 với tên **Nói đuổi**. |
| **shadow / nói đuổi** | Chế độ nói đồng thời với video. Cần tai nghe; run 20–60 giây; v1.1. |
| **gap** | Khoảng lặng sau một lượt phát để người học nói. Engine `lib/loop.ts` vẫn hỗ trợ; v1.2 luôn gửi `gapMs: 0` và để người học tự bấm Phát lại. |
| **take** | Một bản ghi giọng người học. V1 giữ **một take** trong session; take mới thay take cũ và take cũ giữ tới khi take mới lưu xong, không persist. |
| **A/B/A** | Chuỗi nghe bản gốc → bản ghi → bản gốc; đã bỏ khỏi Luyện ở v1.33 cùng take 2 và rating Đạt/Chưa. |
| **Kiểm tra (Luyện)** | Nút sau khi có take (v1.33): so transcript **Máy nghe** đã chốt với câu đích bằng đúng word-level diff của Nghe chép — text-match của chữ engine nghe được, **không phải điểm phát âm**. Bị disable khi thiếu câu đích/take, transcript đang chạy/rỗng/lỗi hoặc engine unavailable. Mỗi lần bấm commit đúng một kiếp nạn game (dedupe `videoId\|segmentId` với Nghe chép); Thử lại/Câu trước/Câu sau/Bỏ qua và game tắt không commit. |
| **attempt** | Một lượt ghi âm/thử trên một riff; UI gọi là take. `attempts` trong stats đếm số lần. |
| **status** | Trạng thái điều hướng của riff: `new` / `again` / `good`. `good` nghĩa là người dùng quyết định chuyển, **không phải điểm chất lượng**. |
| **session** | Một buổi luyện 8–10 phút gồm 2–3 riff ôn + 2–3 riff mới + summary. v1.1. |
| **bleed** | Tiếng video lọt vào bản ghi âm qua loa. Tránh bằng cách pause video trước khi thu. |
| **side panel** | Một trong hai container của app panel: surface Chrome side panel, tồn tại xuyên navigation của YouTube; mở từ nút **Mở side panel** trong popup Cài đặt (Chrome 116+). Khi surface đang là **in-page**, side panel ở trạng thái **dormant** (chỉ hiện “Đang mở trên trang” + nút chuyển về), không poll/loop/ghi âm. |
| **panel in-page / panel trong trang** | Surface thứ hai từ v1.24: chính app `sidepanel.html` nhúng iframe `sidepanel.html?surface=in-page` trong một host cố định bên phải watch page YouTube. Mở bằng **Hiện trên trang** trong popup (chỉ tab `/watch`), full chiều cao, rộng 320–560px (mặc định 360), có nút đóng và kéo width; không auto-open, rời watch tự đóng. |
| **panel surface** | Thuộc tính toàn cục `Settings.panelSurface` (`side` \| `in-page`) quyết định container nào chạy app panel; `Settings.inPagePanelWidth` nhớ width của in-page. Chỉ **một surface hoạt động** tại một thời điểm; surface không phải practice mode, không theo video. |
| **host in-page** | Content script `entrypoints/in-page-panel.content.ts` chỉ dựng host fixed + closed Shadow DOM + iframe cho panel in-page. Không đọc/điều khiển player, không chứa drill logic, không tự mount. |
| **dormant side panel** | Trạng thái của Chrome side panel khi `panelSurface = 'in-page'`: không mount controller, không poll/loop/ghi âm; chỉ hiện handoff **Chuyển về side panel** (Chrome 141+ có thể đóng side panel khi mở in-page, Chrome cũ hơn để dormant). |
| **content script** | Script chạy trên trang YouTube, điều khiển `<video>` trong `#movie_player`. Từ v1.24 còn có content script host riêng cho panel in-page, không điều khiển player. |
| **MAIN world** | Content script chạy trong JavaScript context của trang, đọc được `ytInitialPlayerResponse` và `getAudioTrack()`. |
| **video state** | `tabId`, `videoId`, `currentTime`, `duration`, `paused`, `hasVideo`, `isLive`, `isAd`, `tabVisible` mà side panel hỏi content script. |
| **manual A/B** | Mode đặt điểm start/end thủ công để loop khi không có transcript. Là mode hạng nhất, không phải màn lỗi. |
| **bản dịch** | Câu tiếng Việt của riff, hiện ngay dưới EN trong danh sách khi bật Bản dịch trong Cài đặt. Tuỳ chọn, mặc định tắt. On-device/YouTube chỉ lưu trong session; bản dịch AI lưu cache theo video. |
| **nguồn dịch** | Cách lấy bản dịch: `Tự động` (track VI có sẵn nếu bật ưu tiên → `tlang=vi` → on-device khi YouTube lỗi/thiếu cue; bật **Ưu tiên AI trong Tự động** thì chèn AI sau track VI có sẵn và trước `tlang=vi`), `On-device` (Chrome Translator), `YouTube` (track VI có sẵn trước, fallback `tlang=vi` trên track EN), hoặc `AI` (provider BYOK). Lưu toàn cục; `Tự động` chỉ chọn AI khi toggle v1.21 bật. |
| **AI adapter** | Lớp TypeScript thuần trong `lib/ai/` nói OpenAI-compatible chat completions: provider preset, model catalog/usage, capability `liveTranscription`/`tts`, Gemini TTS native, request/response, failure mapping. Không biết translation/drill; feature nào cần AI cũng dùng chung adapter. |
| **AI provider** | Đích gọi AI, khai báo bằng preset dữ liệu (`id`, label, models URL, chat base URL, usage URL, session header, static catalog). Preset mặc định và đứng đầu là **Google Gemini** (surface OpenAI-compatible, catalog tĩnh, model `gemini-3.5-flash-lite`); **OpenCode Go** là preset thứ hai; preset **manual** tự cấu hình OpenAI-compatible endpoint (Base URL + Model ID, key tuỳ chọn, quyền theo origin). Thêm provider mới là thêm preset, không fork client. |
| **effort** | Mức suy luận của model (ví dụ `low`/`high`) do catalog khai báo trong `capabilities.reasoning.effort`. `none` = **Tắt** thinking, nhanh hơn cho dịch nhưng có thể giảm chất lượng; DeepSeek được preset thêm `none` dù catalog chỉ ghi low/high/max (V4 Pro ghi high/max). Chỉ gửi khi model hỗ trợ; mặc định `low`, và `none` không bao giờ là fallback ngầm khi model không có `low`. |
| **bản dịch AI** | Bản dịch EN–VI do AI provider tạo khi người học chọn nguồn `AI`. Chỉ text của riff/câu phụ đề cùng câu EN ngay trước làm ngữ cảnh được gửi; key lưu local, cache theo `provider\|model\|effort\|fnv1a(context + separator + text)`; lỗi không tự fallback. |
| **/btw** | Chat hỏi đáp AI, mở từ ô tra từ (toggle trong Cài đặt → AI, mặc định tắt). **Panel:** chat nối tiếp theo từng video, gửi câu hỏi + ngữ cảnh người học chọn (Không/Câu này/Cả video, transcript cắt còn 12.000 ký tự); ngữ cảnh khoá sau câu trả lời đầu, giữ tối đa 12 lượt trong phiên panel. **Popup:** chat nhanh không có video context, chỉ gửi câu hỏi + lịch sử chat trong popup, dùng `POPUP_BTW_SYSTEM_PROMPT` cố định, mất khi đóng popup. Cả hai không lưu câu hỏi/trả lời vào storage, không cache. |
| **system prompt /btw** | Prompt hệ thống tuỳ chỉnh cho `/btw` **panel**, lưu `Settings.aiBtwSystemPrompt`; mặc định là prompt tiếng Việt của RiffEcho, để trống = mặc định, reset được trong Cài đặt → AI. Gửi làm system message đầu mỗi request panel và đóng băng theo cuộc chat; popup dùng prompt nhanh cố định riêng, không áp dụng cho bản dịch. |
| **cache bản dịch AI** | Cache theo video ở `ai-translation:<videoId>`, chỉ chứa bản dịch tiếng Việt; key gồm `provider\|model\|effort\|baseUrl\|fnv1a(context + separator + text)`. TTL 30 ngày, tối đa 2.000 entry/video và 50 video (LRU); xoá được trong **Cài đặt → AI**. |
| **tự cuộn** | Ở chế độ Xem, danh sách tự cuộn mượt để giữ câu đang phát ở giữa viewport khi câu đổi. Bật/tắt trong **Cài đặt → Thiết lập chung**, lưu `Settings.autoScroll`, mặc định bật. |
| **thanh phụ đề trên trang** | Strip đọc-only trên watch page YouTube, mặc định row full-width dưới player theo theme YouTube; bật `Settings.pageSubtitleInVideo` (**Phụ đề trong video**, opt-in) thì thành overlay trong player ở vị trí caption (chữ trắng, viền Drop Shadow kiểu YouTube, tự hiện trong fullscreen). Profile v1.16 đã lưu `true` giữ overlay. Hiện câu đang phát (EN, kèm VI nếu bật dịch). Content script tự fetch caption qua background, theo player clock và dịch đủ nguồn (YouTube/on-device/AI qua background); vẫn chạy khi panel đóng. Bôi đen/click đúp để tra từ ngay trong thanh. Ẩn ở Nghe chép/ads/không câu; tắt bằng `Settings.pageSubtitle`. Không click-to-seek hay điều khiển player. |
| **style phụ đề** | Style toàn cục `Settings.pageSubtitleStyle` cho thanh phụ đề, gồm line EN, line VI và nền dùng chung cho cả overlay lẫn row dưới: font preset, weight, italic, màu, cỡ, kiểu viền (Tự động/Không/Đổ bóng/Nổi/Chìm/Viền) + độ đậm viền, background. Auto trên overlay dùng Drop Shadow kiểu YouTube, trên row dùng Không; các field khác giữ look v1.16 và theo theme YouTube. Custom áp cả hai surface. Không theo video; chỉnh trong **Cài đặt → Phụ đề**, reset từng dòng hoặc tất cả mà không đổi bật/tắt/placement. |
| **Cài đặt** | Dialog trong side panel mở bằng bánh răng ở header, và từ v1.22 là popup mở bằng click icon extension; từ v1.33 cả hai dùng chung **năm tab** theo thứ tự **Thiết lập chung → Dịch → Phụ đề → Nghe & Nói → AI**, mặc định Thiết lập chung. Không phải trang options riêng. Popup mirror setting, có ô tra từ nhanh + `/btw` không context khi bật lookup/chat; tab Dịch chỉ probe readiness read-only khi tab đó được mở (video đang mở, track VI native/`tlang=vi`, AI key, gói on-device) để hiện đúng nguồn **Tự động** và status/hint ngay trong popup; không có drill state, không tải gói/Thử lại, không đọc player/caption khi chỉ mở popup/lookup/chat. Từ v1.24 popup có hai nút surface **Mở side panel** và **Hiện trên trang**; **Hiện trên trang** chỉ bật trên tab YouTube `/watch` và ghi `panelSurface` trước khi mở. Tab **Nghe & Nói** (v1.33) giữ **Ưu tiên AI** cho Máy nghe, trạng thái/tải gói tiếng Anh on-device, key Gemini và model nghe trực tiếp, cộng nhóm **Phát âm** (toggle **Ưu tiên AI** riêng + model/giọng TTS; engine Gemini cố định không phụ thuộc provider AI — #226/#232). |
| **kiểu giao diện** | Skin thị giác độc lập sáng/tối: **Sổ tay** (mặc định và đứng đầu từ v1.28; giấy kem, mực xanh, dòng kẻ), **Comic** (viền mực/shadow cứng/font Bangers), **Phòng thu** (giấy ấm, đỏ signal, nhãn mono), **Tạp chí** (giấy trắng, serif, rule đỏ) hoặc **Băng từ** (kem/cam, nhãn vàng, mono). Lưu `Settings.themeStyle`; **Gọn** đã bỏ, profile cũ tự chuyển Phòng thu. |
| **tra từ** | Bôi đen từ/cụm tiếng Anh (tối đa 500 ký tự) trong transcript hoặc trên bất kỳ trang web (click đúp nếu bật), gõ tay vào ô tra ở panel, hoặc gõ vào ô tra nhanh trong popup. Popup chỉ tra từ ô nhập, không bật selection/click đúp và không đụng tới player/caption. Dùng API ngoài, cache session; không lưu vào vocab. |
| **page lookup** | Content script riêng chạy trên mọi trang, dựng card trong Shadow DOM khi bôi đen; tắt bằng `Settings.lookupPage`. |
| **lookup card** | Card nổi neo gần vùng chọn/ô nhập, hiện nghĩa VI và (với từ đơn) phiên âm/definition/ví dụ; có ô sửa query tại chỗ và nút loa đọc bằng Google TTS khi bật + có key, ngược lại TTS on-device. Đóng bằng X/click ngoài/scroll/Escape/đổi video/mode/navigation theo luật stack. |
| **lookup stack** | Chuỗi card tra từ cùng nhánh: card gốc từ ô nhập tay/selection ngoài card (panel), hoặc từ ô nhập nhanh (popup), rồi card con khi tra tiếp trong card trước. Tối đa 3 card; quá 3 thì query mới thay card trên cùng. Chỉ sống trong session, không lưu storage. |
| **card con (lookup)** | Card mở từ bôi đen/click đúp trong definition/example của card cha, neo vào vùng chọn và lệch 12px/lớp. Panel và page đều giữ card cha bên dưới; X đóng card hiện tại và các card con. |
| **on-device translation** | Dịch EN→VI bằng Chrome Translator API ngay trên máy; không gửi text/audio lên server. Gói ngôn ngữ do Chrome quản lý. |
| **lookup API** | Một dịch vụ công khai cho definition/phát âm từ đơn: `dictionaryapi.dev`. Nghĩa VI chạy on-device hoặc qua provider AI (BYOK) theo nguồn dịch đang chọn. Chỉ nhận chữ đã chọn (tối đa 500 ký tự) khi người học chủ động tra; cụm/câu bỏ dictionary, chỉ gloss. |

## 2. Không được nhầm với

| Thuật ngữ | Không nhầm với | Khác biệt |
| --- | --- | --- |
| **riff** | **segment** | Segment là đơn vị kỹ thuật của transcript; riff là segment được chọn làm đơn vị học. |
| **repeat-after** | **shadowing** | Repeat-after là nghe hết rồi nói; shadowing là nói đồng thời. V1 dạy repeat-after. |
| **shadow / nói đuổi** | **repeat-after** | Nói đuổi không có gap; cần tai nghe và run dài hơn. |
| **repeat-after** | **chế độ Xem** | Repeat-after là drill: nghe rồi nói, có ghi âm. Xem chỉ phát video và đọc transcript, không ghi âm. |
| **take** | **attempt** | Take là bản ghi cụ thể; attempt là lượt thử được đếm trong stats. |
| **status good** | **điểm phát âm** | `good` là quyết định chuyển câu, không phải scoring. |
| **Máy nghe** | **chấm điểm phát âm** | Máy nghe hiện đúng chữ engine nghe được (Chrome on-device mặc định, Gemini khi bật Ưu tiên AI), không cho điểm/percentage; transcript tự nó không so câu đích. |
| **transcript** | **caption** | Caption là dữ liệu thô từ YouTube; transcript là kết quả parse và gộp thành segment. |
| **bản dịch** | **transcript** | Transcript là caption tiếng Anh đã parse; bản dịch là text tiếng Việt của riff, không ghi đè transcript. |
| **loop mark** | **segment** | Segment do thuật toán tạo; loop mark do người dùng đặt thủ công. |
| **Nghe chép** | **chế độ Luyện** | Nghe chép gõ lại cả câu, không ghi âm; Luyện nói lại, ghi âm một take, nghe lại và có thể **Kiểm tra** transcript bằng word diff. |
| **Nghe chép** | **shadowing / nói đuổi** | Nghe chép nghe hết câu rồi gõ; shadowing nói đồng thời với speaker và chưa làm. |
| **phiên nghe chép** | **session** | Phiên nghe chép là trạng thái từng video trong RAM (LRU 10), mất khi đóng panel; session là buổi luyện 8–10 phút (v1.1), không phải một mode. |
| **đã xem đáp án** | **đã kiểm tra** | Cả hai đều mở chữ và đều được tính attempted; chỉ đã kiểm tra mới góp accuracy/near, còn đã xem bị loại khỏi accuracy và khoá kiểm tra. |
| **từ thừa giữa câu** | **từ thừa đầu/cuối** | Giữa câu luôn strict, hiện đỏ/gạch; đầu/cuối có thể được bỏ qua khi toggle bật, hiện muted và không tính điểm. |
| **side panel** | **panel in-page** | Cùng một app `sidepanel.html`, khác container: side panel Chrome là cửa sổ Chrome; in-page là iframe dock trong watch page. Chỉ một surface hoạt động. |
| **panel in-page** | **thanh phụ đề trên trang** | Panel in-page là UI luyện đầy đủ (iframe, có điều khiển/ghi âm); thanh phụ đề chỉ đọc, không điều khiển player. |
| **/btw panel** | **/btw popup** | Panel gửi ngữ cảnh video người học chọn và dùng prompt tuỳ chỉnh; popup không có video context, chỉ gửi câu hỏi + lịch sử, dùng prompt nhanh cố định và mất khi đóng popup. |
| **panel surface** | **practice mode** | Surface là nơi app chạy (side panel/in-page); practice mode là cách dùng app (Xem/Luyện/Nghe chép). Đổi surface không đổi mode. |
| **ngộ** | **chân kinh** | Ngộ là dòng ngắn mở sau **mỗi** kiếp nạn; trang chân kinh chỉ mở khi **hạ boss chặng** (hoặc trang tổng kết ở 81). |
| **Thỉnh Kinh** | **Xoá hành trình** | Thỉnh Kinh giữ cấp/XP/chuỗi/trang/ngộ của mọi quyển và tăng `runs`; Xoá hành trình xoá toàn bộ profile game, cả ba quyển. |
| **quyển** | **chặng** | Quyển là bộ nội dung 81 kiếp nạn (có 9 chặng); chặng là một đoạn 9 kiếp nạn trong quyển và kết bằng boss. |
| `volume` (tên trong code) | **quyển** | Cùng một khái niệm: code và test (`DictationGameVolume`, `volume.number`, `DICTATION_GAME_VOLUMES`, `dictationGameVolumeIdPrefix`) gọi là *volume*, còn UI, docs và nội dung gọi là **quyển**. Không đặt tên “tập”, “phần” hay “season” trong UI. |
| **trang tổng kết (game)** | **tổng kết nghe chép** | Trang tổng kết là phần thưởng `final` ở 81 kiếp nạn; tổng kết nghe chép là recap cuối hàng đợi của phiên chép. |
| **Game Tây Du Ký** | **chấm điểm phát âm** | Game là lớp trình bày từ diff Nghe chép và Luyện Kiểm tra; không đổi accuracy và không chấm phát âm. |
| **Kiểm tra (Luyện)** | **chấm điểm phát âm** | Kiểm tra so **chữ** engine nghe được với câu đích bằng word-level diff (text-match); không đánh giá, cho điểm hay xếp hạng phát âm. |

## 3. Liên quan

- [`README.md`](README.md) — product overview.
- [`projects/riff/design-spec.md`](projects/riff/design-spec.md) — hành vi và kiến trúc chi tiết.
- [`flows/drill-loop.md`](flows/drill-loop.md) — luồng drill end-to-end.
