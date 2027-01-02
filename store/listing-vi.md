# RiffEcho — Chrome Web Store listing (Tiếng Việt)

Đây là listing **mặc định/primary** của extension. Bản tiếng Anh là locale phụ
trong `store/listing-en.md`.

## Tên

RiffEcho — Luyện nói tiếng Anh cho người Việt

## Mô tả ngắn (95 / 132 ký tự, trùng `description` trong manifest)

Luyện nói tiếng Anh với video YouTube: riff ngắn, phụ đề song ngữ, nghe chép, tra từ và hỏi AI.

## Mô tả chi tiết

```text
RiffEcho biến video YouTube có phụ đề tiếng Anh thành những bài luyện nói ngắn, ngay trên trang bạn đang xem.

Mở video, chọn một câu, nghe mẫu một lượt rồi nói lại; nghe giọng mình và bấm **Kiểm tra** để so chữ Máy nghe nghe được với câu đích bằng word-level diff. Hoặc chuyển sang Xem để phát liên tục với transcript highlight và bấm câu để tua. Nghe chép thì nghe từng câu, gõ lại và xem ngay chỗ đúng/sai theo từng từ.

Panel luyện chạy trong side panel Chrome hoặc dock thẳng bên phải video YouTube bằng nút **Hiện trên trang**. Popup nhỏ gọn mở bằng icon trên thanh công cụ để tra từ và hỏi AI nhanh, kèm hai nút **Mở side panel** / **Hiện trên trang**.

Điều RiffEcho làm được

• Luyện nhắc lại (repeat-after): phát một riff 4–12 giây, ghi âm giọng bạn, nghe lại, rồi **Kiểm tra** để so chữ Máy nghe nghe được với câu đích bằng đúng word-level diff của Nghe chép — text-match, không phải điểm phát âm. **Máy nghe** hiện chữ theo thời gian thực trong lúc nói — mặc định Chrome nhận dạng trên máy và audio không rời máy (cần gói tiếng Anh, tải trong Cài đặt → Luyện tập); có thể bật thêm **TinyASR**, engine trên máy tải model một lần (~35 MB từ GitHub, audio vẫn ở trên máy); hoặc bật **Ưu tiên AI** với key Google Gemini thì audio của take mới gửi tới Gemini Live (mặc định `gemini-transcribe-live-1`). Câu dài có **mẹo phát âm** và nút chia cụm từ trong thẻ Luyện; panel nhận phím tắt Space/S/A/D/Q/R/Esc khi có focus (bàn phím cứng trên mobile Luyện).
• Xem: phát liên tục như YouTube, highlight câu đang phát, tự cuộn transcript và bấm câu để tua. Cuối panel có nút **Quiz** mở **Quiz hiểu bài**: một lần bấm gửi tối đa 5 câu bạn vừa xem để AI soạn 3 câu trắc nghiệm 4 lựa chọn, chấm ngay trên máy (chỉ đếm đúng/sai, không lưu điểm, không chạy nền).
• Nghe chép: nghe một câu, gõ lại, chấm word-level diff với gợi ý từ gần đúng; bài gõ chỉ nằm trong phiên và chú thích `[music]`/`♪…♪` được bỏ qua khi so khớp.
• Mẫu câu: với provider AI của bạn, một lần bấm rút từ phụ đề tối đa 12 câu giao tiếp và 3 điểm ngữ pháp, **Thêm câu** lấy tiếp. Câu nào phụ đề không có thì bị bỏ. Nghe đúng câu đó, mở sang Luyện để nói theo, chép câu, hoặc chép prompt soạn sẵn sang AI khác (không gửi gì).
• Game Tây Du Ký local dùng chung Nghe chép và Luyện: câu đã chép hoặc đã Kiểm tra đưa bạn qua **3 quyển × 81 kiếp nạn** (243 kiếp nạn, 9 chặng mỗi quyển), boss 400 HP ở kiếp nạn thứ 9 của mỗi chặng, 243 thẻ ngộ và 30 trang chân kinh, XP chỉ tăng, ba kỹ năng Hộ Thể/Hỏa Nhãn/Phân Thân; không server, không tài khoản.
• Phụ đề song ngữ EN–VI ngay dưới player hoặc trong player khi bật **Phụ đề trong video**, tự hiện khi fullscreen.
• Phụ đề ngoài (chỉ extension): trên trang web khác có video HTML5 (kể cả trong iframe), nút ngang **Phụ đề** (icon Captions + nhãn, chỉ hiện khi rê chuột vào video/focus bàn phím hoặc khi popover đang mở) mở popover ~480px: nạp file `.srt`/`.vtt`/`.zip`, tìm online song song SubDL/OpenSubtitles (key tuỳ chọn) cùng MySubs/OpenSubtitles v3 (không cần key) trong tab riêng từng nguồn, ô tìm bắt đầu trống (không tự điền tên trang), chọn dòng **Chính**/**Phụ** (tối đa 2 dòng), chỉnh lệch thời gian riêng từng dòng (bước 0.1 giây), bật **Dịch AI** cho dòng phụ với provider/model/effort riêng (mặc định theo tab AI, nút **Tải danh sách model** tường minh) và **Cài đặt phụ đề ngoài** ngay trong popover (bật/tắt, style riêng mặc định 125% độc lập phụ đề YouTube, **Cách đáy video** 0–50%, key SubDL/OpenSubtitles, **Xoá phụ đề đã lưu**); trang Cài đặt chính chỉ còn công tắc **Phụ đề ngoài**. Phụ đề đã chọn và cả hai offset tự khôi phục theo URL trang đã chuẩn hoá. Mở popover không gọi mạng; không đọc tiêu đề trang; file nạp từ máy không upload.
• Tra từ: bôi đen hoặc click đúp trong transcript, trong thanh phụ đề hoặc trên bất kỳ trang web nào; trong popup chỉ cần gõ từ/cụm vào ô tra nhanh. Từ đơn có phiên âm, definition, ví dụ; cụm/câu tới 500 ký tự chỉ lấy nghĩa VI, không gọi dictionary vô ích. Bôi chọn cụm từ hai từ trở lên khi đã cấu hình AI có thêm **Giải thích câu này**: bốn mục văn bản rõ ràng, mức CEFR A1–C2 tự khai (chỉ để dẫn prompt, không phải điểm), cache AI và nút **Giải thích khác**. Phát âm mặc định bằng giọng hệ thống; có thể bật Google Gemini TTS với 30 giọng, mặc định **Gemini 3.8 Flash-Lite TTS** (hoặc **Gemini 3.8 Flash TTS** chất lượng cao hơn), hoặc tải thêm Kitten TTS 2 Nano chạy trên máy với 10 giọng (model ~29 MB tải một lần từ Hugging Face) — khi đã tải, Kitten tự dùng nếu Google TTS tắt hoặc lỗi.
• /btw hỏi AI: hỏi nối tiếp theo video trong panel, hoặc hỏi nhanh trong popup mà không cần mở side panel. Popup không gửi bối cảnh video; chat theo video nằm trong panel. Bấm nút mic cạnh ô nhập để **nói** câu hỏi — dùng đúng engine Máy nghe của Luyện (mặc định trên máy, TinyASR tuỳ chọn, hoặc Gemini khi bật **Ưu tiên AI**), chữ chỉ ghép vào bản nháp và chưa gửi cho tới khi bạn bấm Gửi. **Tạo context luyện nói** soạn sẵn một đoạn để bạn chép sang app chat khác và nói chuyện về video đó.
• Âm thanh Google (tuỳ chọn): chữ live khi Luyện (mặc định `gemini-transcribe-live-1`, vẫn chọn được bản cũ `gemini-3.5-transcribe-live`) và câu hỏi `/btw` nói bằng giọng qua Gemini Live nếu bật **Ưu tiên AI**, và Google TTS cho tra từ với 30 giọng, mặc định **Gemini 3.8 Flash-Lite TTS** hoặc **Gemini 3.8 Flash TTS**. Engine on-device mặc định và TinyASR tuỳ chọn không gửi audio; không lưu audio hay transcript.

Cá nhân hoá

• Năm kiểu giao diện: Sổ tay (mặc định), Comic, Phòng thu, Tạp chí, Băng từ; kèm Sáng/Tối/Hệ thống.
• Phụ đề chỉnh riêng cho EN và VI: font, độ đậm, nghiêng, màu, cỡ chữ, kiểu viền và nền dùng chung.
• Bốn tab Cài đặt gọn gàng: Chung, Hiển thị (Bản dịch, Phụ đề, Transcript), Luyện tập, AI — dùng chung cho panel và popup.
• Bản dịch EN–VI chọn Tự động, On-device, YouTube hoặc AI. Tự động ưu tiên phụ đề VI có sẵn, rồi YouTube, rồi on-device; có thể bật **Ưu tiên AI trong Tự động**.

Riêng tư và miễn phí

• Không tài khoản RiffEcho, không server RiffEcho, không analytics, không quảng cáo.
• Settings, video đã lưu, tiến độ, transcript và bài học Mẫu câu nằm trong Chrome local storage.
• Panel trong trang là iframe extension cross-origin trên youtube.com; trang không đọc được nội dung panel hay storage.
• Các đường gửi text ra ngoài đều opt-in, chủ yếu khi bạn bấm — riêng dịch AI chỉ gửi câu đang học và câu xung quanh khi bạn chọn nguồn AI, hoặc bật **Ưu tiên AI trong Tự động** khi đang xem: tra từ (dictionaryapi.dev; nghĩa VI chạy on-device hoặc qua AI khi bạn chọn), dịch AI, giải thích câu, quiz hiểu bài (tối đa 5 câu vừa xem, chấm trên máy, không lưu điểm), /btw, bài học Mẫu câu và text Google TTS khi bạn bật rồi bấm loa. Kiểm tra key/hạn mức OpenCode Go chỉ gửi API key, không kèm nội dung học, khi mở Cài đặt → AI với OpenCode Go đã lưu key hoặc khi bạn bấm **Kiểm tra key**. Tìm/tải phụ đề ngoài (chỉ extension, trên trang khác) chỉ gửi khi bạn bấm **Tìm** hoặc chọn kết quả: tên phim bạn tự nhập (ô bắt đầu trống, không đọc tiêu đề trang) và lọc ngôn ngữ tới SubDL, OpenSubtitles, MySubs, OpenSubtitles v3 và Cinemeta (dò IMDb), rồi tải file từ đúng host nguồn; file nạp từ máy không upload; key SubDL/OpenSubtitles (nếu có) lưu local, không sync, không log. **Dịch AI** phụ đề ngoài mặc định tắt mỗi lần mở trang và không lưu; khi bật, chỉ câu phụ đề đang hiện + tối đa 3 câu kế (kèm câu liền trước/sau làm ngữ cảnh, không gửi metadata trang hay cả file) tới provider AI chọn riêng trong popover; câu dịch lưu trong cache AI dùng chung, xoá bằng **Xoá cache AI**; nút **Tải danh sách model** mới gửi request catalog model tới provider đang chọn (key vẫn ở background). Một đường audio opt-in: micro khi bạn bật **Ưu tiên AI** và ghi âm Luyện hoặc nói câu hỏi `/btw`; engine on-device mặc định và TinyASR tuỳ chọn không gửi audio. Hai đường tải model tĩnh tuỳ chọn, chỉ khi bạn bấm tải và không kèm nội dung học: TinyASR (~35 MB từ GitHub raw) và Kitten TTS (~29 MB từ Hugging Face); cả hai lưu trên máy và xoá được trong Cài đặt → Luyện tập. Luyện **Kiểm tra** chỉ so chữ trên máy và hành trình game lưu local ở `game:dictation` và `game:play`. AI dùng key OpenCode Go, Google Gemini của bạn hoặc endpoint OpenAI-compatible bạn tự cấu hình; API key lưu trên máy, không sync, không log; RiffEcho không lưu audio, transcript hay output TTS. Phụ đề ngoài đã chọn (Chính/Phụ) cùng cả hai offset lưu local theo URL trang đã chuẩn hoá trong IndexedDB của extension, xoá được trong popover hoặc bằng **Xoá phụ đề đã lưu** trong Cài đặt phụ đề ngoài.
• Mẫu câu chỉ gửi khi bạn bấm **Tạo bài học**, **Thêm câu**, **Tạo lại** hoặc **Thử lại**: tên video, kênh và tối đa 12.000 ký tự phụ đề, riêng **Thêm câu** kèm các câu bài đã có ở phần đó, tới provider AI bạn chọn cho Mẫu câu (có thể khác provider dịch). Bài học chỉ lưu trên máy (tối đa 50 video, không hết hạn; xoá bằng **Xoá bài học** hoặc khi xoá video, **Xoá cache AI** không đụng tới). Chép prompt không gửi gì.

RiffEcho miễn phí, mã nguồn mở (MIT), chạy trên Chrome 114+ tại youtube.com. Cần video có phụ đề tiếng Anh; video không có phụ đề vẫn luyện được thủ công bằng điểm A/B.
```

