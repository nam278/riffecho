# RiffEcho

Luyện nói tiếng Anh bằng những đoạn lời nói thật, ngắn — ngay trên YouTube.

RiffEcho là extension Chrome: mở video → panel lấy caption và chia câu → nghe một riff → ghi âm nhắc lại → nghe lại và **Kiểm tra** bằng word diff. Panel luyện chạy trong **side panel Chrome** hoặc **dock ngay trong trang YouTube** (popup → **Hiện trên trang**); cả hai là cùng một app, chỉ một surface hoạt động. Bật bản dịch EN–VI để hiểu nghĩa từng câu; chuyển sang **Xem** để phát liên tục với transcript highlight và bấm câu để tua; chuyển sang **Nghe chép** để nghe từng câu và gõ lại, được chấm theo từ. Nghe chép và Luyện cùng chơi một hành trình **Tây Du Ký** local (81 kiếp nạn, 9 chặng, boss mỗi chặng); mỗi lần **Thỉnh Kinh** mở một **quyển** mới — Quyển 1, rồi Quyển 2 "Hậu Thỉnh Kinh", rồi Quyển 3 "Truyền Kinh", mỗi quyển có chặng, boss, truyện và dòng ngộ riêng (Quyển 2 ở v1.34, Quyển 3 ở nhánh v1.35; chưa phát hành). **Luyện** có **Máy nghe**: mặc định Chrome nhận dạng ngay trên máy (audio không rời máy), hoặc bật **Ưu tiên AI** trong Cài đặt → Nói để dùng Google Gemini — chữ hiện theo thời gian thực trong lúc ghi âm, đúng những gì engine nghe được, không phải điểm. Bôi đen một từ/cụm trong transcript, trong thanh phụ đề hoặc trên bất kỳ trang web nào để tra nghĩa ngay tại chỗ. Popup mở bằng icon trên thanh công cụ có ô tra từ nhanh (gõ từ/cụm) và `/btw` hỏi AI không kèm video. Phụ đề trên trang mặc định nằm dưới player; bật **Phụ đề trong video** trong Cài đặt → Phụ đề để đưa vào player như caption YouTube, đồng thời chỉnh font/weight/italic/màu/cỡ/viền cho EN và VI cùng nền.

![RiffEcho trên YouTube: phụ đề song ngữ dưới player, panel trong trang và câu đang luyện](store/assets/screenshot-hero.png)

## Chế độ

