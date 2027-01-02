# Kịch bản: RiffEcho — full tour (74,4 s)

Người xem: người Việt học tiếng Anh bằng video YouTube. Nhịp 100 BPM, cắt cảnh
trong `src/full.rs` (`CUES`), giọng đọc Gemini `Charon` (14 lời trong
`script.json` + `media/voice-*.wav`). Hình sản phẩm là bản ghi **extension
1.49.1** và **app mobile 1.15.1**; chỉ tiêu đề, con trỏ, vòng nhấn và nét bút
được vẽ trong Rust.

## Video dùng cho cả hai bản

- YouTube: **Learn English with AVENGERS: Endgame** —
  <https://www.youtube.com/watch?v=pPt-u983hPU> (`pPt-u983hPU`), kênh *Learn
  English With TV Series*.
- Câu neo trên extension (hàng đầu danh sách, không cần cuộn): `Oh my god,
  it's so good to see you. Give me a cuddle, you little rascal.` (0:28,68–0:33,90,
  `seg_28680`, dịch VI: “Ôi trời ơi, thật vui khi được gặp lại bạn. Ôm tôi nào,
  nhóc nghịch ngợm.”). Cảnh bắt đầu ở ~0:29,5.
- Cùng câu đó cho **Luyện** và **Nghe chép**; câu gõ thiếu chủ ngữ `you` ở
  mệnh đề sau (`… Give me a cuddle, little rascal.`) để thấy từ sót.
- Tra từ: **cuddle** trong hàng phụ đề.
- Mẫu câu, Quiz, `/btw`, tra nghĩa VI: gọi AI bằng key thật đã lưu trong
  profile `promo/.profile/extension` (không ghi key vào repo). Không dùng mock
  trả lời AI.

## Chuẩn bị trước khi quay

1. `promo/.profile/extension` là profile Playwright được lưu lại (giống
   `promo/.profile/<host>` bên VMS). Mở cửa sổ để tự nhập key:
   `node scripts/capture.mjs --login` (mở YouTube `pPt-u983hPU` và tab Cài đặt
   → AI của extension). Key nằm trong `chrome.storage.local` của profile,
   không bị đọc/gõ/ghi bởi script. Xoá phiên: `rm -rf .profile/extension`.
2. Extension build: `pnpm run build` ở thư mục gốc; script nạp
   `.output/chrome-mv3`.
3. Caption: YouTube trả timedtext rỗng cho trình duyệt tự động, nên browser
   dùng bản lưu của chính hai track EN/VI của video
   (`videos/full/captions/avengers-{en,vi}.srv3`, dựng từ transcript thật của
   video; VI ghép theo câu EN). Nêu rõ điều này khi công bố hậu trường.
4. Extension quay ở cửa sổ Chrome **1920×1080 CSS**, scale 2 (khung 3840×2160),
   giao diện sáng, skin **Sổ tay**, panel trong trang rộng 540 px (cùng tỉ lệ
   với panel 360 px ở bản 1280×800 cũ), YouTube ép chất lượng **Full HD
   1080p** (`setPlaybackQualityRange('hd1080')`). Mobile quay trên iPhone 18
   Pro simulator (402×874 pt), giao diện Sổ tay, đồng hồ 9:41.

## Cảnh