## Danh mục

Giáo dục (Education)

## Ngôn ngữ

Tiếng Việt (locale mặc định/primary). Bản tiếng Anh là locale phụ.

## Liên kết

- Trang chủ: <https://github.com/nam278/riffecho>
- Hỗ trợ: <https://github.com/nam278/riffecho/issues>
- Chính sách riêng tư: <https://nam278.github.io/riffecho/store/privacy-policy.html>

## Hình ảnh

Thứ tự upload (tối đa 5 screenshot 1280×800):

1. `store/assets/screenshot-hero.png` — YouTube + panel trong trang + phụ đề song ngữ
2. `store/assets/screenshot-drill.png` — Luyện nhắc lại: card một câu và hàng Câu trước / Câu sau / Bỏ qua
3. `store/assets/screenshot-dictation.png` — Nghe chép và diff từng từ
4. `store/assets/screenshot-lesson.png` — Mẫu câu: câu có thật trong video
5. `store/assets/screenshot-popup.png` — popup tra từ và /btw hỏi AI

Icon: `public/icon/128.png` (128×128).

Promo tile: `store/assets/promo-440x280.png`.

Ảnh thêm cho README (không upload lên store): `store/assets/screenshot-style.png` (Cài đặt → Hiển thị) và `store/assets/screenshot-quiz.png` (Quiz hiểu bài + Giải thích câu).

Nguồn/template để dựng lại bộ ảnh: `store/assets/source/`.