- **Xem** — video phát liên tục bằng control của YouTube; panel hiện transcript + bản dịch, highlight câu đang phát, tự cuộn theo câu (bật/tắt trong Cài đặt), bấm một câu để tua tới đó và phát tiếp. Không ghi âm, không tự lặp. Đây là chế độ mặc định.
- **Luyện** — repeat-after: nghe một riff đúng một lượt, video dừng, rồi bấm **Ghi âm** để nhắc lại; card một câu cho **Nghe mẫu**, **Nghe giọng mình**, **Thử lại**, **Kiểm tra** cùng hàng **Câu trước / Câu sau / Bỏ qua**, một take mỗi lần. Không caption vẫn luyện được bằng A/B thủ công (không có **Kiểm tra** vì thiếu câu đích). Card có **Máy nghe** hiện chữ trong lúc nói: mặc định Chrome nhận dạng trên máy và audio không rời máy (cần gói tiếng Anh, tải trong Cài đặt → Nói); bật **Ưu tiên AI** + có key Google Gemini thì audio của take stream lên Gemini Live để hiện chữ. Sau khi chữ chốt, **Kiểm tra** so chữ đó với câu đích bằng đúng word-level diff của Nghe chép — text-match, không phải điểm phát âm — và cộng một lượt game Tây Du Ký dùng chung với Nghe chép (dedupe theo video+câu trong phiên panel). Không lưu audio/transcript/diff.
- **Nghe chép** — nghe một câu rồi gõ lại cả câu; chữ và bản dịch bị ẩn tới khi **Kiểm tra** hoặc **Xem đáp án**. Kết quả là word-level diff với `Đúng X/Y từ`, `gần đúng` và `từ thừa`; chú thích không lời `[music]`/`♪…♪` được bỏ qua khi so khớp nhưng vẫn hiện trong đáp án; **Thử lại**/**Câu sau**, toggle **Bỏ qua từ thừa đầu/cuối** (mặc định bật, trong **Cài đặt → Thiết lập chung**) và **tổng kết** cuối video. Phiên theo video chỉ sống trong bộ nhớ panel: không lưu lịch sử/kết quả, không chấm phát âm, không AI grading.

**Hai surface:** panel luyện nằm trong **side panel Chrome** hoặc **dock bên phải trang YouTube** bằng **Hiện trên trang** trong popup (chỉ khi tab đang mở là video `/watch`). Panel in-page dùng đúng app side panel, full chiều cao, kéo rộng 320–560px và nhớ width; đóng hoặc rời watch page thì panel tự đóng, không tự mở khi vào video. Chỉ một surface chạy tại một thời điểm: side panel Chrome chuyển sang trạng thái “Đang mở trên trang” khi panel in-page đang dùng. Nếu YouTube chặn micro trong iframe (Permissions-Policy), panel hướng dẫn **Ghi trong side panel Chrome**; on-device translation vẫn chạy trong panel in-page nhờ iframe mang `allow="microphone; translator; on-device-speech-recognition"`.

Popup từ icon là **Cài đặt nhanh + tra từ/`/btw`**, không phải bản thu nhỏ của panel luyện: không có drill/loop/ghi âm, không điều khiển player. Popup dùng chung năm tab với dialog trong panel — **Thiết lập chung → Dịch → Phụ đề → Nói → AI** — và có hai nút **Mở side panel** / **Hiện trên trang**. Tab **Dịch** chỉ probe readiness khi được mở; mở popup, tra từ hay chat không đọc player/caption.

Bản dịch EN–VI là tuỳ chọn, mặc định tắt; nguồn **Tự động / On-device / YouTube / AI**. **Tự động** thử YouTube trước — track VI có sẵn nếu bật **Ưu tiên phụ đề VI có sẵn** (mặc định bật), không có thì `tlang=vi` — rồi mới fallback on-device khi YouTube lỗi hoặc thiếu cue. Bật **Ưu tiên AI trong Tự động** (mặc định tắt) để chèn AI sau track VI có sẵn và trước `tlang=vi`/on-device; AI lỗi hoặc chưa có key sẽ fallback kèm hint. Nguồn AI là BYOK: mặc định dùng **Google Gemini** với key AI Studio (model `gemini-3.5-flash-lite`), hoặc chuyển sang **OpenCode Go** với API key, hoặc preset **Tự cấu hình (OpenAI-compatible)** với Base URL + Model ID (key tuỳ chọn) trong **Cài đặt → AI**; OpenCode Go có catalog model + effort + usage, Gemini có catalog tĩnh (Flash-Lite/Flash/Hydrogen) + effort nhưng không có usage, endpoint tự cấu hình thì không có catalog/effort. Chỉ câu đang chọn, câu trước đó làm ngữ cảnh và tối đa 3 câu kế tiếp trong panel hoặc trên thanh phụ đề được dịch trước trong một batch (ở Nghe chép, chỉ câu đã kiểm tra/xem đáp án và không gửi câu trước). Năm kiểu giao diện **Sổ tay (mặc định) / Comic / Phòng thu / Tạp chí / Băng từ**, chế độ **Sáng / Tối / Hệ thống**, tự cuộn, bật/tắt + nguồn dịch, trigger tra từ nằm trong **Cài đặt** (bánh răng ở header). Theme, năm tab, lookup và bản dịch áp dụng ngay và lưu trên máy.

**Tra từ:** bôi đen text tiếng Anh trong transcript, trong đáp án Nghe chép đã mở, trong thanh phụ đề hoặc trên bất kỳ trang web nào (click đúp một từ cũng tra được; bật/tắt trong Cài đặt); trong popup, gõ từ/cụm vào ô tra nhanh (không bật selection/click đúp). Từ đơn có phiên âm, definition, ví dụ; cụm/câu tới **500 ký tự** chỉ lấy nghĩa VI và bỏ qua dictionary. Phát âm mặc định bằng TTS trên máy; bật **Google TTS** trong Cài đặt → AI để chọn 1 trong 30 giọng và model Flash-Lite/Flash, lỗi hoặc thiếu key tự fallback về giọng máy. Nghĩa VI lấy từ AI khi bạn chọn nguồn AI hoặc bật **Ưu tiên AI trong Tự động**, còn lại chạy on-device nếu gói đã có; không tự tải gói, không gọi AI ngầm. Kết quả cache trong phiên. Chữ đã chọn được gửi tới `dictionaryapi.dev` (và provider AI khi lookup dùng AI); có thể tắt trong **Cài đặt → Thiết lập chung**. Tra trên mọi trang cần quyền đọc trang khi cài; tắt toggle thì card không dựng và không có yêu cầu tra nào từ trang.

**Âm thanh Google (tuỳ chọn):** **Máy nghe** mặc định chạy Chrome trên máy; bật **Ưu tiên AI** trong **Cài đặt → Nói** để stream audio take lên Gemini Live, và chọn model `gemini-3.5-transcribe-live` khi engine đó bật. Ngoài live transcript, bật Google TTS trong **Cài đặt → AI** để lookup card phát giọng Gemini; chọn giọng và model tuỳ ý. Cả hai chỉ chạy khi bật/có key; RiffEcho không lưu audio, transcript hay output TTS và không thêm host/permission.

**Bản dịch AI (tuỳ chọn):** khi chọn nguồn AI hoặc bật **Ưu tiên AI trong Tự động**, chỉ text của riff đang chọn, câu EN ngay trước làm ngữ cảnh và tối đa 3 câu kế tiếp trong panel hoặc trên thanh phụ đề được gửi tới provider đang cấu hình (ở Nghe chép, chỉ câu đã kiểm tra/xem đáp án và không gửi câu trước). Provider mặc định là **Google Gemini** (`gemini-3.5-flash-lite`); vẫn chọn được **OpenCode Go** hoặc endpoint **Tự cấu hình** bạn lưu; manifest chỉ xin quyền với đúng origin khi bạn bấm **Lưu endpoint** (OpenCode và Gemini dùng host cố định). API key (nếu có) và Base URL lưu trong `chrome.storage.local` trên máy, không sync và không mã hoá — ai mở được profile Chrome có thể đọc; không bị log. Bản dịch AI cache theo video trên máy (TTL 30 ngày, tối đa 50 video/2.000 entry mỗi video) và xoá được trong **Cài đặt → AI**. Nguồn `Tự động` chỉ dùng AI khi bật **Ưu tiên AI trong Tự động**; nguồn AI tường minh lỗi không tự fallback.

**Hỏi AI bằng `/btw` (tuỳ chọn, mặc định tắt):** bật trong **Cài đặt → AI**, rồi gõ `/btw` hoặc `/btw câu hỏi` trong ô tra từ. Trong panel, chat nối tiếp **theo từng video**: chọn ngữ cảnh **Không / Câu này / Cả video** một lần cho cả cuộc chat, mặc định chỉ gửi câu hỏi; **System prompt `/btw`** sửa được trong **Cài đặt → AI**, đóng băng theo cuộc chat và **New chat** mới nhận prompt mới. Trong popup, `/btw` là chat nhanh **không kèm video**, dùng prompt nhanh cố định, chỉ gửi câu hỏi + lịch sử chat và sống trong bộ nhớ popup. Cả hai giữ tối đa 12 lượt gần nhất; câu hỏi/trả lời không được lưu vào storage, không dùng cache bản dịch và không nằm trong lịch sử. Dùng đúng provider/key/model/effort AI đang cấu hình; Dừng, Cuộc trò chuyện mới hoặc đổi video sẽ huỷ request trong panel, đóng popup huỷ request popup.

Transcript, bản ghi, tiến độ, bản dịch on-device/YouTube vẫn nằm trên máy — không tài khoản RiffEcho, không backend. Bốn đường text ra ngoài — tra từ, bản dịch AI, `/btw` và text Google TTS khi bạn bật rồi bấm loa — đều opt-in và có disclosure (provider AI mặc định là Google Gemini, hoặc OpenCode Go/endpoint bạn tự cấu hình và cấp quyền); prompt `/btw` tuỳ chỉnh trong panel cũng được gửi cùng request và chỉ lưu local. Thêm một đường audio opt-in: chỉ khi bạn bật **Ưu tiên AI** và bấm ghi một take Luyện, micro mới stream tới Gemini Live; engine on-device mặc định không gửi audio và không gọi token. Token ngắn hạn do background mint, key không nằm trong URL WebSocket, không lưu audio/transcript. Panel in-page là iframe extension cross-origin trên `youtube.com`: trang không đọc được nội dung panel hay `chrome.storage.local`, WAR chỉ mở `sidepanel.html` cho YouTube và không thêm permission/host permission/outbound path. Nháp và kết quả Nghe chép chỉ nằm trong bộ nhớ panel, không lưu storage và không gửi đi; bản dịch/tra từ cho câu Nghe chép chỉ chạy sau khi kiểm tra hoặc xem đáp án, và ô tra từ cố định cùng `/btw` không xuất hiện trong mode này. Luyện **Kiểm tra** chỉ so chữ **Máy nghe** đã nghe với câu đích bằng word diff trên máy; kết quả diff, audio và transcript không được lưu hay gửi đi, còn hành trình game chỉ ghi `game:dictation` trong `chrome.storage.local`.

Nói đuổi (shadowing đồng thời) vẫn ở roadmap.

## Giao diện

| **Popup: tra từ + hỏi AI** | **Luyện (repeat-after)** |
| --- | --- |
| ![Tra từ và /btw hỏi nhanh ngay trong popup](store/assets/screenshot-popup.png) | ![Phát một riff, ghi âm rồi so với bản gốc](store/assets/screenshot-drill.png) |

| **Nghe chép** | **Phụ đề** |
| --- | --- |
| ![Gõ lại câu đang nghe và chấm theo từng từ](store/assets/screenshot-dictation.png) | ![Chỉnh font, weight, màu, cỡ và kiểu viền cho phụ đề EN/VI](store/assets/screenshot-style.png) |

## Yêu cầu

- Chrome / Edge 114+ (cần Side Panel API; **Mở side panel** và handoff mic từ panel in-page cần Chrome 116+; Chrome 141+ có thể tự đóng side panel khi mở panel in-page)
- Node 20+

## Dev

```bash
pnpm install
pnpm dev
```

Sau đó load extension unpacked từ `.output/chrome-mv3-dev`.

## Build

```bash
pnpm build
```

Load từ `.output/chrome-mv3`.

## Test

```bash
pnpm test
pnpm run compile
```

## Tài liệu

- Bắt đầu ở `docs/README.md` — bản đồ tài liệu.
- Design spec: `docs/product-truth/projects/riff/design-spec.md`.
- Workflow và gate cho agent: `AGENTS.md`.
- Handoff cũ (lịch sử): `docs/research/handoffs/2026-12-01-riff-handoff.md`.

## Chrome Web Store

Bộ package để submit lên Chrome Web Store nằm trong [`store/`](store/) — xem [`store/README.md`](store/README.md) để biết thứ tự upload.

- **Listing:** [`store/listing-vi.md`](store/listing-vi.md) (mặc định/primary) và [`store/listing-en.md`](store/listing-en.md) (locale phụ).
- **Privacy policy:** [`store/privacy-policy.md`](store/privacy-policy.md); bản public: <https://nam278.github.io/riffecho/store/privacy-policy.html>.
- **Privacy practices + quyền:** [`store/privacy-practices.md`](store/privacy-practices.md).
- **Checklist submit:** [`store/submission-checklist.md`](store/submission-checklist.md).
- **Assets:** 5 screenshot 1280×800 dùng UI thật với skin Sổ tay, promo tile 440×280 và icon 128×128 trong [`store/assets/`](store/assets/); template/tái tạo nằm trong [`store/assets/source/`](store/assets/source/).

Tạo package để upload:

```bash
pnpm zip
# .output/riff-<version>-chrome.zip
```

Package hiện tại là `1.33.1` (Luyện card một câu + Kiểm tra word diff dùng chung game Tây Du Ký + Máy nghe on-device mặc định/Gemini opt-in + Google TTS + Google Gemini). Các bản trước đã được submit theo thứ tự trong `store/submission-checklist.md`; kiểm tra trạng thái duyệt trong Chrome Web Store Developer Dashboard trước khi upload bản mới.

## License

[MIT](LICENSE) © 2026 Nam