| # | Thời gian | Mặt | Clip | Hình và thao tác | Lời đọc |
| --- | --- | --- | --- | --- | --- |
| 1 | 0,0 | Extension | `xem.mp4` | YouTube `pPt-u983hPU` dừng ở 0:29,5, panel trong trang mở ở **Xem**, phụ đề EN–VI dưới player, hàng `Oh my god… cuddle…` đang phát sáng; bấm **Phát** một câu để thấy tua. | Học tiếng Anh ngay trên video bạn đang xem. Phụ đề Anh Việt theo từng câu. Bấm câu nào, nghe câu đó. |
| 2 | 9,6 | Extension | `luyen_ai.mp4` | Chuyển **Luyện**, câu `Oh my god… cuddle…`: **Ghi âm** (Máy nghe hiện chữ theo thời gian thực, Ưu tiên AI bật với key Gemini thật), dừng, bấm **Kiểm tra** để thấy diff câu thiếu từ; nét đỏ khoanh từ sót. | Luyện nhắc lại: nghe mẫu một lượt, nói lại, rồi Kiểm tra. Sót từ nào, thấy ngay từ đó. |
| 3 | 16,8 | Extension | `chep.mp4` | **Nghe chép** câu `Oh my god, it's so good to see you. Give me a cuddle, you little rascal.`: nghe một lần, gõ lại thiếu `you` (`… Give me a cuddle, little rascal.`), **Kiểm tra**, diff từng từ và gợi ý gần đúng; không lưu bài gõ. | Nghe chép: nghe một câu, gõ lại, và thấy đúng sai theo từng từ. |
| 4 | 24,0 | Extension | `boss.mp4` | Trong **Nghe chép**: dùng chuỗi ẩn `RIFFECHO_BOSS` để đứng trước boss của Quyển đang chơi, làm vài câu đúng cho thanh máu boss tụt, đòn cuối hạ boss, mở trang chân kinh và lướt sang bộ sưu tập 243 thẻ ngộ. | Mỗi câu đúng đưa bạn qua Tây Du Ký: ba quyển, hai trăm bốn mươi ba thẻ ngộ. Hết chặng, hạ boss. |
| 5 | 31,2 | Hình chụp | thẻ `f_cau_*.png` | **Mẫu câu** của video `pPt-u983hPU`: 4 thẻ câu giao tiếp/ngữ pháp có thật trong phụ đề, câu gốc được highlight; nhãn “AI soạn bằng key của bạn”. | Mẫu câu: AI rút câu giao tiếp và ngữ pháp có thật trong video. |
| 6 | 36,0 | Extension | `tra.mp4` | Trên dòng phụ đề dưới player, bôi/đúp từ **cuddle**, thẻ tra từ mở trong strip: nghĩa VI (AI gloss bằng key thật), phiên âm/định nghĩa, loa phát âm. | Gặp từ lạ? Nhấp đúp để tra nghĩa và nghe phát âm. |
| 7 | 40,8 | Extension | `btw.mp4` | Trong panel **Xem**, bấm ô tra từ, gõ `/btw Giải thích "Give me a cuddle" trong câu này`, gửi; câu trả lời AI hiện trong panel, ngữ cảnh câu đang học được gắn. | Chưa hiểu? Hỏi AI ngay trong panel bằng /btw. |
| 8 | 45,6 | Mobile | `m_xem.mp4` | Mở video `pPt-u983hPU` từ mục **Tiếp tục học** trên máy, **Xem**, phát; phụ đề EN–VI trong app, câu đang phát sáng, panel trên video. | Rời máy tính, mở điện thoại. |
| 9 | 49,2 | Mobile | `m_search.mp4` | Trang **Học**: tìm kênh *Learn English With TV Series*, mở kết quả, thêm video vào hàng chờ; thanh hàng chờ hiện trên **Học**. | Tìm video, kênh, playlist. |
| 10 | 52,8 | Hình chụp | `f_timer_png.png` | Màn **Xem** với bảng **Hẹn giờ tắt** và **Phát nền ở Xem**; không có nội dung cá nhân. | Phát nền, hẹn giờ tắt. |
| 11 | 55,2 | Mobile | `m_chep.mp4` | **Nghe chép** trên máy, câu 19 của video `pPt-u983hPU` (`Listen, buddy, if you don't log off this game immediately, I am going to fly over to your house,`): nghe một lần, gõ đúng trọn câu, **Kiểm tra** → `19/19`, thẻ Cực phẩm. | Chép lại lần nữa: mười chín trên mười chín. |
| 12 | 58,8 | Mobile | `m_doc.mp4` | Tab **Trình duyệt**: mở bài báo tiếng Anh, cuộn, bấm **Dịch** một đoạn, đoạn dịch VI hiện dưới đoạn gốc. | Đọc báo Anh, dịch từng đoạn. |
| 13 | 62,4 | Hình chụp | `f_skin_*.png` | Năm skin **Sổ tay, Comic, Phòng thu, Tạp chí, Băng từ** xếp lên nhau, mỗi nhịp một skin, rồi xoè đủ năm. | Năm giao diện cho bạn chọn. |
| 14 | 67,2 | Kết | `xem.mp4` | Trang Xem `pPt-u983hPU` bên trái, màn **Hành trình** trên điện thoại bên phải, logo, `github.com/nam278/riffecho`, dòng miễn phí / mã nguồn mở / không tài khoản. | RiffEcho. Miễn phí, mã nguồn mở, không cần tài khoản. Tải trên GitHub. |

## Ghi chú quay

- Cảnh 1–4, 6–7 quay bằng `scripts/capture.mjs full --surface extension`
  (Playwright, profile đã lưu, key thật). Cảnh 8, 9, 11, 12 quay bằng
  `scripts/capture.mjs full --surface mobile` (Maestro + `simctl recordVideo`,
  iPhone 18 Pro simulator đang có sẵn video `pPt-u983hPU` trong thư viện).
- Cảnh 5, 10, 13 là ảnh tĩnh trong `media/` (thẻ Mẫu câu, hẹn giờ, năm skin)
  chụp lại từ extension/mobile 1.49.1 / 1.15.1 với cùng video `pPt-u983hPU`.
- Phần thao tác lâu (chờ AI trả lời, chờ tải) được cắt khi quay như bên VMS.
- Clip nguồn mới ghi vào `work/full/media/<clip>`; sau khi xem lại mới chép đè
  `videos/full/clips/<clip>` (bản đang dùng trong repo). Không xoá clip cũ
  trước khi bản mới đạt.
