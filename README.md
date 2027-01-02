# RiffEcho

Luyện nói tiếng Anh bằng những đoạn lời nói thật, ngắn — ngay trên YouTube.

RiffEcho lấy phụ đề của video, chia thành từng câu, rồi cho bạn luyện theo vòng lặp:

**Nghe mẫu → ghi âm nhắc lại / gõ lại → Kiểm tra bằng so khớp từng từ.**

Không tài khoản, không backend, không lưu bản ghi âm. Mọi thứ chạy ngay trong Chrome, cạnh video đang xem.

[![Video giới thiệu RiffEcho: xem, luyện nói, nghe chép, game Tây Du Ký, app điện thoại và năm giao diện](store/assets/promo-tour.webp)](https://github.com/nam278/riffecho/releases/download/promo-2026-12/riffecho-full-tour.mp4)

[Tải video giới thiệu đầy đủ (74 giây, có tiếng)](https://github.com/nam278/riffecho/releases/download/promo-2026-12/riffecho-full-tour.mp4) · [mã nguồn video](promo/README.md)

![RiffEcho trên YouTube: phụ đề song ngữ dưới player, panel trong trang và câu đang luyện](store/assets/screenshot-hero.png)

## Tính năng chính

### Bốn chế độ luyện

- **Xem** (mặc định) — Phát video liên tục như YouTube, transcript được highlight theo câu đang phát. Bấm vào câu để tua tới đó; tự cuộn theo câu (tắt được trong Cài đặt). Cuối panel có thẻ **Hỏi tôi 3 câu** (AI soạn 3 câu trắc nghiệm từ tối đa 5 câu bạn vừa xem, chấm Local, không lưu điểm).
- **Luyện** — Nghe một câu một lượt, video tự dừng, bấm **Ghi âm** để nhắc lại.
  - **Máy nghe** hiện transcript *đúng những gì engine nghe được* theo thời gian thực: mặc định bằng nhận dạng giọng nói ngay trên máy (audio không rời máy); có thể bật thêm **TinyASR** — engine nhận dạng trên máy tuỳ chọn, tải model tiếng Anh (~35 MB) một lần từ GitHub rồi xử lý hoàn toàn trên máy; hoặc bật **Ưu tiên AI** trong Cài đặt → Luyện tập để dùng Google Gemini.
  - Sau khi ghi xong, **Kiểm tra** so transcript với câu gốc bằng word diff — đây là khớp chữ của bản ghi âm, **không phải điểm phát âm**.
  - Video không có phụ đề vẫn luyện được bằng cách tự đặt đoạn A/B thủ công (khi đó không có Kiểm tra vì thiếu câu đích).
  - Câu dài có mẹo phát âm và nút chia cụm; phím tắt Space/S/A/D/Q/R khi panel có focus (Esc đóng card tra từ/giải thích).
- **Nghe chép** — Nghe một câu rồi gõ lại cả câu; đáp án hiện sau khi **Kiểm tra** hoặc **Xem đáp án**, kèm diff từng từ (`Đúng X/Y từ`, từ thừa, gần đúng). Chú thích không lời như `[music]` được bỏ qua khi chấm. Cuối video có tổng kết.
- **Mẫu câu** — Rút câu giao tiếp hay dùng và ngữ pháp có thật trong phụ đề, rồi nghe lại và nói theo. Cần cấu hình AI; chỉ tạo khi bạn bấm.
  - **Tạo bài học** cho tối đa 12 câu và 3 điểm ngữ pháp; **Thêm câu** lấy tiếp câu mới (mỗi video tối đa 60 câu, 15 ngữ pháp). Câu nào AI đưa ra mà phụ đề không có thì bị bỏ.
  - Mỗi thẻ có nghĩa tiếng Việt, **Nghe** đúng câu trong video; câu giao tiếp còn có **Luyện nói** (mở câu đó trong Luyện) và **Chép**.
  - **Chép prompt cho AI khác** để hỏi ChatGPT, Gemini hay Claude: app tự ghép, không gửi gì, dùng được cả khi chưa cài AI.
  - Provider, model và mức suy nghĩ riêng trong Cài đặt → Luyện tập → **Mẫu câu**, tách khỏi model dịch.

### Phụ đề trên trang & tra từ

- Thanh phụ đề đọc-only dưới player (mặc định) hoặc lồng trong video như caption YouTube — chỉnh được font, cỡ, màu, viền chữ cho cả EN lẫn VI trong Cài đặt → Hiển thị → Phụ đề.
- Bôi đen (hoặc click đúp) bất kỳ chữ tiếng Anh nào — trong transcript, phụ đề, hay trên mọi trang web — để tra nghĩa ngay tại chỗ. Từ đơn có phiên âm, định nghĩa, ví dụ; cụm/câu dài tới 500 ký tự chỉ lấy nghĩa tiếng Việt. Bôi cụm từ hai từ trở lên khi đã cấu hình AI để **Giải thích câu này** (bốn mục văn bản, mức CEFR A1–C2 tự khai chỉ để dẫn prompt, lưu cache AI, có **Giải thích khác**). Phát âm ưu tiên Google Gemini TTS nếu bật và có key, rồi Kitten TTS 2 Nano chạy trên máy nếu đã tải model (~29 MB từ Hugging Face, 10 giọng), cuối cùng là giọng hệ thống.
- Dịch EN–VI tuỳ chọn dưới mỗi câu: **Tự động** (phụ đề VI sẵn của YouTube → YouTube tự dịch → trên máy), hoặc chỉ dùng AI khi bạn bật **Ưu tiên AI**.
- **Phụ đề ngoài (extension)** trên mọi trang có `<video>` HTML5 ngoài YouTube (kể cả video trong iframe khác origin): nút ngang **Phụ đề** (icon Captions + nhãn, ở giữa mép trên video; chỉ hiện khi rê chuột vào video, focus bàn phím hoặc popover đang mở) mở popover ~480px nạp file `.srt`/`.vtt`/`.zip` (UTF-8/UTF-16 BOM, fallback Windows-1258/1252), tìm online song song **SubDL** (key tuỳ chọn), **OpenSubtitles** (key tuỳ chọn), **MySubs** và **OpenSubtitles v3** (keyless via Cinemeta) trong tab riêng từng nguồn. Ô tìm bắt đầu trống (không tự điền tên trang) và chỉ gọi mạng khi bấm **Tìm** hoặc chọn kết quả; chọn kết quả làm dòng **Chính**/**Phụ** (tối đa 2 dòng), chỉnh lệch thời gian riêng cho từng dòng (bước 0.1 giây, dương = trễ hơn), bật **Dịch AI** cho dòng phụ với provider/model/effort riêng (mặc định theo tab AI, effort trống = `low`, có nút **Tải danh sách model** tường minh; tắt mặc định mỗi lần mở trang). Nút bánh răng mở **Cài đặt phụ đề ngoài** trong popover: bật/tắt nút, style riêng mặc định 125% độc lập với phụ đề YouTube (preview, reset từng dòng/tất cả), **Cách đáy video** 0–50%, key SubDL/OpenSubtitles và **Xoá phụ đề đã lưu**; trang Cài đặt chính chỉ còn công tắc **Phụ đề ngoài**. Phụ đề đã chọn (file hoặc online) cùng cả hai offset tự khôi phục theo URL trang đã chuẩn hoá (bỏ hash/tracking/query phiên, giữ id có nghĩa) từ IndexedDB `riffecho-external-subtitle` (tối đa 20 trang, 10.000 cue, 5 MB/bản ghi, 25 MB tổng), kèm hint khi khôi phục. File nạp từ máy không được upload.

### Hỏi AI (`/btw`)

- Mở chat bằng nút **Hỏi AI** cạnh ô tra từ, hoặc gõ `/btw` trong ô đó.
- Trong panel: chat nối tiếp theo từng video, gửi kèm ngữ cảnh bạn chọn (mặc định chỉ gửi câu hỏi).
- Trong popup: hỏi nhanh không kèm video.
- Nút **mic** cạnh ô nhập để nói câu hỏi bằng giọng — dùng đúng engine **Máy nghe** của Luyện (mặc định trên máy, TinyASR tuỳ chọn, Gemini khi bật **Ưu tiên AI**), chữ chỉ ghép vào bản nháp và không tự gửi; tự dừng sau 30 giây.
- **Tạo context luyện nói**: AI viết một message để bạn chép và dán vào ChatGPT, Gemini hay Claude rồi luyện nói. Trong chat về video, nút này gửi tiêu đề, kênh, link video và trích transcript; trong chat không có video, nó gửi một tình huống đời thường ngẫu nhiên.
- Mặc định **tắt**; không lưu lịch sử chat hay audio/transcript.

### Game Tây Du Ký (tuỳ chọn, chạy local)

Nghe chép và Luyện cùng chơi một hành trình trên máy: **3 quyển × 81 kiếp nạn**, boss mỗi 9 kiếp nạn cần nhiều câu mới hạ, mỗi kiếp một thẻ ngộ, trang chân kinh khi hạ boss, XP không bao giờ giảm, **Hành trình**, **Tàng Kinh Các**, **Thỉnh Kinh** mở quyển mới và ảnh chia sẻ PNG. Game chỉ là lớp trình bày trên kết quả Kiểm tra sẵn có — tắt game trong Cài đặt thì mọi thứ vẫn hoạt động, Tàng Kinh Các vẫn đọc được.

### Hai cách mở panel

- **Side panel Chrome** (mặc định), hoặc
- **Dock ngay trong trang YouTube** qua popup → **Hiện trên trang** (kéo rộng 320–560px).

Chỉ một panel hoạt động tại một thời điểm. Icon trên thanh công cụ mở popup Cài đặt nhanh + tra từ + `/btw`, không phải bản thu nhỏ của panel luyện.

## Cách dùng nhanh

1. Mở một video YouTube có phụ đề tiếng Anh.
2. Bấm icon RiffEcho → **Mở side panel** (hoặc **Hiện trên trang**).
3. Chọn chế độ **Xem**, **Luyện**, **Nghe chép** hay **Mẫu câu** rồi luyện theo câu hiện tại.

> Chưa có phụ đề? Panel vẫn mở được: chọn **Luyện** và tự đặt đoạn A/B thủ công.

## Riêng tư — tóm tắt

Mặc định **không có gì rời máy**. Các đường ra ngoài sau đây đều opt-in, chỉ gửi đúng nội dung của tính năng đó:

| Tính năng | Gửi đi đâu | Khi nào |
| --- | --- | --- |
| Tra từ | Từ/cụm bạn chọn → `dictionaryapi.dev` (nghĩa VI qua AI khi nguồn dịch là AI) | Bạn bôi chọn để tra |
| Dịch AI | Câu đang xem + câu trước và câu sau (ngữ cảnh) + tối đa 3 câu kế tiếp → provider AI bạn chọn | Nguồn AI được bật / bật Ưu tiên AI |
| `/btw` | Câu hỏi + ngữ cảnh bạn chọn (hoặc lịch sử chat trong popup) → provider AI; nút **Tạo context luyện nói** gửi tiêu đề, kênh, link video và trích transcript (không có video thì một tình huống ngẫu nhiên) | Bạn bật `/btw` rồi gửi hoặc bấm nút |
| Giải thích câu (extension) | Đúng cụm từ hai từ trở lên bạn bôi chọn trong panel Học, thanh phụ đề dưới player hoặc trên trang đang bật tra từ toàn trang (kể cả cụm nằm trong thẻ tra từ đang mở) → provider AI bạn đã cấu hình; mức tự khai A1–C2 (nếu có) chỉ là chỉ dẫn trong prompt | Chỉ khi bạn bấm **Giải thích câu này** / **Giải thích khác** và AI đã cấu hình (chưa cấu hình thì bôi chọn vẫn tra từ như cũ) |
| Quiz hiểu bài (extension + mobile) | Tối đa 5 câu tiếng Anh bạn vừa xem trong **Xem** → provider AI bạn đã cấu hình | Chỉ khi bạn bấm **Hỏi tôi 3 câu** hoặc **Hỏi bộ khác**; kết quả và số đúng chấm trên máy, không lưu |
| Tìm/tải phụ đề ngoài (extension, trang có video ngoài YouTube) | Tên phim bạn tự nhập + lọc ngôn ngữ → SubDL (`api.subdl.com`), OpenSubtitles chính thức (`api.opensubtitles.com`), MySubs (`mysubs.org`), OpenSubtitles v3 (`opensubtitles-v3.strem.io`) và Cinemeta (`v3-cinemeta.strem.io`, dò IMDb); chọn kết quả thì tải file từ host nguồn (`dl.subdl.com`, `*.opensubtitles.com`, `mysubs.org`, `*.strem.io`). Key SubDL/OpenSubtitles (nếu có) lưu local, không sync, không log, chỉ gửi tới đúng provider trong request | Chỉ khi bạn bấm **Tìm** trong popover **Phụ đề** hoặc chọn một kết quả để tải/đổi Chính/Phụ; mở popover, xem **Cài đặt** hoặc nạp file không gọi mạng và không đọc tiêu đề trang |
| Dịch AI phụ đề ngoài (extension) | Câu phụ đề đang hiện + tối đa 3 câu kế (kèm câu liền trước/sau làm ngữ cảnh; không gửi metadata trang hay cả file) → provider AI chọn riêng trong popover **Phụ đề** (mặc định theo tab AI; dùng key sẵn có của provider đó). Bấm **Tải danh sách model** chỉ gửi request catalog metadata tới provider đang chọn (key vẫn ở background) | Chỉ khi bạn bật **Dịch AI** trong popover (mặc định tắt mỗi lần mở trang, không lưu) và có câu đang hiện; hoặc khi bạn bấm **Tải danh sách model**. Tắt thì không gửi gì |
| Mẫu câu (bài học) | Tên video, kênh và tối đa 12.000 ký tự phụ đề; với **Thêm câu** kèm câu và mẫu ngữ pháp bài đã có ở phần đó → provider AI chọn cho Mẫu câu (có thể khác provider dịch) | Chỉ khi bạn bấm **Tạo bài học**, **Thêm câu**, **Tạo lại** hoặc **Thử lại**. **Chép prompt cho AI khác** không gửi gì |
| Google TTS | Chữ cần phát âm → Google Gemini | Bật Google TTS rồi bấm loa; tắt thì không gọi mạng, dùng Kitten TTS đã tải hoặc giọng hệ thống |
| Kiểm tra hạn mức OpenCode Go (extension + mobile) | API key OpenCode Go đã lưu → `opencode.ai/inference/go/v1/usage` (không gửi văn bản/audio) | Mở Cài đặt → AI khi đang chọn OpenCode Go và đã lưu key, hoặc bấm **Kiểm tra key** |
| Máy nghe bằng AI | Audio của take đang ghi hoặc câu hỏi `/btw` đang nói → Google Gemini Live | Bật **Ưu tiên AI** rồi ghi âm hoặc bấm mic nói câu hỏi |
| Model TinyASR (tuỳ chọn, extension + mobile) | Hai file model tĩnh (~35 MB) → `raw.githubusercontent.com` (không kèm audio hay văn bản học) | Bật **Dùng TinyASR** hoặc bấm **Tải model TinyASR** trong Cài đặt → Luyện tập; nhận dạng sau đó chạy hoàn toàn trên máy |
| Model Kitten TTS (tuỳ chọn, extension + mobile) | Bảy file model tĩnh (~29 MB) → `huggingface.co` (không kèm audio hay văn bản học) | Bấm **Tải model Kitten** trong Cài đặt → Luyện tập; sau đó phát âm chạy hoàn toàn trên máy, không gọi mạng |
| Tìm video, kênh và playlist trên YouTube (mobile) | Từ khoá bạn gõ; mã kênh hoặc `@handle` của kênh, mã của playlist bạn mở → YouTube (ảnh thu nhỏ và avatar tải từ máy chủ ảnh của YouTube) | Ở Home của app mobile: bấm **Tìm**, chọn **Kênh** hoặc **Playlist**, chạm một kênh hay playlist, **Xem thêm**, bấm video trước/kế hoặc danh sách dưới video trong Player, mở link kênh/playlist bạn dán, hoặc chạm một playlist đang học trong Gần đây |
| Tự chuyển video (mobile, mặc định tắt) | Mã kênh hoặc mã playlist của video đang xem (sau hàng chờ: của video xem trước hàng chờ), mã video tiếp theo (để lấy phụ đề); mã video đang xem (hoặc video xem trước hàng chờ) khi app chưa biết kênh của nó → YouTube | Chỉ khi bật **Tự chuyển video**: hết video ở Xem thì app **tự hỏi**, không cần chạm |
| Hàng chờ (mobile) | Mã video đầu hàng chờ (để lấy phụ đề) → YouTube | Bạn tự xếp video bằng **Thêm vào hàng chờ** (lúc xếp không gửi gì): hết video ở Xem thì app **tự tải** video kế trong hàng, cả khi **Tự chuyển video** đang tắt |
| Trình duyệt dịch — tìm kiếm (mobile) | Từ khoá bạn gõ → trang kết quả Google tải trong WebView của app (không gọi API tìm kiếm nào, không có key) | Gõ từ khoá vào ô thông minh ở tab **Trình duyệt** rồi bấm **Mở** |
| Trình duyệt dịch — tải bài (mobile) | Trang bài (+ tài nguyên nhúng của trang) tải từ nhà xuất bản trong WebView của app | Chạm kết quả/preset, dán địa chỉ, hoặc mở lại từ lịch sử đọc |
| Trình duyệt dịch — Dịch đoạn / Giải thích câu (mobile) | Đúng đoạn vừa chạm / đúng cụm từ hai từ trở lên bạn bôi chọn / câu đang học ở phần Học / đúng đoạn đã chụp khi bấm chip Giải thích → provider AI bạn đã cấu hình; mức tự khai A1–C2 (nếu có) chỉ là chỉ dẫn trong prompt | Dịch: chỉ khi nguồn hiệu lực là AI theo rule 11 (chọn AI, hoặc Tự động + **Ưu tiên AI**). Giải thích: chỉ khi bạn bấm **Giải thích câu này** (nút trên câu đang học, chip Giải thích ở từng đoạn đọc, hoặc bôi chọn cụm từ hai từ trở lên) và AI đã cấu hình |
| Trình duyệt dịch — loa từng đoạn (mobile) | Văn bản đoạn bạn chạm → Google Gemini TTS | Chỉ khi bật **Google TTS** trong Cài đặt → Luyện tập rồi bấm chip loa (tắt thì không gọi mạng, đọc bằng Kitten TTS nếu đã tải model hoặc giọng trên máy) |
| Trình duyệt dịch — Hỏi AI nhanh (`/btw`) (mobile) | Câu hỏi bạn gửi trong quick chat + lịch sử chat trong phiên (không kèm video/bài) → provider AI bạn đã cấu hình | Chỉ khi bật `/btw`, đã cấu hình và bạn bấm gửi; chưa bật/chưa cấu hình chỉ hiện hint, không gửi gì |

Những điều còn lại luôn ở trên máy:

- Transcript, tiến độ, game, bản dịch on-device/YouTube: lưu trong `chrome.storage.local`.
- Bài học **Mẫu câu** chỉ lưu trên máy: tối đa 50 video (mobile 100), bài lâu không mở nhất bị bỏ trước, không hết hạn theo ngày; xoá bằng **Xoá bài học** hoặc khi xoá video, kể cả khi app bỏ video đã lưu lâu không mở nhất để lấy chỗ. **Xoá cache AI** không đụng tới bài học.
- API key AI (nếu có) lưu local, **không sync, không mã hóa** — ai mở được profile Chrome là đọc được; extension không log key. Key SubDL và OpenSubtitles của phụ đề ngoài cũng lưu local, không sync, không log; key chỉ nằm trong background, không được trả về content script. Dịch AI phụ đề ngoài lưu câu đã dịch trong cache `ai-answer` dùng chung, xoá bằng **Xoá cache AI**.
- Phụ đề ngoài đã chọn (online hoặc file máy) cùng hai offset (chính/phụ) lưu local theo URL trang đã chuẩn hoá trong IndexedDB của extension (`riffecho-external-subtitle`), xoá được theo trang trong popover hoặc bằng **Xoá phụ đề đã lưu** trong Cài đặt phụ đề ngoài; bật/tắt, style riêng, vị trí dưới và cấu hình Dịch AI riêng nằm trong settings local; không upload đi đâu.
- Không lưu audio/transcript/bản ghi; không chấm phát âm bằng AI; không có tài khoản RiffEcho hay máy chủ nào.
- Model TinyASR (nếu bật) và model Kitten TTS (nếu tải) lưu trên máy trong IndexedDB của trình duyệt/WebView; xoá bằng **Xoá model TinyASR** / **Xoá model Kitten** trong Cài đặt → Luyện tập. Không lưu audio/transcript/output TTS khi dùng các engine này.
- Panel dock trong trang là iframe cross-origin: trang YouTube không đọc được nội dung panel hay dữ liệu của extension.
- App mobile: mỗi playlist đang học được nhớ trên máy (mã và tên playlist, kênh, số video, video đang học cùng vị trí, lần mở cuối; tối đa 10, không lưu danh sách video), xoá ở dòng của nó hoặc bằng **Xoá toàn bộ dữ liệu**. App mobile cũng nhớ dòng đã ghim trên trang Học (`mobile:pins`: mã video tối đa 300, mã playlist tối đa 10); bỏ ghim hoặc xoá dòng thì pin mất, **Xoá toàn bộ dữ liệu** xoá sạch.
- App mobile: lịch sử đọc của **Trình duyệt dịch** (tiêu đề, URL, nguồn, thời điểm mở; tối đa 30 mục) lưu ngay trên máy và xoá được từng mục/toàn bộ (xoá toàn bộ dữ liệu trong Cài đặt cũng xoá key này); toàn văn bài và audio không được lưu. Bản dịch đoạn và câu trả lời giải thích đã xong nằm trong **cache AI** có giới hạn trên máy (90 ngày, tối đa 2.000 câu trả lời), xoá bằng **Xoá cache AI** trong Cài đặt. Ẩn quảng cáo trên trang bài chỉ là `display:none` sau khi tải — không chặn request. **Phát nền ở Xem** là tùy chọn opt-in mặc định tắt, chỉ giữ audio local (audio session iOS / foreground service + thông báo Android, xin quyền thông báo khi bật) — không gửi dữ liệu đi.

## Giao diện

| **Luyện (repeat-after)** | **Nghe chép** |
| --- | --- |
| ![Nghe mẫu một câu rồi ghi âm](store/assets/screenshot-drill.png) | ![Gõ lại câu đang nghe và chấm theo từng từ](store/assets/screenshot-dictation.png) |

| **Mẫu câu** | **Popup: tra từ + hỏi AI** |
| --- | --- |
| ![Câu giao tiếp có thật trong video, nghe lại và nói theo](store/assets/screenshot-lesson.png) | ![Tra từ và /btw hỏi nhanh ngay trong popup](store/assets/screenshot-popup.png) |

| **Cài đặt: bốn tab Chung, Hiển thị, Luyện tập, AI** | **Quiz hiểu bài và giải thích câu** |
| --- | --- |
| ![Bốn tab Cài đặt với bản dịch, phụ đề và transcript](store/assets/screenshot-style.png) | ![Quiz 3 câu và phần giải thích câu trên thanh phụ đề](store/assets/screenshot-quiz.png) |

## Ứng dụng mobile

Bản **iOS/Android** dùng chung một app trong [`mobile/`](mobile/) (Capacitor, dùng chung logic và giao diện với extension), hiện ở pha P4 và **chưa phát hành trên store**. Ảnh chụp màn hình mobile (dùng chung cho cả iOS lẫn Android) nằm ở [`store/mobile/`](store/mobile/):

| **Xem: phụ đề EN/VI + highlight** | **Luyện: nghe mẫu / ghi âm** |
| --- | --- |
| ![Màn Xem trên mobile với phụ đề song ngữ](store/mobile/xem.png) | ![Màn Luyện trên mobile với thẻ một câu](store/mobile/luyen.png) |

| **Nghe chép: gõ lại + diff từng từ** | **Mẫu câu: câu có thật trong video** |
| --- | --- |
| ![Màn Nghe chép trên mobile với kết quả đúng từng từ](store/mobile/nghe-chep.png) | ![Màn Mẫu câu trên mobile với thẻ câu giao tiếp](store/mobile/mau-cau.png) |

| **Hành trình Tây Du Ký** | **Học: tìm video, học tiếp** |
| --- | --- |
| ![Màn Hành trình trên mobile với các chặng và đồng hành](store/mobile/hanh-trinh.png) | ![Màn Học trên mobile với ô tìm YouTube và video đang học](store/mobile/home.png) |

Mẫu câu có trên mobile như extension; video không có phụ đề vẫn mở được Mẫu câu để chép prompt. Trên mobile, bấm **Dừng** khi đang soạn thì app thôi chờ, nhưng lượt đã gửi có thể vẫn tính vào hạn mức AI.

Trên mobile còn có tab **Trình duyệt** (trang đầy đủ: **Trình duyệt dịch**) để đọc báo tiếng Anh trong app: một ô nhập thông minh (gõ từ khoá thì mở trang kết quả Google ngay trong app, dán địa chỉ thì mở thẳng trang gốc trong WebView), 6 nguồn đọc sẵn (VOA Learning English, BBC Learning English, Guardian, Tuổi Trẻ News, Vietnam News, VnExpress International), chạm/bôi đen để tra từ như các màn khác, nút **Dịch**, chip loa và chip **Giải thích** theo từng đoạn (khi AI đã cấu hình), cùng **Giải thích câu này** khi bạn bôi chọn cụm từ hai từ trở lên và đã cấu hình AI, quick chat **Hỏi AI** (`/btw`, không kèm video/bài) ở header, cùng lịch sử đọc tối đa 30 bài lưu trên máy. Trang gốc là bề mặt đọc duy nhất; bài tải lỗi trong app thì có nút mở bằng trình duyệt hệ thống. Các đường mạng liên quan nằm trong bảng Riêng tư ở trên.

Mobile còn có tùy chọn **Phát nền ở Xem** (Cài đặt → Chung, mặc định tắt): bật để video đang phát ở Xem tiếp tục ra tiếng khi ẩn app/khoá máy; trên Android có thông báo **Mở ứng dụng**/**Dừng** và xin quyền thông báo khi bật. Luyện, Nghe chép và Mẫu câu vẫn dừng khi xuống nền. Khi đang bật, app cũng cố chuyển sang video tiếp và giữ hẹn giờ tắt lúc khoá máy; phần này chưa kiểm trên máy thật, điện thoại chặn phát video tiếp thì app dừng và báo khi bạn mở lại.

Trên trang Học, mỗi dòng video và playlist có nút **ghim** (chỉ mobile): dòng đã ghim được đẩy lên đầu, lưu trên máy (`mobile:pins`), bỏ ghim hoặc xoá dòng thì mất.

Mobile còn có **Tự chuyển video** (Cài đặt → Chung, mặc định tắt): hết video ở Xem thì sau 5 giây phát video kế tiếp của playlist, hoặc của cùng kênh; bấm **Huỷ** để ở lại. Hết playlist thì dừng. Video bạn đã **Thêm vào hàng chờ** (chỉ giữ trong phiên mở app, tối đa 50) được phát trước, cả khi công tắc đang tắt.

**Hẹn giờ tắt** (mobile, ở Xem): nút trăng cạnh **Dịch**/**Giải thích** hẹn 15, 30, 45, 60 phút hoặc hết video này; tới giờ thì dừng ở cuối câu và không sang video kế. Giờ hẹn chỉ giữ trong phiên mở app.

Chi tiết: [`docs/product-truth/projects/riff/mobile-spec.md`](docs/product-truth/projects/riff/mobile-spec.md).

## Yêu cầu

- Chrome / Edge 114+ (cần Side Panel API; một số tính năng panel in-page cần Chrome 116+ trở lên).
- Khi phát triển extension: Node 20+ và pnpm. Riêng mobile cần Node 24 + JDK 21.

## Phát triển

Extension:

```bash
pnpm install
pnpm dev        # nạp bản dev từ .output/chrome-mv3-dev
pnpm build      # bản production ở .output/chrome-mv3
pnpm zip        # đóng gói .output/riff-<version>-chrome.zip
pnpm test       # Vitest
pnpm run compile
```

Mobile (Node 24):

```bash
cd mobile
npm install
npm test
npm run build
```

Mỗi PR/push đều được GitHub Actions kiểm tra tự động (extension + mobile + Android). Gắn tag `v*` khớp version trong `package.json` sẽ đóng gói zip extension; tag `mobile-v*` khớp version `mobile/package.json` sẽ đóng gói APK Android — mỗi tag tạo GitHub Release riêng.

## Tài liệu

- Bản đồ tài liệu: [`docs/README.md`](docs/README.md)
- Design spec: [`docs/product-truth/projects/riff/design-spec.md`](docs/product-truth/projects/riff/design-spec.md)
- Workflow và gate cho agent: [`AGENTS.md`](AGENTS.md)

## Chrome Web Store

Bộ package để submit nằm trong [`store/`](store/) — thứ tự upload xem ở [`store/README.md`](store/README.md):

- **Listing:** [`store/listing-vi.md`](store/listing-vi.md) (chính) và [`store/listing-en.md`](store/listing-en.md)
- **Privacy policy:** [`store/privacy-policy.md`](store/privacy-policy.md) — bản public: <https://nam278.github.io/riffecho/store/privacy-policy.html>
- **Privacy practices:** [`store/privacy-practices.md`](store/privacy-practices.md)
- **Checklist submit:** [`store/submission-checklist.md`](store/submission-checklist.md)

Package hiện tại là **1.50.0** (`pnpm zip`). Trước khi upload bản mới, kiểm tra trạng thái duyệt trong Chrome Web Store Developer Dashboard.

## License

[MIT](LICENSE) © 2026 Nam
