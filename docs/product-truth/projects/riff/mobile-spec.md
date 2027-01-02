---
title: RiffEcho Mobile — Spec
status: approved
last_updated: 2027-01-02
document_type: product-spec
---

# RiffEcho Mobile — Spec

> **Trạng thái:** approved (2026-12-13); tracker [#153](https://github.com/nam278/riffecho/issues/153); plan P0 tại [`research/spikes/2026-12-13-riffecho-mobile-p0-spike.md`](../../../research/spikes/2026-12-13-riffecho-mobile-p0-spike.md).
> **Phạm vi:** app mobile standalone cho iOS + Android; **iOS simulator trước** (máy dev hiện yếu), Android sau.
> **Platform order (2026-12-13):** P0–P3 test trên iOS simulator; Android build/test lùi. P0 verdict là iOS-only, Android gate chạy lại trước Android release.
> **Liên quan:** [`design-spec.md`](design-spec.md), [`roadmap.md`](roadmap.md), [`../../../../AGENTS.md`](../../../../AGENTS.md).

## 0. TL;DR

Làm một app mobile **mới**, không phải bản port của extension:

- **Capacitor 9 + React 18 + Vite + Tailwind v4**, một codebase cho iOS + Android.
- Reuse **`lib/`** (parse YouTube, caption, loop, dictation, game, AI, storage schema) — khoảng 15,5k dòng logic thuần.
- UI mobile viết mới cho shell; **port có kiểm soát** các component presentational (diff, dictation card, drill card, transcript, settings, game) — không import chéo vào `app/`/`entrypoints/`.
- **Không server, không account.** Caption lấy qua InnerTube ANDROID bằng HTTP native; player dùng YouTube IFrame API chính thức.
- Bốn mode **Xem / Luyện / Nghe chép / Mẫu câu** (§6.11), đủ game Tây Du Ký, dịch EN–VI, tra từ, `/btw`, 5 skin, settings 4 tab (**Chung**, **Hiển thị** gồm Bản dịch + Phụ đề + Transcript, **Luyện tập**, **AI**; xem §6.3/§6.7).
- **iOS simulator trước** (iPhone 18 Pro, iOS 27.2); Android cùng codebase, build/test sau khi máy dev đủ khoẻ.
- Ước lượng: **7–9 tuần** cho full parity, gồm 2–3 ngày spike P0 trên máy thật.

## 1. Bối cảnh

RiffEcho hiện là extension Chrome MV3. Nó phụ thuộc trực tiếp vào:

- `#movie_player video` và content script trên trang YouTube.
- `chrome.storage.local`, `chrome.runtime`, `chrome.tabs`, `chrome.sidePanel`.
- Chrome Web Speech on-device và Chrome Translator.
- Side panel / in-page panel / popup của Chrome.

Những thứ này không tồn tại trên mobile. Vì vậy app mobile phải sở hữu player, caption, storage, micro và toàn bộ navigation. Phần logic thuần trong `lib/` đã được thiết kế để port; phần UI cần tổ chức lại cho màn hình dọc, một tay.

## 2. Mục tiêu

1. Dán link YouTube → có transcript → học được trong **một luồng duy nhất**: Home → Player → mode.
2. Giữ đủ hành vi học của RiffEcho:
   - **Xem** video liên tục với transcript highlight, tap để seek, phụ đề EN/VI.
   - **Nghe chép** từng câu, gõ lại, word-level diff, reveal/retry, summary.
   - **Luyện** nghe mẫu → ghi âm → nghe lại → Máy nghe → Kiểm tra → câu tiếp.
   - Game Tây Du Ký 3 quyển, HUD, Hành trình, Tàng Kinh Các, Thỉnh Kinh, share.
   - Dịch EN–VI, tra từ, `/btw`, 5 skin, settings 4 tab (Hiển thị gồm Bản dịch, Phụ đề và Transcript).
3. Cảm giác “RiffEcho”: cùng token, skin, card, diff, HUD, copy tiếng Việt.
4. Mobile-first: một tay, touch target ≥ 44pt, bottom sheet thay dialog, không layout desktop.
5. Local-first: không account, không backend, không sync; API key nằm trong secure storage.
6. Ship được app thật: iOS archive/TestFlight trước, Android APK/AAB sau; không phụ thuộc Chrome.

## 3. Không mục tiêu

- Không overlay lên app YouTube hoặc trang YouTube.
- Không tải video/audio khỏi YouTube, không chặn quảng cáo, không PiP. Phát nền chỉ là tùy chọn opt-in mặc định tắt ở Xem (§8.8).
- Không account, cloud sync, PvP, leaderboard, backend RiffEcho.
- Không chấm điểm phát âm. **Kiểm tra** vẫn là text-match của những gì engine nghe được.
- Không port Chrome Web Speech, Chrome Translator, `chrome.*`, side panel, popup, page-subtitle content script/strip ngoài trang, page-wide lookup. (Phụ đề Xem của app do Player tự vẽ: thanh dưới video hoặc overlay trên iframe — xem §6.3.) Phụ đề ngoài của extension (nút **Phụ đề** trên video HTML5 ngoài YouTube, popover nạp file/tìm online đa nguồn, hai dòng **Chính**/**Phụ**, lệch thời gian riêng từng dòng, lưu theo URL trang đã chuẩn hoá, **Cài đặt phụ đề ngoài** trong popover với style riêng/cách đáy/Dịch AI và key SubDL/OpenSubtitles, Dịch AI riêng — #281–#291) là extension-only, không có trên mobile.
- Không có shell desktop/bàn phím ảo; Luyện vẫn nhận phím cứng Space/S/A/D/Q/R khi thiết bị có bàn phím (P2-6, cùng hành vi extension) và từ chối khi đang ghi hoặc điều khiển đang focus.
- Không hứa gapless loop; chấp nhận sai số của IFrame.
- Không hỗ trợ video không có caption trong Nghe chép; Luyện chỉ có manual A/B. Xem vẫn phát bình thường (owner 2026-12-24, §6.3).

## 4. Nguyên tắc

1. **`lib/` là nguồn logic duy nhất.** Mobile không fork logic vào `src/` nếu `lib/` đã có.
2. **App mới, không phải port shell.** Không import `app/`, `entrypoints/`, `features/*/hooks` có Chrome.
3. **Một player, một clock.** Mọi mode đọc cùng `PlayerAdapter`; không mode nào tự poll YouTube.
4. **Caption là best-effort.** Luôn có đường lùi manual A/B; lỗi phải nói rõ, không fake transcript.
5. **Không server.** Mọi request đi trực tiếp từ app bằng HTTP native.
6. **Không silent AI.** Chỉ gọi AI khi người học chọn nguồn AI, hoặc bật fallback AI rõ ràng.
7. **Game là lớp trình bày.** Game đọc diff có sẵn, không chấm lại, không tạo đường học thứ hai.
8. **Text-match, không pronunciation score.** Copy và UI không được ám chỉ điểm phát âm.
9. **Một surface.** Không còn “panel vs in-page”; chỉ có app.
10. **Không giữ state trong native background.** State nằm trong storage; app xuống background thì video dừng, trừ tùy chọn opt-in **Phát nền ở Xem** (§8.8) chỉ giữ audio session/foreground service cho đúng phiên Xem đang phát (không lưu state native, không tự phát lại khi quay foreground).
11. **Parity trình bày với extension (chốt 2026-12-13).** Tính năng, bố cục/trình bày, copy, icon lucide và theme của mobile theo cùng kiểu với extension; nguồn thật là component extension tương ứng và `app/sidepanel/style.css`. Chỉ lệch khi spec này bắt buộc (tap phát lần đầu ở Nghe chép, target ≥44pt, bottom tab/Home, tính năng theo phase P2/P3); mọi khác biệt thấy được khác phải ghi justification ở ticket/spec, không tự chế trong code. Luật vận hành chi tiết nằm ở mục “Mobile parity rule” trong `AGENTS.md`. Quy tắc thanh cuộn mảnh của `style.css` chỉ dành cho extension; `mobile/src/styles.css` không chép (2026-12-24).

## 5. Phạm vi chức năng

### 5.1. Giữ nguyên hành vi

| Nhóm | Hành vi |
|---|---|
| URL | Parse watch / youtu.be / shorts / embed / live; lấy `videoId` |
| Caption | Chọn track EN manual/ASR, parse srv3/json3, gộp từ thành câu 4–12s (design spec §6.4, 2026-12-24) |
| Xem | Video liên tục, highlight câu đang phát, tap seek, auto-scroll có toggle |
| Nghe chép | Queue tuần tự, ẩn đáp án, word diff, reveal/retry/skip, bỏ qua `[music]`/`♪…♪`, summary |
| Luyện | Card một câu: Nghe mẫu / Ghi âm / Nghe giọng mình / Thử lại / Kiểm tra + Câu trước / Câu sau / Bỏ qua |
| Mẫu câu | Bài học AI từ phụ đề (design spec §23), provider/model riêng; phần riêng của mobile ở §6.11 |
| Diff | Word-level, phân loại correct/missing/wrong/near/không tính điểm, bỏ qua từ lệch đầu/cuối (design spec “Chấm và diff”, 2026-12-24) |
| Game | 3 quyển, 81 kiếp nạn/quyển, boss 400 HP mỗi 9, 243 ngộ (thẻ ba bậc), 30 trang, final summary, combo/nộ, Thỉnh Kinh, Xoá hành trình |
| Game HUD | Hiện reward/ngộ/boss ngay trong Nghe chép + Luyện khi game bật |
| Dịch | EN–VI: track VI có sẵn → `tlang=vi` → AI (theo lựa chọn); cache theo video |
| Tra từ | Chọn text trong app → card definition + nghĩa VI + phát âm |
| `/btw` | Chat sheet, context Câu này / Cả video, history trong phiên, nhập câu hỏi bằng giọng nói qua engine Máy nghe (`gemini > tinyasr > device`) |
| Settings | 4 tab: Chung, Hiển thị (Bản dịch + Phụ đề + Transcript), Luyện tập, AI |
| Skin | Sổ tay (mặc định), Comic, Phòng thu, Tạp chí, Băng từ |
| Share | PNG 1080×1350 qua share sheet của OS |
| Lệnh ẩn | `RIFFECHO`, `RIFFECHO_PERFECT`, `RIFFECHO_BOSS`, `RIFFECHO_QUYEN` trong Nghe chép |

### 5.2. Thay thế

| Extension | Mobile |
|---|---|
| `chrome.storage.local` | IndexedDB qua `StorageAreaLike`; key AI trong Keychain/Keystore |
| Background message router | Router/controller nội bộ trong app |
| Content script player | YouTube IFrame Player API adapter |
| Chrome on-device Web Speech | OS STT (`SpeechRecognizer` / `SFSpeechRecognizer`), optional TinyASR on-device WebAssembly engine, hoặc Gemini Live |
| Chrome Translator | YouTube native/`tlang` + AI; bỏ on-device |
| Side panel / in-page / popup | Home + Player + Journey + Settings |
| Page subtitle | Mobile có **phụ đề ở Xem** do Player tự vẽ (EN/VI, style dùng chung với extension): thanh **dưới video** (mặc định, `pageSubtitleInVideo: false`) hoặc overlay **trong video** (khi bật); không có content script hay thanh ngoài trang — xem §6.3/§6.7 |
| Page-wide lookup | Lookup sheet trong app |
| Keyboard shortcuts | Touch + back button |
| `chrome.tabs` | Video context hiện tại trong app |

### 5.3. Bỏ

- `entrypoints/**`, `app/popup/**`, `app/sidepanel/**` shell.
- Side panel, in-page panel, dormant panel, surface handoff.
- Page subtitle trên YouTube, page-wide lookup, content script trên trang khác.
- Chrome-only permission flow và `chrome.storage` trực tiếp.
- Background playback, ad blocking, video download.

### 5.4. Thêm cho mobile

- Home với “Tiếp tục học” + gần đây + progress.
- Resume theo video và theo mode sau khi app bị kill.
- Bottom sheet cho dịch/tra từ/`/btw`/video actions.
- Native share sheet, native back, keyboard avoidance, safe area.
- Trạng thái quyền micro rõ ràng; fallback khi OS STT không có.
- Nút “Học câu này” từ Xem → Nghe chép/Luyện.

### 5.5. Parity matrix

| Chức năng | P1 | P2 | P3 | Ghi chú |
|---|:---:|:---:|:---:|---|
| Dán URL + Home + recents | ✅ | | | |
| Caption + cache + lỗi | ✅ | | | manual A/B ở P2 |
| Xem + transcript + seek + auto-scroll | ✅ | | | |
| Phụ đề ở Xem (dưới video / trong video) | ✅ | | | Owner 2026-12-15 khôi phục overlay trong video; owner 2027-01-01 thêm thanh dưới video làm mặc định (shared `pageSubtitleInVideo`) + placement toggle trong Cài đặt → Hiển thị |
| Nghe chép + diff + summary | ✅ | | | |
| Progress/resume | ✅ | | | |
| Settings core (theme, skin, game, auto-scroll) | ✅ | | | |
| Luyện + ghi âm + nghe lại | | ✅ | | |
| OS STT + Gemini Live + Máy nghe | | ✅ | | |
| Game HUD trong 2 mode | | ✅ | | |
| Manual A/B | | ✅ | | |
| Game đầy đủ + Hành trình + Tàng Kinh Các | | | ✅ | |
| Dịch YouTube + AI + cache | | | ✅ | |
| Subtitle style + preview | ✅ | | | Khôi phục cùng overlay (owner 2026-12-15): style dùng chung `pageSubtitleStyle`; từ 2027-01-01 preview theo cả surface dưới video và trong video |
| Lookup + `/btw` | | | ✅ | |
| 5 skin | ✅ | | ✅ | đủ 5 skin ngay P1: token/font mirror nguyên văn extension (chốt 2026-12-13) |
| Share PNG | | | ✅ | |
| iOS build/test | ✅ | | | simulator từ P0; store ở P4 |
| Tìm video, kênh, playlist; playlist đang học; hàng chờ | | | | Sau P3, chỉ mobile (§6.2, §6.3) |
| Phát nền ở Xem, Tự chuyển video, Hẹn giờ tắt | | | | Sau P3, chỉ mobile (§6.3, §8.8) |
| Trình duyệt dịch | | | | Sau P3, chỉ mobile (§6.10) |
| Mẫu câu | | | | Sau P3, như extension (§6.11) |
| Store polish/accessibility | | | | P4 |

Cột P3 nghiệm thu ở exit #185 (2026-12-13): bằng chứng theo từng ticket #178–#184 và mục “Kết quả exit” ở §12.

## 6. Trải nghiệm

### 6.1. Navigation

Bottom tabs:

```
[ Học ]   [ Hành trình ]   [ Trình duyệt ]   [ Cài đặt ]
```

- **Học**: Home → Player.
- **Hành trình**: game; ẩn nếu `dictationGame` tắt. Tàng Kinh Các vẫn mở được từ Settings.
- **Trình duyệt** (tiêu đề trang “Trình duyệt dịch”): đọc báo tiếng Anh trong app (§6.10, #217/#218); luôn hiện kể cả khi game tắt.
- **Cài đặt**: 4 tab (Chung, Hiển thị [Bản dịch + Phụ đề + Transcript], Luyện tập, AI).

**Thanh tab & vuốt chuyển màn (owner-directed 2026-12-22, tham khảo VMS mobile):**

- Thanh tab nổi dạng viên kính ở đáy, đè trên nội dung cuộn tới mép dưới (owner-directed 2026-12-22, làm giống VMS mobile): `glass-bar` rounded-full, nền kính mờ `--glass-bg` + `backdrop-filter: blur(20px) saturate(180%)`, viền `--glass-border`, viền sáng trong `--glass-edge` + shadow `--glass-shadow` (fallback `--glass-solid` khi không hỗ trợ backdrop-filter hoặc `prefers-reduced-transparency/contrast`); màu dẫn từ token skin/mode hiện tại (`--card`/`--foreground`/`--primary`/`--muted-foreground`) nên đủ 5 skin, sáng/tối. Một pill highlight `glass-pill` trượt tới tab đang mở (280ms + squash nhẹ, tôn trọng reduced motion), kéo được dọc thanh: quá 8px thì pill bám ngón tay, thả trong hàng mở tab dưới pill (thả ngoài hàng huỷ), click ngay sau kéo bị nuốt. Icon trên nhãn 11px, target ≥44pt, vẫn `aria-label="Điều hướng chính"` + `aria-current="page"`. Body bỏ padding-bottom khi có shell; thanh chừa `--tab-bar-gap` + `--safe-bottom`; mọi vùng cuộn của màn thêm `--tab-bar-clearance` ở cuối để nội dung cuối cuộn lên trên thanh.
- Kéo ngang giữa màn hoặc từ cạnh: màn đi theo ngón tay; thả quá 25% bề rộng hoặc flick ≥0,5 px/ms (tối thiểu 30px) thì chuyển, không thì spring về; ở đầu/cuối hàng tab chỉ nhún 25% rồi về. Root tab: kéo trái mở tab kế tiếp đang hiện (kể cả bắt đầu từ cạnh phải; ở tab cuối không có next thì chỉ nhún), kéo phải mở tab trước đó (từ cạnh trái ≤24px trên iOS/Android, nếu WebView nhận được touch, thì đi theo lịch sử tab vừa xem trước đó, không có thì tab lân cận). Màn đẩy (Player, Library, Article): kéo phải quay về route cha, kéo trái không làm gì. Android vẫn để gesture hệ thống từ cạnh trái/phải làm back (`window.__riffBack`, xem dưới); khi touch lọt vào WebView thì cạnh phải kéo trái = next nếu có, cạnh trái kéo phải = về tab trước. Input/textarea/contenteditable, thanh cuộn ngang, slider, video controls, sheet/dialog (role=dialog) và fullscreen video tự giữ gesture của chúng (`data-own-drag`/`ownsDrag`). Reduced motion: chuyển ngay không animation; cú click theo sau cú vuốt bị nuốt.

Route stack tối giản, không URL:

```ts
type Route =
  | { name: 'home' }
  | { name: 'player'; videoId: string; mode: PracticeMode }
  | { name: 'journey'; section?: 'map' | 'library' }
  | { name: 'settings'; tab?: SettingsTab; returnTo?: PlayerRoute } // returnTo: mở từ Mẫu câu (§6.11)
  | { name: 'reader' }
  | { name: 'article'; url: string };
```

- Android back (nút hoặc vuốt cạnh hệ thống): đóng sheet/dialog đang mở trên cùng (`useBackDismiss`/`app/back.ts`) → thoát fullscreen Player → lùi lịch sử WebView của Article → pop route con (Player/Library/Article) → về tab đã xem trước đó theo lịch sử tab → hết thì thoát app. `MainActivity` hỏi `window.__riffBack` (cùng mẫu VMS mobile); Capacitor App `disableBackButtonHandler: true` để plugin không nuốt back.
- iOS: back button trong header; không có gesture edge-pop native — vuốt phải trong nội dung (hoặc từ mép trái) là gesture của app như trên.
- Deep link/share-target để P4.

**Lề màn hình (2026-12-24):** lề ngang 16px ở mọi màn; hàng đầu màn phụ (nút quay lại + tiêu đề) cách nhau ≥12px ở mọi skin để bóng cứng của nút không chạm chữ. Vạch lề đỏ của skin Sổ tay nằm ở 7–8px, trong lề (lệch có chủ đích khỏi extension vẽ ở 22px, vì cắt ngang chữ trên mobile).

### 6.2. Home

```
┌──────────────────────────────┐
│ RIFF ECHO!            🔍  ✨ │
│                              │
│ [ Link hoặc từ khoá… ] [Tìm] │
│ Từ khoá, kênh và playlist …  │
│                              │
│ Tiếp tục học                 │
│ ┌──────────────────────────┐ │
│ │ [thumb] Video A       🗑 │ │
│ │         Câu 12/40 ▓▓░░░  │ │
│ └──────────────────────────┘ │
│                              │
│ Gần đây                      │
│ ...                          │
├──────────────────────────────┤
│ Học  Hành trình  …   Cài đặt │
└──────────────────────────────┘
```

- Dán link là hành động chính; hỗ trợ paste từ clipboard, validate ngay, hiện lỗi inline.
- **Một ô thông minh (2026-12-24, thay hai ô dán link/tìm kiếm):** phân loại thuần ở `mobile/src/state/home-input.ts`. `/btw …` → mở hỏi-nhanh với câu hỏi đó (chưa sẵn sàng thì chỉ hiện hint), **không bao giờ** gửi đi tìm. Link video YouTube (kể cả dán thiếu `https://`, hoặc trong đoạn chữ chỉ có link của đúng một video — dán hai lần cùng video vẫn mở) → mở. Link kênh (`youtube.com/@handle`, `/channel/UC…`, có hay không scheme, kể cả đuôi `/videos`…) → mở thẳng kênh; link playlist (`/playlist?list=…`) → mở màn playlist (cùng quy tắc “đúng một” cho kênh và playlist; có link video thì video thắng). Còn lại mà có địa chỉ — token chứa `://` hoặc `https:/`, host có dấu chấm (hoặc IP/localhost) kèm `/path`, `?query` hay `#…`, hoặc cả ô (đã bỏ ngoặc/dấu câu bao quanh) chỉ là một địa chỉ có đuôi tên miền phổ biến (kể cả `.internal`/`.local`/`.lan`), bắt đầu bằng `www.`, hay URI có scheme quen thuộc (`vnexpress.net`, `mailto:…`) → lỗi link sai, **không bao giờ** gửi đi tìm. Mọi thứ khác (một từ đơn, `Re:Zero`, từ có chấm mà đuôi không phổ biến như `node.js`/`will.i.am`, câu chỉ nhắc tên miền) → tìm YouTube, chỉ gửi khi submit. Mỗi lúc chỉ một lượt mở/tìm: đang tải thì các thẻ không nhận chạm (`aria-disabled`, vẫn giữ focus); riêng lúc đang **tìm**, chạm video gần đây thì huỷ lượt tìm và mở video. Mọi request InnerTube tự bỏ sau 12 s (CapacitorHttp không có timeout) và hiện lỗi mạng. Tiến trình được đọc qua một vùng `status` luôn mount (cả “Đang tải…” của link dán); `/btw` khi chưa đọc được cài đặt thì báo lỗi thay vì im lặng; **Đóng** đưa focus về tiêu đề danh sách gần đây (không bật bàn phím). Nút **Mở** khi là link, **Tìm** khi là từ khoá. Submit thì bàn phím đóng (link sai thì giữ để sửa). Lượt tìm lỗi giữ nguyên kết quả/màn kênh đang xem và chỉ thêm lỗi. Rời Home khi video đang mở thì huỷ: không tự nhảy vào Player sau đó. Công bố còn một dòng: “Từ khoá, kênh và playlist bạn mở được gửi tới YouTube.”
- **Đầu trang (2026-12-24):** hai nút icon 44pt cạnh tiêu đề — **Tra từ/câu** (khi bật tra cứu, mở Lookup sheet trống) và **Hỏi AI** (khi bật `/btw`) — thay hàng nhập tra từ; `/btw …` gõ trong Lookup sheet vẫn mở chat.
- **Kết quả tìm và video (2026-12-24):** mục “Kết quả” có nút **Đóng**, tạm thay Tiếp tục học/Gần đây. Mỗi video là một thẻ một viền, cả hàng chạm được, tiêu đề tối đa 2 dòng; tiến trình/lỗi mở nằm trong đúng thẻ đó. Thẻ Tiếp tục học có thanh tiến độ + “Câu n/tổng · mode”, hàng Gần đây là “Câu n/tổng · kênh” (vị trí đứng trước để không bị cắt mất); nút xoá là icon mờ, xác nhận 2 bước giữ kiểu destructive.
- **Tìm trên YouTube (#209, quyết định chủ app 2026-12-13 — ghi đè “không gợi ý video” ở bản thảo):** tìm bằng ô thông minh ở trên; từ khoá gửi tới YouTube qua InnerTube `search` bằng native HTTP (đường mạng text mới, khai báo ở disclosure audit), kết quả (thumbnail/title/channel/thời lượng/lượt xem) chỉ ở memory phiên — không lưu lịch sử tìm kiếm. Bấm một kết quả đi qua đúng flow dán link (`prepareUrlOpen`: load phụ đề + validate; không có phụ đề hoặc tải lỗi thì vẫn mở Xem theo §6.3, chỉ lỗi không xem được mới hiện inline). (Nút “Trang chủ YouTube” mở ngoài từng có ở bản đầu #209 nhưng chủ app đã bỏ ngày 2026-12-13 vì không cần thiết.)
- **Tìm kênh và chọn video trong kênh (owner request 2026-12-24):**
  - Trên kết quả có bộ lọc **Video | Kênh | Playlist** (ToggleGroup, ≥44pt; Playlist ở mục riêng bên dưới); mỗi lượt tìm mới bắt đầu ở **Video**. **Video:** tối đa 2 kênh khớp đứng đầu dưới dạng hàng gọn (avatar tròn, tên, `@handle · số người đăng ký`, chevron), rồi tới video. **Kênh:** chỉ danh sách kênh, từ một lượt tìm riêng (`params` chỉ-kênh) chỉ gửi khi người học chọn **Kênh**, giữ trong memory cho đúng từ khoá đó; lỗi có **Thử lại**.
  - Chạm một kênh → màn kênh ngay trong vùng kết quả: nút quay lại 44pt (**Quay lại kết quả**; mở từ link dán khi chưa có kết quả thì là **Quay lại** về danh sách gần đây), avatar, tên, “Video mới nhất” với cùng thẻ video (thời lượng · lượt xem · thời điểm đăng), **Xem thêm** cho trang kế (không cuộn vô hạn). Có trạng thái đang tải / chưa có video / không tìm thấy kênh / lỗi + **Thử lại** (reply không có cả lưới video lẫn thông tin kênh là lỗi, không phải kênh trống).
  - Avatar kênh đang tải hoặc lỗi hiện chữ cái đầu trên nền tròn muted, không bao giờ hiện icon ảnh vỡ. Số người đăng ký, lượt xem và thời điểm đăng hiện bằng tiếng Việt (`23,1 Tr người đăng ký`, `542 N lượt xem`, `1 ngày trước`; `mobile/src/state/youtube-format.ts`): request vẫn xin `hl=en` vì parser dựa vào chữ tiếng Anh, app tự dịch; dạng lạ giữ nguyên. Nút quay lại và Android back trở về kết quả giữ nguyên bộ lọc và vị trí cuộn (`useBackDismiss`); đang mở một video thì đứng yên. Tên kênh trên thẻ video của kết quả **không** phải vùng chạm riêng.
  - InnerTube (WEB client, cùng host): `search`, `browse` (tab Videos) + continuation ở cuối lưới, `navigation/resolve_url` cho `@handle`; chỉ path `@handle`/id kênh được gửi, không gửi query/fragment của link dán. Id kênh/video được kiểm (`UC`+22, 11 ký tự); mọi request timeout 12 s; reply đã bị thay thế thì bỏ. **Reply treo giữa chừng (2026-12-24):** sau 3,5 s chưa có reply trọn vẹn (hoặc mạng rớt sớm hơn thì ngay lúc đó) app gửi lại đúng request ấy một lần; reply trọn vẹn đầu tiên thắng, cái kia bị huỷ; lỗi HTTP không gửi lại; tổng vẫn 12 s, tối đa hai request cho một lần chạm, huỷ thì dừng cả hai (`mobile/src/platform/hedge.ts`).
  - Kết quả, bộ lọc, màn kênh và vị trí cuộn giữ **trong memory suốt phiên app** (kể cả sau khi mở Player hay đổi tab), không bao giờ ghi storage; cái gì đang tải dở khi rời Home hiện lại thành lỗi + **Thử lại**, không tự gửi lại. **Đóng** hoặc Xoá toàn bộ dữ liệu bỏ chúng đi.
- **Playlist (owner 2026-12-24, #252):**
  - **Playlist** là bộ lọc thứ ba: một lượt tìm riêng (`params` `EgIQAw==`) chỉ gửi khi người học chọn tab, giữ trong memory cho đúng từ khoá đó; đang tìm / không thấy / lỗi + **Thử lại**. Podcast và khoá học YouTube trả về cũng là playlist; Mix (`RD…`) bị bỏ. Mỗi dòng: ảnh, tên (tối đa 2 dòng), “33 video · tên kênh” (số đứng trước để không bị cắt; `videos`/`episodes`/`lessons` đều hiện là “video”), aria-label “Mở playlist …”.
  - Chạm một dòng → màn playlist, cùng khung với màn kênh (`screens/ListPanel.tsx`): nút quay lại, tên (tối đa 2 dòng), “số video · kênh”, “Video trong playlist” với thẻ video (chỉ ghi tên kênh khi khác kênh chủ playlist, để thời lượng · lượt xem không bị cắt), **Xem thêm**, focus vào tên khi mở; quay lại (nút hoặc Android back) giữ tab, vị trí cuộn và focus dòng vừa chạm. Số video nhận được ít hơn số YouTube ghi (video ẩn/đã xoá) **không** phải lỗi. Playlist riêng tư hoặc không còn: “Playlist này riêng tư hoặc không còn nữa.” (không có Thử lại); không có video xem được: “Playlist này chưa có video nào xem được.”; lỗi mạng, hay reply có dòng mà app không đọc được dòng nào (không phải lời báo trống): **Thử lại**.
  - **Link:** `playlist?list=…` mở màn playlist (chỉ gửi id). `watch?v=…&list=…` (cả `youtu.be`) mở video và nhớ playlist đó. `WL`/`LL`/`LM` cần đăng nhập, id `RD…` là playlist mix (“Playlist mix này chưa mở được trong app.”): báo một câu, không gửi gì; link video kèm các list này chỉ mở video. Id chỉ nhận chữ, số, `_`, `-`, 12–64 ký tự.
  - **Nguồn của video đang mở** (`state/video-source.ts`, nằm trên route Player, chỉ trong memory): mở từ màn kênh hoặc màn playlist, từ link video kèm playlist, hay từ dòng playlist đã lưu → nhớ id, tên (link dán thì chưa biết) và vị trí (hàng trong danh sách đã đọc, hoặc `index` của link — `index` tính cả video ẩn nên ghi riêng; tìm lại video thì theo mã video); mở bằng cách khác thì không có nguồn. Đổi mode giữ nguồn; rời Player thì mất.
  - InnerTube: `browse` với `VL<id>`; trang kế lấy token **nằm trong danh sách video** (token cạnh section là playlist gợi ý, không dùng).
- “Tiếp tục học” lấy video có `progress.lastOpenedAt` mới nhất; hiển thị mode gần nhất + câu hiện tại.
- “Gần đây” sắp theo `lastOpenedAt`; máy giữ tối đa 100 video đã lưu (§7.6) và mọi dòng đã lưu đều xem được qua phân trang. **Phân trang Gần đây (chủ app 2027-01-02):** “Tiếp tục học” là dòng đầu; phần “Gần đây” chia trang 10 dòng, có **Trang trước** / **Trang sau** (≥44pt, ẩn khi chỉ một trang) và “Trang x/y”; đổi trang đưa mục Gần đây về đầu. Video cũ hơn bị đẩy khỏi máy khi vượt 100 video đã lưu.
- **Playlist trong danh sách gần đây (owner 2026-12-24, #253):**
  - Video mở từ một playlist (màn playlist, link video kèm `list=`, hay dòng đã lưu) gộp vào **một dòng cho mỗi playlist**; video mở riêng (link, tìm kiếm, kênh, dòng video) có dòng riêng. Một video vừa mở riêng vừa học trong playlist có cả hai dòng, dùng chung tiến độ (vẫn lưu theo video); dòng video sắp theo lần mở riêng cuối. Dữ liệu cũ hiện nguyên là video. “Tiếp tục học” lấy dòng mới nhất của cả hai loại.
  - Ảnh mỗi dòng gắn chữ **Video** hoặc **Playlist** (11px trở lên) và aria-label bắt đầu bằng “Mở video …” / “Mở playlist …”. Dòng playlist: tên playlist (link dán chưa có tên thì “Playlist YouTube”), tên video đang học, “Video 5/33 · Câu 3/40” (thẻ Tiếp tục học thêm mode và thanh tiến độ); không biết vị trí thì bỏ phần đó.
  - Chạm dòng playlist mở **danh sách video của playlist** (cùng màn playlist ở trên), không vào thẳng Player nữa (chủ app 2026-12-24, thay luật “một chạm mở video” của #253). Nút quay lại (hoặc Android back) về đúng dòng đó, giữ focus và vị trí cuộn.
  - Trên danh sách, dính trên cùng khi cuộn: nút chính **Học tiếp video 2** và một dòng “Câu 12/340 · Xem” (chỗ và mode đã lưu; phần nào không biết thì bỏ, video đã xoá thì không có dòng này). Lấy từ dữ liệu đã lưu nên hiện ngay, cả khi danh sách không tải được; số video đổi theo danh sách khi danh sách về. Playlist mở từ tìm kiếm hay link chỉ có nút khi playlist đó đã có tiến độ lưu.
  - Dòng của video đang học có chữ **Đang học** (không chỉ đổi màu), và khi danh sách vừa về thì được cuộn vào tầm nhìn, dưới phần dính. Video không nằm ở trang đã tải thì không tự đọc thêm trang để tìm.
  - **Học tiếp** mở đúng video ở câu đang dở, kèm nguồn playlist; dùng danh sách đang hiện khi nó có video đó (hoặc đã hết trang), không thì đọc lại danh sách (đọc tiếp trang khi chưa thấy video). Video đã bị gỡ → mở video đang đứng ở vị trí cũ (quá cuối thì video cuối). Cả danh sách có chung hạn 6 s; không tải được hoặc quá hạn → vẫn mở video đã lưu, trên video có một dòng “Chưa tải được playlist.” + **Thử lại** (kết quả đợi tới khi không còn gõ hay ghi âm mới đổi bố cục; nút biến mất thì focus sang tên video hoặc dòng báo); playlist riêng tư/không còn hoặc trống thì chỉ có dòng báo. Video đã xoá mà không có gì để mở thì báo lỗi ngay dưới nút. Đang mở mà bấm quay lại thì bỏ.
  - Xoá dòng playlist hỏi “Xoá playlist này? Tiến độ video vẫn giữ.”, không đụng video nào; video chỉ mở qua playlist không tự hiện thành dòng riêng. Xoá dòng video không xoá dòng playlist (mở lại thì tải phụ đề lại).
  - Lưu trên máy (§7.6), tối đa 10 playlist; không lưu danh sách video.
- **Ghim dòng đã học (mobile-only, 2027-01-02):** mỗi dòng video và playlist trong Gần đây (kể cả thẻ Tiếp tục học) có nút ghim ≥44pt; dòng đã ghim đứng trước trong nhóm của nó, phần còn lại giữ thứ tự cũ. Hai nút ghim và xoá xếp dọc sát mép phải (cột 44pt, mỗi nút 44×44pt) để tiêu đề rộng hơn: ảnh thu nhỏ `min(6rem,22vw)` như thẻ kết quả, tiêu đề video tối đa 3 dòng, tên playlist tối đa 2 dòng (2027-01-02, chủ app yêu cầu tiêu đề đỡ bị cắt). Lưu `mobile:pins` (`{ videos: id[] tối đa 300, playlists: id[] tối đa 10 }`), xoá dòng hoặc **Xoá toàn bộ dữ liệu** thì pin mất; không gửi mạng. Đây là khác biệt mobile-only được chủ app yêu cầu.
- **Video không có câu (owner 2026-12-24):** video không có phụ đề, hoặc phụ đề chưa tải được (§6.3), cũng ở Tiếp tục học và Gần đây, sắp chung theo `lastOpenedAt`. Loại này giữ nhiều nhất 20 video mới nhất, ngoài các video đã lưu, nên không bao giờ đẩy một video có tiến độ ra khỏi danh sách. Vị trí là thời gian: thẻ Tiếp tục học ghi “3:05 / 10:00 · Xem” kèm thanh tiến độ theo thời gian, hàng Gần đây ghi “3:05 / 10:00 · kênh”. Bấm vào mở ở Xem, bất kể mode dùng lần trước (mode đó không bị ghi đè). Xoá hỏi “Xoá video này cùng chỗ đang xem?”.
- Cài đặt mở từ tab ở bottom bar.
- Không feed cá nhân hoá, không account (tìm kiếm chủ động do người dùng gõ (#209) không phải feed/suggestion bị động; xem bullet tìm kiếm ở trên).
- Trạng thái rỗng: một tiêu đề + một câu hướng dẫn; không có video mẫu hard-code.
- Xoá video: nút **Xoá** hiện trên card + xác nhận inline 2 bước (đã triển khai P1; thay cho long-press→action sheet ở bản thảo — nút hiện hữu dễ khám phá hơn và không cần gesture ẩn). Xoá cả transcript/progress/cache của video.

### 6.3. Player — Xem

```
┌──────────────────────────────┐
│ [←]           [Tra][AI][⛶]  │
│ ┌──────────────────────────┐ │
│ │   YouTube 16:9           │ │
│ └──────────────────────────┘ │
│ Tên video                    │
│ [⏮][Tên danh sách · 2/155][⏭]│
│ [ Xem ] [ Luyện ] [Nghe chép]│
│ Dịch  Giải thích         [☾] │
│                              │
│ 00:12 I've been...      (▶)  │
│       Tôi đã...              │
│ 00:18 to tell you...    (▶)  │
│ ...                          │
└──────────────────────────────┘
```

- Video sticky trên cùng; transcript cuộn dưới.
- **Thanh dịch qua khoảng lặng (2026-12-24):** khoảng lặng không đổi gì ở thanh dịch: giữ câu vừa nghe, nguồn, bản dịch và nút **Giải thích** (hàng active và phụ đề ở Xem theo luật khoảng lặng ngay dưới). Dòng AI đã hiện không bao giờ bị dòng YouTube thay: khi AI lỗi, fallback chỉ lấp các câu AI chưa dịch. Panel extension vốn đã giữ câu qua khoảng lặng.
- **Khoảng lặng giữa câu (sửa 2027-01-02):** câu giờ kết thúc ngay sau từ cuối, nên hàng active và phụ đề ở Xem (cả thanh dưới video lẫn overlay trong video) giữ câu vừa qua suốt khoảng lặng tới câu kế, không ẩn hiện theo từng khoảng — như `playingSegmentId` của extension, trừ việc sau khi câu cuối kết thúc thì mobile ẩn còn extension vẫn giữ câu cuối; trước câu đầu và sau câu cuối thì ẩn.
- Câu đang phát highlight; seek bằng nút **Phát** riêng từng dòng (`startMs + 50ms` qua `seekToSegment`) — bấm vào chữ không seek nữa (#210, quyết định chủ app 2026-12-13: hàng thụ động để chừa mặt cho tra từ bằng tap).
- Auto-scroll bật/tắt trong Settings → Chung; sau lần cuộn cuối của người học thì auto-scroll đợi 8 s (2026-12-24; chạm, kéo và đà trôi đều tính; cuộn do hàng đổi chiều cao thì không; rời Xem là quên). **Câu đang phát luôn nằm trên thanh tab (2026-12-24):** vùng cuộn chừa `scroll-padding-bottom` bằng `--tab-bar-clearance`. Chỉ cuộn mượt khi đi từ một câu sang câu ngay cạnh câu danh sách vừa được cuộn tới; còn lại nhảy thẳng (`behavior: auto`): vừa vào Xem, đồng hồ nhảy xa (tua, sau quảng cáo), sau khi người học đã tự cuộn, hoặc bật reduced motion (cuộn mượt đáp lệch vì hàng chưa từng hiện mới chỉ ước lượng chiều cao). Còn là “vừa vào” cho tới khi chính video đã phát (không phải quảng cáo, đã biết độ dài): trong lúc đó danh sách theo đồng hồ cả khi đang dừng (kể cả seek tiếp tục học đáp sau lần đọc đồng hồ đầu tiên), tới khi người học chạm danh sách. Vào lại Xem lấy câu theo đồng hồ video lúc đó, không phải câu lần trước; sau 0,5 s kiểm tra lại (hàng ngoài màn mới đo đúng chiều cao) và cuộn thêm nếu còn bị khuất, kể cả khi bản dịch tới sau.
- **Vị trí học tiếp ở Xem (2026-12-24):** chỉ lưu sau khi lần vào này đã thấy chính video phát; số 0 đọc trước khi seek học tiếp đáp, và đồng hồ của quảng cáo, không bao giờ ghi đè vị trí đã lưu (đổi lại: tua lúc đang dừng khi chưa phát lần nào thì chỉ được lưu khi phát).
- **Xem không cần phụ đề (owner 2026-12-24, lệch extension):** video không có phụ đề tiếng Anh vẫn mở và phát ở Xem. Chỗ danh sách câu là một dòng nhỏ “Video này không có phụ đề tiếng Anh.”, không có thẻ lỗi; thanh dịch, phụ đề ở Xem và bảng trận đấu của Nghe chép ẩn, app không xin phụ đề VI. Dải quảng cáo chỉ ghi “Có thể đang quảng cáo.”. Sang Luyện vẫn tự đặt đoạn A/B (§6.5); Nghe chép báo “Nghe chép cần phụ đề tiếng Anh. Video này không có.”.
  - **Tải phụ đề lỗi không phải là “không có phụ đề”:** `fetch-failed` / `blocked` / `empty-track` / `parse-failed` mà reply vẫn cho biết video thì Xem cũng phát, dòng nhỏ nói đúng lỗi kèm **Thử lại** (cả ở Luyện và Nghe chép). Thử lại không có phụ đề mới thì chỉ đổi dòng lý do, player giữ nguyên; có phụ đề thì mở lại player, video thành video bình thường ở câu đang xem. Mở panel A/B hay bắt đầu ghi âm thì bỏ lượt Thử lại đang chờ; phụ đề về lúc đoạn A/B đang hiện thì đợi tới khi rời đoạn đó (đổi mode) mới mở lại; panel A/B còn mở nhưng đang ở mode khác thì không giữ lại gì. Request không tới được YouTube (reply không cho biết video) và video chưa từng lưu: bấm từ một hàng kết quả, kênh hay playlist thì vẫn mở Xem, lấy tên, kênh, ảnh và thời lượng của hàng làm thông tin video (reply sau đó nêu được video thì thay); link dán không có gì để hiện thì báo lỗi ngay ở Home, kèm **Thử lại** gửi lại đúng ô nhập. `login-required` và `live-unsupported` vẫn như cũ, không có Thử lại.
  - **Mở lại:** đã lưu video không có câu thì mở được cả khi offline. Lần mở sau hỏi lại phụ đề trước khi vào player: lỗi trước đó thì sau 60 s, “không có phụ đề” thì sau 24 giờ (dán link hay chọn kết quả tìm luôn hỏi); quá 3,5 s chưa trả lời thì mở luôn và bỏ câu trả lời đó. Câu trả lời “không có phụ đề” đã biết chỉ bị thay khi YouTube trả lời lại và nêu được video (ví dụ có track tiếng Anh nhưng tải lỗi thì thành lỗi có **Thử lại**); không có trả lời hay bị chặn thì giữ nguyên. Request không có trả lời cũng không tính là một lần đã hỏi. Câu đã được lưu mà phút đang xem vẫn còn giữ riêng (lưu từ đường khác) thì lần mở sau chuyển phút đó thành câu đang học rồi bỏ mục giữ riêng.
  - **Học tiếp theo thời gian:** chỉ ở Xem, chỉ cho video không có câu: xem vị trí mỗi 1 s khi đang phát (kể cả phát nền), lưu nhiều nhất 5 s một lần, và lưu ngay khi dừng, khi app xuống nền, khi rời. Chỉ đọc sau khi chính video đã phát, và không đọc khi player báo độ dài khác bản lưu (quảng cáo, kể cả quảng cáo mở đầu: nó không tính là video đã phát). Độ dài player đã chứng minh được thì tin hơn bản lưu; độ dài chỉ mới bị nghi (quảng cáo quá 90 s) thì vẫn theo bản lưu, nên quảng cáo dài cũng không ghi đè chỗ đã lưu. Quảng cáo mở đầu có thể nuốt lần seek học tiếp; nếu sau đó video chạy từ đầu (chưa tới 5 s) thì app seek lại đúng một lần, trừ khi learner đã tự tua đi chỗ khác; từ đó tới khi seek tới nơi thì không đọc đồng hồ (chờ tối đa 5 s). Chỗ đã lưu ở cuối video thì lần sau phát từ đầu (luật bên dưới).
- **Video lưu ở cuối thì phát lại từ đầu (2026-12-24, #255):** “cuối” là 5 s hoặc 2 % cuối, lấy số lớn hơn. Mở ở Xem, hay được tự chuyển tới, mà chỗ đã lưu nằm trong đoạn đó (câu đang học bắt đầu trong đoạn cuối, hoặc là câu cuối và sau câu đó chỉ còn tối đa 60 s im lặng/màn kết, hay nó kết thúc trong đoạn cuối; video không có câu thì tính theo phút đã xem) thì phát từ đầu, nếu không video sẽ hết và tự chuyển sau vài giây. Luyện và Nghe chép vẫn giữ câu đang học. Mở lại **chính video đang xem** (**Thử lại**, kể cả khi nhờ đó phụ đề về) không phải mở mới: giữ nguyên chỗ đang xem dù sát cuối.
- **Phát nền ở Xem** (`Settings.backgroundAudio`, mobile-only, mặc định tắt): bật thì video đang phát/buffering ở Xem tiếp tục ra tiếng khi ẩn app hoặc khoá máy; chi tiết §8.8.
- **Tự chuyển video** (`Settings.autoNext`, owner 2026-12-24, #254; mobile-only, mặc định tắt):
  - **Khi nào:** chỉ ở Xem, khi chính video hết: player báo ended (lấy trạng thái của event, vì trạng thái player tự ghi có thể chậm hơn), video đã được thấy phát, biết độ dài bản lưu, độ dài player báo khớp bản lưu (không phải quảng cáo) và đồng hồ ở trong 5 s cuối. Không phải khi quảng cáo hết, dừng gần cuối, hết đoạn A/B, hay event muộn của video trước.
  - **Hàng chờ đi trước** (mục riêng bên dưới): còn video trong hàng chờ thì video kế là video đầu hàng, cả khi công tắc tắt. Công tắc chỉ quyết định danh sách playlist/kênh có đi tiếp hay không.
  - **Video kế (khi hàng chờ trống):** đang học một playlist → video sau nó trong playlist (đọc thêm trang khi cần); video đang xem không còn trong danh sách thì đi tiếp từ vị trí cũ của nó (hàng đã đọc, hoặc `index` của link), không biết vị trí mới bắt đầu từ đầu; hết playlist thì dừng, không sang kênh (một lần đọc tối đa 10 trang; còn trang nữa thì là lỗi “chưa tải được”, không phải hết — lần sau đọc tiếp). Còn lại → video ở hàng sau trong danh sách của kênh theo thứ tự YouTube trả; video đang xem không có ở trang đầu thì lấy video mới nhất chưa phát trong phiên. Mã kênh lấy từ hàng kết quả tìm, màn kênh hoặc reply player đã dùng để lấy phụ đề; chưa có thì hỏi reply player của video đang xem; vẫn không có thì dừng, không đoán theo tên. Bỏ qua video đã phát trong phiên.
  - **Thẻ cuối video:** một lớp tối trong suốt, chữ trắng (đen 70 % ở mọi skin, tương phản ≥4,5:1 kể cả trên khung hình trắng) phủ đúng khung video (không lan ra hai bên), cả khi phóng to; khung hẹp dưới 260px thì nút thu gọn và dưới 200px (khung rất hẹp) nút chỉ còn icon, để còn thấy khung hình cuối; phụ đề trong video ẩn trong lúc đó và nút **Phóng to**/**Thoát toàn màn hình** ở góc luôn hiện. Trên thẻ: tên video kế, “Phát sau N giây”, **Phát ngay**, **Huỷ** (≥44pt). Đếm tới một mốc giờ 5 s, không đếm nhịp. Screen reader nghe một lần. Huỷ bởi: **Huỷ**, phát hoặc tua, đổi mode, mở sheet tra từ/giải thích/dịch/`/btw`, rời màn, hoặc app xuống nền khi không bật Phát nền; nút **Dừng** trên thông báo cũng huỷ. Video kế đã chọn mà đang nạp thì **Dừng** (hoặc app xuống nền khi không bật Phát nền) giữ nó ở trạng thái dừng: app thôi gọi play và pause nó khi player nhận được.
  - **Phát:** video mới nạp vào chính player đó (`loadVideoById`, giữ fullscreen và phiên âm thanh; phụ đề gốc vẫn tắt), ở Xem, từ chỗ đã lưu hoặc từ đầu; vị trí video cũ đã lưu trước đó. Dòng playlist trong Gần đây chuyển sang video mới.
  - **Video không phát được** (không còn, cần đăng nhập, live, cấm nhúng) bị bỏ qua, không lưu; ba video liền thì dừng và báo. Player từ chối video lúc đang mở sheet, hoặc app ở nền mà không bật Phát nền, thì không nhảy: video ở lại với dòng báo của nó. Video không có phụ đề vẫn phát. Video người học tự mở thì không bao giờ bị tự nhảy.
  - **Phát nền** bật thì lượt đổi video chạy cả khi app ở nền hoặc khoá máy, trong chừng mực máy cho JavaScript và YouTube chạy (§8.8, mục khoá máy).
  - **Dừng lại:** một dòng nhỏ dưới video nói lý do (hết playlist, hết video của kênh, chưa biết kênh, chưa tải được, không mở được danh sách, ba video không phát được); đang phóng to thì dòng đó còn hiện trên video trong 5 s. Screen reader chỉ nghe một lần.
  - **Mạng:** chỉ khi bật, app **tự** gửi tới YouTube (không qua lượt chạm): danh sách playlist hoặc kênh và các trang kế, phụ đề video kế, và reply player của video đang xem khi chưa biết kênh. Tắt mà hàng chờ trống thì không gửi gì và không có thẻ; tắt mà hàng chờ còn video thì chỉ tải video đầu hàng (phụ đề, reply player), không đọc danh sách nào. Danh sách đã đọc và video đã phát chỉ nằm trong bộ nhớ phiên app; không lưu gì mới ngoài công tắc.
- **Thanh chuyển video** (owner 2026-12-24; mobile-only), ngay dưới video ở cả Xem, Luyện, Nghe chép và Mẫu câu:
  - [video trước] [tên danh sách + “Video 2/155” + mũi tên lên] [video kế tiếp], mỗi phần ≥44pt, tên nút nói việc nó làm. Không biết vị trí thì bỏ số; nguồn là kênh thì tên kênh và “Video của kênh”; video lẻ mà hàng chờ có video thì “Hàng chờ” và “n video”; video lẻ không có hàng chờ thì không có thanh.
  - Ẩn khi Focus đang ẩn chrome, khi đang gõ, khi đang ghi âm và khi phóng to.
  - **Kế tiếp** = video đầu hàng chờ nếu có, không thì đúng video sau nó trong danh sách (đã xem cũng không bỏ qua, khác tự chuyển). **Trước** = video đứng trước trong danh sách; đang phát video của hàng chờ thì về video phát trước khi hàng chờ bắt đầu. Cần thì đọc thêm trang; hết hai đầu thì nút tắt (`aria-disabled`, focus ở lại) và đọc một dòng “Không còn video kế tiếp/trước đó.” Đang tải và lỗi hiện ngay trong thanh (screen reader nghe từ cùng một dòng trạng thái), chạm lại để thử. Video bị từ chối thì lần chạm sau đi qua nó.
  - Đổi video: lưu chỗ đang học trước, giữ mode (video không phụ đề thì sang Xem, trừ Mẫu câu vẫn ở Mẫu câu), chỉ tự phát ở Xem; Luyện và Nghe chép chỉ nạp sẵn (`cueVideoById`), vẫn cần chạm mới phát (§8.2). Chạm đúp chỉ đổi một lần. Vẫn đổi tại chỗ trong player đang mở như tự chuyển và huỷ đếm ngược đang chạy ngay ở lượt chạm, trước khi đọc danh sách. Lượt còn đang tải bị bỏ khi người học bắt đầu gõ, bắt đầu ghi âm, app xuống nền mà không bật Phát nền, hoặc chọn một video trong sheet (lựa chọn đó thắng); `/btw`, tra từ, ghi âm và game theo luật đổi video hiện có.
  - Danh sách chỉ được đọc khi người học chạm (thanh hoặc sheet), giữ trong memory phiên app.
- **Sheet danh sách** (chạm ô giữa của thanh, mọi mode; dùng bottom sheet chung §6.8): tiêu đề là tên danh sách kèm chỗ đang học. Thứ tự: **Hàng chờ · n** (ẩn khi trống; mục riêng bên dưới), rồi danh sách với dòng đang phát ghi **Đang phát** (hàng chờ trống thì sheet cuộn tới dòng đó khi mở; còn video chờ thì mở ở hàng chờ) và **Xem thêm**. Công tắc **Tự chuyển video** (cùng cài đặt với Cài đặt, kèm một câu nói app tự hỏi YouTube) nằm trên dòng tiêu đề của danh sách vì chỉ điều khiển playlist/kênh. Chạm một video thì phát và đóng sheet. Video lẻ có hàng chờ thì sheet chỉ có hàng chờ. Dòng video trong danh sách cũng có nút **Thêm vào hàng chờ**, trừ dòng đang phát. Đang phát video của hàng chờ thì danh sách là danh sách trước khi hàng chờ bắt đầu.
- **Hàng chờ** (owner 2026-12-24, #255, làm gọn cùng ngày; mobile-only):
  - **Thêm:** mỗi dòng video trên Home (kết quả tìm, trong kênh, trong playlist) và trong danh sách của sheet ở Player có đúng một nút **Thêm vào hàng chờ** (≥44pt, tên nút có tên video), đứng cạnh vùng chạm của dòng, không lồng trong nó. Thêm vào cuối hàng; đã thêm thì nút hiện dấu chọn (không ghi số thứ tự), bấm lần nữa là bỏ ra. Đầy 50 thì một dòng “Hàng chờ đã đủ 50 video.” Dòng Gần đây không có nút này; không có menu.
  - **Thanh trên Home:** khi hàng chờ có video, một thanh mỏng ngay trên thanh tab: **Hàng chờ · n** (mở sheet chỉ có hàng chờ) và **Phát** (mở video đầu hàng ở Xem, ra khỏi hàng khi mở được; không mở được thì thanh ghi lý do và video ở lại hàng). Danh sách được chừa thêm chỗ cuối để thanh không che dòng nào; đang gõ ở ô tìm thì ẩn; hàng chờ trống thì không có thanh.
  - **Trong sheet:** mỗi video một dòng: ảnh, tên, chữ **Phát kế tiếp** ở dòng đầu, rồi **Đưa lên đầu** (trừ dòng đầu) và **Bỏ**. **Xoá hết** hỏi một lần (ở sheet chỉ có hàng chờ, nút nằm trên dòng tiêu đề). Chạm một dòng là phát ngay và ra khỏi hàng, các video khác giữ nguyên.
  - **Thứ tự phát:** hàng chờ → nếu **Tự chuyển video** bật thì playlist đang mở hoặc kênh, **sau video đang phát trước khi hàng chờ bắt đầu**; tắt thì dừng. Mở từ Home, trước đó không có gì: theo luật của video mở riêng.
  - **Hàng chờ tự phát cả khi Tự chuyển video đang tắt** (người học đã tự xếp, như YouTube): chỉ ở Xem, cùng thẻ đếm ngược 5 s và cùng các cách huỷ. Không phát được và không còn gì trong hàng thì dừng, ghi “Video trong hàng chờ không phát được.”
  - **Video trong hàng chờ** là một video mở riêng: có dòng video trong Gần đây, dòng playlist giữ nguyên chỗ. Video đã xem trong phiên vẫn phát vì người học tự chọn; không phát được thì bỏ qua như luật trên và ra khỏi hàng. Video đang hiện trên Player tự ra khỏi hàng, nên không phát hai lần liền.
  - **Đang đếm ngược** mà mở sheet thì lượt đếm chờ: đóng sheet không chọn gì thì đếm lại 5 s theo hàng chờ lúc đó, nên **Phát ngay** và thẻ luôn ghi đúng video sẽ phát. Đã bấm **Huỷ** thì mở rồi đóng sheet không đếm lại. Video đã hết mà chưa có gì để phát, người học thêm vào hàng trong sheet thì đóng sheet là đếm. **Huỷ** không đụng hàng chờ.
  - **Chỉ trong phiên mở app:** tối đa 50 video, không lưu, tắt app là mất; **Xoá toàn bộ dữ liệu** cũng xoá. Thêm vào hàng chờ không gửi request nào.
- **Hẹn giờ tắt** (owner 2026-12-24, #256; mobile-only, chỉ ở Xem):
  - **Nút:** biểu tượng trăng (44pt, tên “Hẹn giờ tắt”) ở cuối hàng Xem cùng **Dịch** và **Giải thích**; hàng này vì vậy luôn có ở Xem, kể cả video không phụ đề hay khi tắt dịch. Đang hẹn thì nút ghi số phút còn lại (“28'”) hoặc “Hết video”, tên nút nói đủ. Một dòng ở cả màn 320pt với chữ 130 %: chữ trạng thái dịch nhường chỗ trước (không vừa thì chỉ còn cho screen reader; khi dịch lỗi, nút **Thử lại** mang màu lỗi và tên có “Lỗi dịch”), icon của **Dịch**/**Giải thích** rồi của nút hẹn giờ ẩn sau (đo theo bề rộng hàng bằng rem).
  - **Sheet** (bottom sheet chung §6.8): 15, 30, 45, 60 phút, **Hết video này**; lựa chọn đang bật có dấu chọn; đang hẹn thì có **Tắt hẹn giờ**. Chọn xong sheet đóng. Mở sheet lúc đang đếm ngược video kế thì lượt đếm chờ như sheet danh sách.
  - **Mốc giờ** giữ trong memory phiên app, không lưu. Số phút tính từ giờ kết thúc, đếm lại nhiều nhất 30 s một lần và khi app hiện lại. Dùng một lần rồi tắt, kèm một dòng “Đã tắt theo hẹn giờ.” dưới video (cũng ở `role=status`); phát lại thì dòng đó mất.
  - **Tới giờ:** dừng ở cuối câu đang nói, chờ tối đa 15 s; khoảng trống hoặc không phụ đề thì dừng ngay; đang quảng cáo thì dừng khi video trở lại. Đếm ngược, video kế đang nạp và lượt chuyển đang tải đều bị huỷ, và mở/đóng sheet sau đó không đếm lại. Không phụ thuộc **Tự chuyển video**.
  - **Hết video này:** dừng khi video đang có hết; hàng chờ và danh sách đều không đi tiếp. Người học tự đổi video thì áp cho video mới.
  - **Luyện / Nghe chép:** tới giờ không cắt bài đang làm; quay về Xem app không tự phát, chỉ có dòng báo. Giờ hẹn trôi qua khi không ở màn Player thì bỏ, video mở sau đó phát bình thường.
  - **Khoá máy:** bật **Phát nền** thì app giữ thêm một đồng hồ native (§8.8, mục khoá máy). Tắt **Phát nền** thì video đã dừng khi app xuống nền.
- Nút loa từng câu đọc câu đó bằng TTS (ưu tiên Google Gemini TTS khi bật + có key → Kitten TTS trên máy nếu đã tải model → OS TTS).
- **Phụ đề ở Xem** (owner request 2026-12-15, mở rộng 2027-01-01): khi `Settings.pageSubtitle` bật, Player vẽ câu đang phát (EN) và bản dịch VI của chính câu đó khi bật dịch (đang tải thì giữ dòng VI trống cho khỏi nhảy chiều cao, giống extension) theo vị trí `Settings.pageSubtitleInVideo`: `false` (mặc định) vẽ thanh riêng ngay dưới khung video (surface `below`, cỡ gốc 16/14px — bằng transcript Xem), `true` vẽ overlay trong video (surface `in-video`). **Chạm từ để tra (2027-01-02):** khi bật tra từ, dòng EN của cả hai surface là vùng `[data-lookup-text]` để tap-word mở sheet Tra từ (dừng video theo `pauseVideoOnLookup` như mọi lookup); dòng VI và phần còn lại của thanh/overlay không nhận chạm. Cả hai ẩn ngoài **Xem**, khi `adSuspected`, khi Nghe chép/Luyện (card bài tập đã hiện câu mục tiêu; không lộ đáp án), khi transcript rỗng, trước câu đầu/sau câu cuối (khoảng lặng giữa hai câu vẫn giữ câu vừa qua), khi có lỗi video hoặc thẻ chuyển video. **Overlay trong video:** nằm trên iframe YouTube (`pointer-events: none` để không chặn điều khiển video; riêng dòng EN chuyển `pointer-events: auto` khi bật tra từ), neo sát đáy video (`bottom: 0`, padding trong 4px), surface `in-video`, chữ EN/VI mặc định trắng, weight EN 700 / VI 500 giống transcript, viền tự động Drop Shadow, VI opacity 0.85 (cùng tỉ lệ dark của transcript), nền trong suốt; cỡ chữ adaptive theo bề rộng khung video qua container query `cqw`: EN `clamp(10px, 4.444cqw, 28px)`, VI `clamp(8px, 3.611cqw, 20px)`, nhân `sizePercent` (đạt 16/13px ở khung ~360px — gọn hơn thanh dưới 16/14px một chút, tự phình tới trần 28px/20px ở fullscreen landscape/tablet, sàn 10px/8px ở khung ngang nhỏ; preview dùng 16/13px đại diện), line-height 1.35. **Thanh dưới video:** nằm ngay dưới wrapper player, full width, nền trong suốt để lộ nền theme/skin app (chấm bi và đường kẻ như vùng bên dưới, không tô đặc `var(--background)` — sửa 2027-01-02 theo yêu cầu chủ app), chữ/border tự động theo token app (EN `var(--foreground)`, VI `color-mix` 75% sáng / 85% tối của `var(--foreground)`, border dưới pha `var(--foreground)` 10% sáng / 16% tối — sửa 2027-01-02 để theo theme và skin app thay vì nền YouTube trắng/đen của extension), cỡ gốc 16/14px (bằng transcript Xem), padding 8/10px; weight EN 700 / VI 500; màu chữ tuỳ chỉnh và nền tuỳ chỉnh ghi đè giữ nguyên như extension; bị ẩn khi fullscreen stage phủ toàn màn hình. Fullscreen stage (§8.2) chỉ còn thấy phụ đề khi chọn **Trong video** (overlay là lớp app nên phủ trên video khi phóng to); nút fullscreen native của YouTube bị tắt (`fs: 0`). Không có content script hay thanh ngoài trang trên mobile; cả hai surface dùng `resolvePageSubtitleStyle` của `lib/page-subtitle-style` (mobile bọc thêm lớp đổi nền/chữ tự động của thanh dưới sang token app trong `mobile/src/state/subtitle-overlay.ts`) và cùng field `Settings.pageSubtitleStyle` (font mặc định **Nunito** từ 2027-01-02; weight/italic/màu/cỡ/kiểu viền/độ đậm viền/nền tuỳ chỉnh giống extension; VI mặc định italic). Caption gốc của YouTube vẫn tắt (`cc_load_policy: 0`) để không lộ đáp án ở Nghe chép.
- Header: **Quay lại**, **Tra từ**, **Hỏi AI** (`/btw`; chỉ khi bật, ẩn ở Nghe chép), **Chế độ tập trung**; **tên video nằm dưới khung video** khi không Focus (sau thanh phụ đề dưới video nếu có, tối đa 2 dòng, ẩn trong Focus và khi phóng to — chủ app 2027-01-02), không còn trong header. **Dịch**, **Giải thích** và nút trăng (hẹn giờ) ở hàng Xem dưới tab chế độ. Không có menu “⋮”.
- Xoay ngang: app fullscreen stage giữ khung 16:9 vừa viewport, overlay vẫn hiện (xem §8.2).
- “Học câu này” trên row → chuyển mode, giữ segment.
- **Gọn hàng transcript (2026-12-24, lệch extension):** hàng đang phát là khung bo góc thụt trong lề 16px như danh sách ở Luyện (không còn dải viền tràn mép); nút **Phát** từng hàng chỉ là vòng tròn (mục tiêu 44pt, vòng focus, đổ nền khi nhấn), không khung vuông `.btn-press`. Header, tab chế độ, các thanh, card và danh sách của Player dùng chung lề 16px.
- **Dòng dịch mặc định nghiêng (2027-01-02):** mọi chữ dịch tiếng Việt hiển thị trong app (transcript Xem, phụ đề Xem, thẻ Mẫu câu, nghĩa lookup, bản dịch đoạn Trình duyệt dịch, bản dịch trên card Luyện/Nghe chép và danh sách câu Luyện) mặc định in nghiêng. **Dòng dịch ở Luyện và Nghe chép (2027-01-02):** thẻ Luyện hiện bản dịch VI một dòng (`line-clamp-1`, 11px, `text-muted-foreground`) ngay dưới câu đích; danh sách câu Luyện hiện bản dịch dưới câu EN theo `Settings.transcriptStyle` VI (13px, `foreground/75` sáng / `foreground/85` tối, không phải vùng tra từ); thẻ Nghe chép chỉ hiện bản dịch (13px) sau khi câu đã **Kiểm tra** hoặc **Xem đáp án**, dưới đáp án/diff; đang tải thì hiện `Đang dịch…` (11px) ở chỗ đó. Hàng đợi ẩn chữ của Nghe chép không bao giờ hiện bản dịch hay `Đang dịch…`.
- **Kiểu chữ transcript (2027-01-02):** câu EN (gốc 16px ở Xem, 14px ở danh sách Luyện; extension 14px) và bản dịch VI (gốc 14px; extension 13px) dùng `Settings.transcriptStyle`; màu EN luôn `foreground` (hàng đang phát giữ nền secondary tint), màu VI dùng `foreground/75` ở sáng và `foreground/85` ở tối cho cả hàng đang phát lẫn hàng thường (đủ tương phản ≥4.5:1 trên nền tint ở mọi skin, sửa 2027-01-02 sau phản hồi khó đọc ở dark mode); tỉ lệ màu này là chuẩn mặc định dùng chung với phụ đề (row dưới 75%/85%, overlay VI 85%).
- **Caption gốc (2026-12-24):** `unloadModule('captions')` chạy ở `onReady`, `onStateChange` và `onApiChange` (module có thể nạp muộn lúc đang dừng), để phụ đề YouTube không lộ đáp án. Ở `onApiChange` còn gỡ lại sau 250, 1000 và 2500 ms vì module có thể vẽ chữ sau lần gỡ đồng bộ (đã kiểm chứng trên simulator, 2026-12-24); không dùng `setOption('captions','track',{})` (hiện cả câu). Module cũng có thể tự nạp giữa lúc đang phát liền mạch mà không có event nào (thấy trên iOS 27.2 ở Xem), nên đang phát thì gỡ lại mỗi 2 s và gỡ sau mỗi lần seek. Sau khi mount và sau mỗi lần chuyển sang trạng thái không phát (pause, hết, cued, chưa chạy) còn gỡ lại thêm 5 s rồi dừng hẳn: ở lần mở đầu tiên sau khi bật app, module nạp xong lúc đã dừng có thể để chữ lại trên khung hình đứng yên (thấy trên iPhone, 2026-12-24). Huỷ player thì dọn hết timer.

### 6.4. Player — Nghe chép

```
┌──────────────────────────────┐
│ ←  Nghe chép       4/38  ⚙️  │
│ [ mini video 16:9 ]          │
│                              │
│  Câu 4                       │
│  [ ▶ Nghe câu ]              │
│                              │
│  "................................"
│  [ Nhập những gì bạn nghe... ]
│                              │
│  [ Kiểm tra ]   [ Gợi ý ]    │
│                              │
│  ▸ Đã nghe 3 câu             │
├──────────────────────────────┤
│ [Câu trước]  [Bỏ qua] [Câu sau]
└──────────────────────────────┘
```

- Focus mode: ẩn chrome (header, hàng tab chế độ, thanh chuyển video/thanh dưới video và thanh điều hướng dưới), card câu hỏi chiếm phần còn lại; video vẫn 16:9 (full bề rộng ở portrait, cao tối đa 45dvh ở viewport ngang thấp). Ở Xem, hàng **Dịch / Giải thích / AI / hẹn giờ tắt** vẫn hiện trong Focus (chủ app 2027-01-02). **Chạm mép trên hoặc mép dưới màn hình** hiện lại chrome (header + tab chế độ + thanh dưới + thanh điều hướng dưới) cho tới khi đổi Focus/mode/video hoặc rời màn; nút **Thoát tập trung** trong header tắt Focus, và khi chrome đang ẩn có thêm nút tròn **Thoát tập trung** ở góc dưới bên phải (một chạm tắt Focus, chủ app 2027-01-02). Video không bao giờ thu thành thumb.
- Không autofocus input để tránh bật bàn phím ngoài ý muốn; tap input mới mở bàn phím.
- **Nghe câu** phát một lượt (repeats 1, gap 0); replay bằng nút.
- **Tốc độ nghe:** một control chung với Luyện và extension, sáu bước 0.5x–2x (44pt, hẹp thì 3+3; 2026-12-24).
- **Kiểm tra**:
  - Đúng/không đúng đều hiện diff từng từ.
  - Đáp án đúng hiện sau khi check hoặc reveal.
  - Nút sau check: **Nghe lại**, **Thử lại**, **Câu sau**.
  - Hidden command được nhận diện trước khi check.
- **Gợi ý** reveal đáp án; đánh dấu `revealed`.
- **Bỏ qua** đánh dấu `skipped`; không commit game.
- Queue mặc định từ câu đầu; resume đúng câu đang làm sau khi kill app. Câu chữ của cùng video đổi (bản lưu rồi bản tải lại) thì phiên đang mở bỏ đáp án và nháp của câu không còn khớp, như khi nạp phiên đã lưu (2026-12-24).
- Summary: số câu đã check/đúng/tỉ lệ, số ngộ/boss nhận được, nút **Làm lại** / **Về Home**.
- Câu quá dài: card scroll trong vùng an toàn; không cắt text.
- Dưới card là danh sách câu **Hàng đợi** dạng ẩn chữ như extension (`SegmentList` concealed): số thứ tự, mốc giờ, chip Đã kiểm tra/Đã xem/Bỏ qua; hàng thụ động — chỉ nút **Phát** từng hàng mới chọn câu đang làm + phát 1 lượt (#210). Mỗi hàng ẩn chữ là một dòng: số, mốc giờ, chip, rồi nút **Phát** ở cuối (2026-12-24, lệch extension). Card ghim trên theo chiều cao tự nhiên đã thu gọn (cao hơn khoảng trống thì cuộn trong card, xem **Card ghim** bên dưới), danh sách bên dưới là vùng cuộn chính. Header card Nghe chép và Luyện luôn là **một hàng** ở 360px (2026-12-24): Nghe chép xếp tiêu đề Câu x/y trên dòng mốc giờ + chip trạng thái (bỏ eyebrow/vòng icon của extension), nút ở bên phải; khi có thêm **Giải thích** (hoặc **A/B** ở Luyện) thì các nút header chỉ còn icon 44pt có `aria-label`.
- Video full bề rộng theo khung 16:9 ở portrait, cao tối đa 45dvh ở viewport ngang thấp để phần dưới còn dùng được (`videoWidthCss()`, owner 2027-01-02 — thay giới hạn 24dvh cũ; xoay ngang không reload iframe). Nút **Tập trung** ở header (thay nút thu gọn cũ, review bố cục theo yêu cầu chủ sản phẩm) bật/tắt chế độ tập trung: bật thì ẩn chrome — header, hàng tab chế độ, thanh chuyển video/thanh dưới video và **thanh điều hướng dưới** cùng (riêng hàng **Dịch / Giải thích / AI / hẹn giờ tắt** ở Xem vẫn hiện); chạm mép trên/dưới màn hình hiện lại chrome cho tới khi đổi Focus/mode/video hoặc rời màn; nút tròn **Thoát tập trung** ở góc dưới bên phải tắt Focus ngay khi chrome đang ẩn; tắt Focus thì hiện lại tất cả. Mặc định bật khi vào Luyện/Nghe chép, tắt ở Xem và Mẫu câu (§6.11); rời Player luôn tắt (nav hiện lại). Strip thông tin chỉ còn thanh tiến độ + nhãn (bỏ thumbnail/kênh/badge trùng tab của extension VideoHeader), ẩn hẳn ở Xem.
- Mobile bỏ các dòng hướng dẫn tĩnh của extension cho gọn trên màn hình nhỏ (hint dưới card Nghe chép, disclosure thường trực và câu hướng dẫn trạng thái lúc rỗi ở Luyện); trạng thái động, lỗi và lý do nút Kiểm tra tắt vẫn hiện.
- **Thứ bậc nút (2026-12-24, lệch extension):** mỗi card chỉ một nút tô đặc. Chưa nghe câu thì **Nghe câu** (icon Play) là nút chính và **Kiểm tra** viền; đã nghe thì **Phát lại** (RotateCcw) viền và **Kiểm tra** là nút chính. Nhãn nút chính đậm; hàng Câu trước / Câu sau / Bỏ qua cùng lưới nhưng mờ (không nền/viền/bóng, 13px); thu khoảng trống trên header card. “Đã nghe” nhớ theo từng câu, xoá khi **Làm lại từ đầu** hoặc đổi video; khi bảng tổng kết đang hiện thì nút trên card đều viền.
- **Bước tiếp sau khi trả lời (owner yêu cầu, chung hai app từ 2026-12-24):** đã **Kiểm tra** (hoặc **Xem đáp án**) thì **Câu sau** ở hàng điều hướng là nút tô đặc; **Phát lại / Thử lại** vẫn viền (owner yêu cầu cho sau **Kiểm tra**; áp cả sau **Xem đáp án** là quyết định của controller); bảng tổng kết đang hiện hoặc không còn câu để tới thì không tô. Đang phát thì nút **Nghe câu / Phát lại** thành **Dừng** (bấm được, dừng lượt). Ở câu cuối mà còn câu chưa trả lời, **Câu sau / Bỏ qua** nhảy về câu chưa trả lời đầu tiên để tới được bảng tổng kết. Ô gõ tắt autocorrect, tự viết hoa và kiểm tra chính tả.
- **Bàn phím (2026-12-24, lỗi trên Android):** ô gõ có `enterKeyHint="done"`; **Enter** kiểm tra câu rồi đóng bàn phím, không xuống dòng (bỏ qua khi đang ghép chữ IME, khi giữ phím hoặc ô trống). Ô đã có chữ thì **Kiểm tra** là nút tô và **Nghe câu** viền, kể cả khi chưa nghe. Khi ô đang có focus, cả hàng nút (Nghe câu / Xem đáp án / Kiểm tra) được cuộn lên trên bàn phím theo `visualViewport`, lại cuộn khi chữ xuống dòng.
- **Một panel trạng thái (chung hai app từ 2026-12-24):** thanh tiến độ và game gộp vào một panel trên card (hàng tiến độ, rồi **bảng trận đấu** dùng chung `components/game/`, design spec “Bảng trận đấu”; không thêm khung), chữ meta viết thường, chữ nhỏ nhất 11px, chip chiêu cao 44px. Cao đầy đủ ≤112px (cả Băng từ, skin viền trên dày 4px) và không đổi trong lúc kiểm tra. Khi ô gõ đang focus hoặc đang ghi âm, hàng tiến độ ẩn và bảng thu còn một hàng ≤40px để ô gõ, nút và bàn phím vừa 360×640; hết focus thì bảng mở lại sau 120ms hoặc sau khi nhấc tay, để nút đang bấm không chạy mất. Game tắt hoặc không có caption thì chỉ còn hàng áp dụng được; không hàng nào thì không có panel. Áp dụng cho cả §6.5. Lệch extension: mốc cao ≤112px/≤40px (hàng đầu của panel extension còn mang hai nút Tàng Kinh Các và Hành trình) và mở lại sau 120ms (extension gập khi ô đang có chữ và chỉ mở khi focus rời card).
- **Card ghim (2026-12-24):** card (Nghe chép, Luyện, A/B thủ công) cao tối đa tới mép trên thanh tab (cao hơn thì cuộn trong card), không còn đệm trống dưới card trước danh sách.
- **Bản dịch câu đang làm (2027-01-02):** khi bật dịch, thẻ Nghe chép hiện bản dịch VI sau đáp án/diff khi câu đã kiểm tra hoặc xem đáp án (chưa lộ thì không gửi gì và không hiện gì; xem §8.6).
- **Card đã trả lời (2026-12-24):** sau **Kiểm tra** / **Xem đáp án** (cả Luyện sau Kiểm tra), các hàng nút đứng yên, chỉ phần chữ phía trên cuộn và mở sẵn ở cuối (chỗ diff). Ô gõ thấp lại; không gõ gì thì không vẽ ô trống. Mở **Tuỳ chọn** hoặc có bảng tổng kết thì cả card cuộn như trên.
- **Kết quả theo câu (2026-12-24):** đòn đánh và thẻ chỉ hiện ở đúng câu và đúng chế độ vừa kiểm tra; đổi câu hoặc đổi chế độ là bỏ, quay lại không hiện lại. Chạm thẻ mở lớn; hạ boss mở trang chân kinh toàn màn hình sau khi đòn đánh chạy xong (reduced motion thì mở ngay; rời câu hoặc bấm **Thử lại** trong lúc chờ thì mở ngay lúc đó, và Nghe chép không tự phát lại câu dưới trang; lượt lưu chậm về lúc đang gõ (ô đang focus có chữ) hoặc đang ghi âm thì chờ tới khi câu đó được kiểm tra hoặc bị rời; không bao giờ mở đè lên bản đang ghi; Back trong lúc chờ không ăn mất trang). Đóng bằng chạm (bỏ qua 400ms đầu và cú chạm kết thúc bôi đen), **Đóng** (cũng bỏ qua cú chạm trong 400ms đầu) hoặc Back. Lên cấp thì chữ **+N XP** của lượt đó thành **Lên cấp N**.
- **Đóng tra từ / Giải thích (2026-12-24):** ở Nghe chép/Luyện chỉ phát tiếp khi lượt phát còn sống (sheet mở quá khoảng 2 s thì lượt đã kết thúc, bấm phát lại); dừng phát hoặc bắt đầu ghi âm huỷ lệnh phát tiếp đang chờ; đổi chế độ trong lúc chờ cũng huỷ. Xem giữ như cũ. Áp dụng cho cả §6.5.

### 6.5. Player — Luyện

```
┌──────────────────────────────┐
│ ←  Luyện           4/38  ⚙️  │
│ [ mini video ]               │
│                              │
│  Câu 4                       │
│  [ ▶ Nghe mẫu ]              │
│                              │
│  [ ● Ghi âm ]                │
│  ▁▂▃▅▇▅▃▂▁  waveform        │
│                              │
│  [ ▶ Nghe giọng mình ]       │
│  Máy nghe: "I've been..."    │
│                              │
│  [ Kiểm tra ]  [ Thử lại ]   │
│  [ Câu sau ]                 │
└──────────────────────────────┘
```

- **Nghe mẫu** phát một lượt; pause trước khi ghi.
- Bấm **Ghi âm**:
  - Lần đầu: sheet giải thích quyền micro + disclosure; xin quyền. Sheet chỉ mở khi bấm **Ghi âm**, không tự mở khi vào Luyện (2026-12-24).
  - Đang ghi: timer + waveform từ `AnalyserNode`; nút **Dừng**.
  - Dừng: tạo blob, hiện **Nghe giọng mình**; STT chạy live trong lúc ghi hoặc kết thúc khi dừng.
- **Máy nghe** hiện partial transcript; badge engine **Trên máy** / **TinyASR** / **Gemini**. Card hint model TinyASR khi chưa tải/đang tải/lỗi (`liveTranscriptCardHint`).
- **Kiểm tra** chỉ bật khi có transcript không rỗng; diff target vs transcript; text-match.
- **Thử lại** xoá take + transcript, không commit game.
- **App chuyển nền (2026-12-24):** iOS báo inactive cả khi hiện hộp xin quyền và khi kéo Control Centre, nên chỉ bỏ take đang ghi (hoặc đang chuẩn bị ghi khi đã có quyền); take đã xong được giữ (đang phát thì dừng), kết quả Kiểm tra đang hiện bị xoá. Take mới không bao giờ mang kết quả của take cũ. Trang đã ẩn khi recorder vừa mở xong thì huỷ luôn, không ghi.
- **Video chạy giữa lúc ghi (2026-12-24):** video còn đang tải lúc bấm **Ghi âm** thì được giữ không cho tự chạy, ghi âm không phải chờ. Nếu video vẫn phát trong lúc ghi thì dừng ngay, bỏ bản ghi (kể cả chữ Máy nghe) và hiện “Không dừng được video trước khi thu — bấm Ghi âm để thử lại.” Khi app trở lại, chỉ Xem thả lệnh giữ đó; Luyện và Nghe chép giữ (hộp xin quyền micro cũng làm app rời rồi quay lại).
- **Phát** ở một hàng dừng việc nghe lại bản ghi trước khi phát mẫu.
- Đang phát mẫu / nghe lại: dòng trạng thái chỉ dành cho trình đọc màn hình (nút **Dừng** đã nói), card không đổi chiều cao.
- **Câu trước / Câu sau / Bỏ qua** như extension.
- Nếu STT unavailable/denied: vẫn ghi/nghe lại; hiện hint “Không có Máy nghe — tự nghe và so sánh”; **Kiểm tra** disabled; không commit game.
- Nếu Gemini lỗi: hiện lỗi + nút thử lại; không tự chuyển engine (không silent fallback).
- Bảng trận đấu (§6.4) hiện trên card nếu game bật; commit đúng một lần/video+câu/phiên dùng chung Nghe chép (nút Kiểm tra) và Luyện (nút Kiểm tra) qua counted-set của phiên như extension. Thỉnh Kinh, Tàng Kinh Các, Hành trình và share thuộc các phase sau. Mỗi take ghi xong của câu có caption cộng một attempt vào Progress dùng chung (nền cho thanh "Đã luyện" và chip trạng thái ở danh sách câu); take của đoạn A/B thủ công không ghi Progress.
- Không lưu audio; chỉ giữ trong memory của take hiện tại.
- Dưới card là danh sách câu như extension (hiện chữ, vòng số, chip Đạt/Luyện lại + attempts theo Progress đã lưu, thẻ Hiện tại); hàng thụ động — chỉ nút **Phát** từng hàng mới chọn câu + phát mẫu 1 lượt (#210; chuyển câu bằng nút điều hướng trên thẻ vẫn không tự phát, theo §8.2). Card ghim trên, danh sách cuộn bên dưới như §6.4.
- Thanh tiến độ "Đã luyện n/total" (icon Captions) như extension; Nghe chép giữ "Đã chép" (Headphones). Strip đã thu gọn ở §6.4 (chỉ thanh tiến độ).
- Vào Luyện video 16:9 như §6.4 (full bề rộng ở portrait, cao tối đa 45dvh ở viewport ngang thấp); nút Tập trung, nút góc dưới **Thoát tập trung** và chạm mép hiện lại chrome như §6.4.
- **Bản dịch câu đang làm (2027-01-02):** khi bật dịch, dưới câu đích trên card Luyện hiện bản dịch VI một dòng; từng hàng danh sách Luyện cũng hiện bản dịch VI dưới câu EN (hàng đang tải hiện `Đang dịch…`). Đoạn A/B thủ công không có câu đích nên không có bản dịch (§8.6).
- Video không có caption (#175): thẻ lỗi + **Thử video khác** + **Luyện A/B thủ công** (§6.9); phụ đề tải lỗi thì thẻ nói đúng lỗi, **Thử lại** thay chỗ **Thử video khác** (§6.3, owner 2026-12-24). Panel Tự đặt A/B đặt điểm tại thời điểm hiện tại (nudge ±0,1 giây, tối thiểu 0,5 giây), **Nghe thử** phát đoạn một lượt; **Luyện đoạn này** dùng chính DrillCard ở trên với nhãn “A/B thủ công”, nút **A/B** ở header quay lại panel. Draft là state của phiên app, reset khi đổi video, không lưu mốc/không ghi transcript. Đoạn thủ công không có câu đích nên **Kiểm tra** tắt (gate `no-target` như extension), không commit game/attempt; ghi + Máy nghe + nghe giọng mình vẫn dùng như câu thường.
- **Thứ bậc nút (2026-12-24, lệch extension):** như §6.4 (nhãn đậm, hàng điều hướng mờ, header card gọn). Chưa có take: chỉ **Ghi âm** tô. Có take: chỉ **Kiểm tra** tô khi kiểm tra được, **Nghe mẫu / Nghe giọng mình / Thử lại** viền; đã kiểm tra thì **Thử lại** là nút tô.
- **Phát lại trên card (2026-12-24):** khi **Nghe mẫu / Nghe giọng mình** đang chạy mà đã có take, chỉ hàng hai nút đó đổi thành **Dừng**; diff, **Thử lại** và **Kiểm tra** giữ nguyên chỗ (**Thử lại** dừng luôn lượt phát). Câu đích hiện đầy đủ, không cắt hai dòng (card cuộn nếu dài).

### 6.6. Hành trình

```
┌──────────────────────────────┐
│ ←  Hành trình      Quyển 1   │
│ Cấp 7 · XP ▓▓▓░░░            │
│ Chặng 3: ...                 │
│                              │
│  [map dọc 9 chặng]           │
│  ▸ Boss 3 (khoá)             │
│  ▸ Ngộ gần đây               │
│                              │
│ [ Tàng Kinh Các ]            │
│ [ Thỉnh Kinh ]  [ Chia sẻ ]  │
└──────────────────────────────┘
```

- Full-screen tab, không drawer.
- **Gọn (chung hai app từ 2026-12-24):** dòng dưới tiêu đề không lặp Cấp (đã có ở hàng chỉ số). Chặng chưa tới thu còn một hàng: số, tên, icon khoá (đọc là “Chưa tới”), đếm kiếp nạn. Chặng đang đi/đã qua giữ đủ chi tiết. Lệch extension: lề 16px (cả Tàng Kinh Các); chủ đề, boss, đồng hành của chặng chưa tới xem trong sheet chi tiết (extension mở ngay tại hàng).
- Map dọc 9 chặng/quyển; boss node; tap xem chi tiết.
- Tàng Kinh Các: chọn quyển, list 9 trang + final; reader full-screen; arrow keys chỉ dành cho tablet có keyboard (optional). Tab **Ngộ** là lưới thẻ dùng chung với extension (`components/game/NgoCardGrid.tsx`, design spec “Tàng Kinh Các”, 2026-12-24): 9 chặng × 9 thẻ, ba cột, thẻ lớn có **Chia sẻ**; Android back đóng thẻ lớn trước khi rời màn hình.
- Thỉnh Kinh: thẻ ghi rõ kết quả ván/quyển kế và áp dụng ngay khi bấm (như extension `PrestigeCard` — không bước xác nhận thứ hai vì Thỉnh Kinh không phá dữ liệu), reset journey, mở quyển kế; giữ level/XP/streak/scripture/ngộ.
- Xoá hành trình: xác nhận 2 bước; chỉ xoá `game:dictation` + `game:play`.
- **Luật game mới (2026-12-24, cùng engine `lib/dictation-game` và storage với extension, design spec §22):** XP không bao giờ giảm; boss 400 HP cần nhiều câu; bảng trận đấu dùng chung (design spec “Bảng trận đấu”) hiện máu boss `hp/400` hay `Kiếp n/9` của tiểu yêu và con dấu `−N` / **Hạ!** / **Chạy!**; chặng đã qua mà thiếu trang ghi “Đã qua kiếp nạn · Chưa mở trang”.
- Share: chọn card (chặng/ngộ/tổng kết) → render PNG 1080×1350 (cùng đường vẽ với extension, `components/game/share-canvas.ts`; ảnh ngộ mang bậc thẻ) → share sheet.
- Hàng chỉ số: Cấp, XP, Chuỗi và số thẻ theo bậc của quyển đang chơi (`components/game/TierCounts.tsx`, design spec “Hành trình”, 2026-12-24). Cả khối thẻ là một nút mở Tàng Kinh Các ở tab Ngộ của quyển đó; quay lại (nút, vuốt hoặc Android back) thì focus về khối.
- Game tắt: tab ẩn; Tàng Kinh Các vẫn mở từ Settings → Chung.
- Reduced motion: bảng trận đấu hiện thẳng trạng thái cuối; hình, ô từ và thanh Nộ `aria-hidden`, thanh máu `role="img"` có nhãn, một vùng `role="status"`, tên/số là text thật.

### 6.7. Cài đặt

Bốn tab trên cả hai app (owner request 2027-01-01, extension đồng bộ 2027-01-02: gộp Bản dịch và Phụ đề vào **Hiển thị** để dải tab cân, mỗi tab đủ rộng ở 320–360px và dễ chạm; không bỏ cài đặt nào):

1. **Chung** (bốn nhóm **Giao diện**, **Xem video**, **Học & trò chơi**, **Dữ liệu trên máy**)
   - **Giao diện**: Theme Sáng / Tối / Hệ thống; Skin Sổ tay / Comic / Phòng thu / Tạp chí / Băng từ.
   - **Xem video**: Tự cuộn transcript; **Dừng video khi tra từ**; **Phát nền ở Xem** (`Settings.backgroundAudio`, mặc định tắt; chi tiết §8.8); **Tự chuyển video** (`Settings.autoNext`, mặc định tắt; chi tiết §6.3). Gợi ý: “Hết video ở Xem thì phát video kế tiếp của playlist hoặc kênh; app tự hỏi YouTube danh sách và video đó. Hàng chờ tự phát cả khi tắt: app tải video đã xếp.”
   - **Học & trò chơi**: Bỏ qua từ lệch đầu/cuối; Game Nghe chép bật/tắt; Tàng Kinh Các (ô xếp dọc: tên, số trang · ngộ, gợi ý; số đếm không nằm cạnh chữ nên không ép chữ ở màn hẹp hay chữ lớn); Xoá hành trình.
   - **Dữ liệu trên máy**: Dung lượng đã dùng, xoá toàn bộ dữ liệu (2 bước).
2. **Hiển thị** (ba nhóm **Bản dịch**, **Phụ đề** và **Transcript**)
   - **Bản dịch**
     - Bật/tắt dịch.
     - Nguồn: Tự động / YouTube / AI. Không hiện `on-device`.
     - Ưu tiên phụ đề VI có sẵn.
     - Ưu tiên AI trong Tự động (trên mobile: bật AI fallback có disclosure).
     - Xoá cache bản dịch.
     - Hint trạng thái: YouTube khả dụng / AI thiếu key.
   - **Phụ đề** (owner request 2026-12-15, mở rộng 2027-01-01): bật/tắt **Phụ đề ở Xem** (`Settings.pageSubtitle`); ToggleGroup **Vị trí phụ đề** chọn **Trong video** / **Dưới video** (`Settings.pageSubtitleInVideo`, mặc định `false` = dưới video). Preview và mô tả đổi theo đúng surface đang chọn (dưới video: “Thanh riêng ngay dưới khung video, theo nền và theme app.”; trong video: overlay phủ trên iframe); preview và thanh dưới dùng đúng bộ màu app (`resolveMobilePageSubtitleStyle`), hint nền tự động trên mobile ghi “Tự động: overlay trong suốt, thanh dưới theo nền app.”. Đổi màu chữ tự động → tuỳ chỉnh ở thanh dưới (nền tự động) seed đúng màu app đang hiện (`mobileSetLineColorMode` / `mobileSubtitleBelowAutoHex`, không dùng màu YouTube của extension) để preview không nhảy. Toàn bộ style dùng chung với extension trong ba nhóm thu gọn **Tiếng Anh**/**Tiếng Việt**/**Nền** (dòng tóm tắt phông · độ đậm · nghiêng · cỡ; bấm để mở), gồm phông chữ, độ đậm, nghiêng, màu chữ tự động/tuỳ chỉnh + hex, cỡ chữ 75–160%, kiểu viền tự động/không/đổ bóng/nổi/chìm/viền, độ đậm viền tự động/tuỳ chỉnh; **Nền** tự động trong suốt / tuỳ chỉnh màu + độ mờ; **Khôi phục mặc định** từng dòng và **Khôi phục tất cả** (chỉ style, không đổi bật/tắt hay vị trí). Style lưu vào `Settings.pageSubtitleStyle` (cùng schema, cùng resolver `lib/page-subtitle-style` cho cả hai surface `below`/`in-video`), áp ngay cho lần vẽ kế tiếp. Mobile không có content script hay thanh ngoài trang của extension — Player tự vẽ theo §6.3.
   - **Transcript** (owner request 2027-01-02, giống extension trong tab Hiển thị → Transcript): preview một hàng transcript đang phát và hai card **Tiếng Anh**/**Tiếng Việt** thu gọn (dòng tóm tắt phông · độ đậm · nghiêng · cỡ), bên trong có **Phông chữ** (6 lựa chọn dùng chung với phụ đề), **Độ đậm** 300–900, **Nghiêng**, **Cỡ chữ** 75–160%, **Khôi phục mặc định** từng dòng và **Khôi phục tất cả**. Không có màu tuỳ chỉnh: màu chữ theo token theme (EN `foreground`, VI `foreground/75` sáng và `foreground/85` tối ở cả hàng đang phát lẫn hàng thường — giữ quy tắc dễ đọc, nâng tương phản 2027-01-02); style lưu ở `Settings.transcriptStyle` (schema dùng chung, resolver `lib/transcript-style`, mặc định Inter 700/Thường/100% cho EN (owner giữ 700, 2027-01-02) và Inter 500/Nghiêng/100% cho VI — cùng weight với phụ đề mặc định), áp cho câu EN/VI trong danh sách Xem, danh sách Luyện và hàng chờ Nghe chép không lộ chữ.
3. **Luyện tập** (ba nhóm **Máy nghe**, **Phát âm**, **Mẫu câu**, §6.11)
   - **Máy nghe**:
     - Engine Máy nghe: **Trên máy** (mặc định; OS STT hoặc TinyASR tuỳ chọn) / **Gemini** (switch `Ưu tiên AI`, thắng mọi engine khác). Ưu tiên `gemini > tinyasr > device`.
     - Trạng thái OS STT: available / on-device / cần tải model / không hỗ trợ.
     - Card **TinyASR** (2027-01-01, dùng chung `components/TinyasrSettingsCard.tsx` với extension): toggle **Dùng TinyASR** (`Settings.aiLiveTinyasr`, mặc định tắt, disable khi Ưu tiên AI bật), badge trạng thái model (`Chưa tải model` / `Đang tải N%` / `Đã có model` / `Lỗi tải model`), hint nói model ~35 MB tải một lần từ `raw.githubusercontent.com` khi bật/tải và audio/văn bản học không rời máy, progress bar, nút **Tải model TinyASR (~35 MB)** / **Thử lại tải model**, nút **Xoá model TinyASR** (xoá IndexedDB + tắt engine), dòng license `TinyASR (Apache 2.0) · Silero VAD (MIT)`. Bật toggle khi model thiếu/lỗi bắt đầu tải ngay; mobile không cần quyền host. Model cache nằm trong IndexedDB WebView, không phải dữ liệu học.
     - Ngôn ngữ `en-US` (TinyASR chạy `lang: 'en'`).
     - Gemini: key status (probe phân biệt đủ ba trạng thái: đã lưu / chưa có / **không đọc được key** — lỗi đọc storage không được đóng giả “chưa có key”, parity extension 2026-12-14; nút “Thêm key trong tab AI” chỉ hiện khi chưa có và ẩn khi đọc lỗi), model live qua Select thật như extension (#226).
     - Quyền micro: trạng thái + mở Settings hệ thống nếu bị từ chối vĩnh viễn.
   - **Phát âm**: TTS phát âm đặt sau các hàng Máy nghe theo mẫu Máy nghe — toggle **Ưu tiên AI** riêng, bật mới hiện Model phát âm + Giọng đọc (#232); engine cố định Gemini preset dùng `ai:key:gemini`, không phụ thuộc provider ở tab AI (bỏ gate capability + reason `unsupported`) — chuyển từ tab AI ở #226, giữ nguyên storage key `aiTtsEnabled`/`aiTtsVoice`/`aiTtsModel` và mặc định tắt như extension.
     - Card **Kitten TTS** (2027-01-01, dùng chung `components/KittenTtsSettingsCard.tsx` với extension, `largeTarget`): **Giọng đọc Kitten** Select 10 giọng (`Eleanor` mặc định, `Settings.kittenTtsVoice`, unknown → `Eleanor`), badge `Chưa tải model` / `Đang tải N%` / `Đã có model` / `Lỗi tải model`, hint disclosure (model ~29 MB tải một lần từ Hugging Face, không gửi văn bản học; ưu tiên Google Gemini → Kitten → giọng hệ thống), progress bar, nút **Tải model Kitten (~29 MB)** / **Thử lại tải model** / **Xoá model Kitten** (xoá IndexedDB `riffecho-kitten-tts`), dòng license `Kitten TTS 2 Nano (Apache 2.0) · ONNX Runtime (MIT)`. Model cache nằm trong IndexedDB WebView, không phải dữ liệu học; mobile không cần permission host vì WebView fetch CORS từ huggingface.co.
     - Deviation tạm thời (P2, #173) **đã gỡ ở #182**: key Gemini chuyển từ tab Luyện tập sang tab AI (tab Luyện tập chỉ còn trạng thái key + nút “Thêm key trong tab AI”); key cũ lưu plaintext ở IndexedDB được migrate vào Keychain/Keystore ở lần đọc đầu tiên qua secure routing (`ai:key:*`), không bắt nhập lại âm thầm. **Cập nhật #226:** ngoại lệ “model live hiển thị tĩnh vì catalog một mục” đã gỡ — mobile dùng Select thật như extension (items từ `LIVE_TRANSCRIBE_MODELS`, ghi `aiLiveModel` qua cùng đường settings chung, chỉ hiện khi **Ưu tiên AI** bật). Hàng quyền micro chỉ hiển thị trạng thái + hint mở Cài đặt hệ thống thủ công (chưa có cơ chế mở Settings từ app trên mobile); nút mở Settings sẽ bổ sung khi có cơ chế.
   - **Mẫu câu**: toàn bộ thiết lập provider/model/effort riêng của Mẫu câu (§6.11).
4. **AI** (ba nhóm **Nhà cung cấp AI**, **Hỏi AI với /btw**, **Dữ liệu AI**)
   - **Nhà cung cấp AI**:
     - Provider: Gemini / OpenCode Go / OpenAI-compatible.
     - Key (masked, secure storage), model, effort.
     - Manual base URL + model ID + optional key.
     - **Usage** (parity extension, 2026-12-30): chỉ hiện với provider có `usageUrl` (OpenCode Go; ẩn với Gemini và manual). Tự gọi `opencode.ai/inference/go/v1/usage` khi mở tab AI và đã lưu key (hoặc ngay sau khi lưu key mới), bấm **Kiểm tra key** để kiểm lại; hiện 3 thanh 5 giờ / Tuần / Tháng kèm % + thời gian đặt lại, lỗi dùng `aiFailureCopy` + **Thử lại**. Key chỉ đọc từ secure storage cho request; không lưu số liệu usage; không gọi khi chưa có key, provider khác, hoặc tab AI đóng.
   - **Hỏi AI với /btw**: `/btw` bật/tắt + system prompt (ô system prompt chỉ hiện khi `/btw` bật).
   - **Dữ liệu AI**: Xoá cache AI (2 bước).

**Trình bày (chung hai app từ 2026-12-24, trừ chỗ ghi “lệch extension”):**

- Tiêu đề trang “Cài đặt” cùng cỡ các tab khác. Bốn tab giống extension (Chung, Hiển thị, Luyện tập, AI); mobile: dải tab lề 16px, bốn tab chia đều, chữ 12px, mỗi tab ≥44×44pt, tab đang mở nền `primary`; ở màn hẹp 320px vẫn đủ bốn nhãn, không cần cuộn ngang.
- Các tab chia nội dung thành nhóm có tiêu đề chữ nhỏ viết hoa + đường kẻ mảnh (ví dụ **Giao diện**, **Xem video**, **Bản dịch**, **Phụ đề**, **Máy nghe**, **Phát âm**, **Mẫu câu**, **Nhà cung cấp AI**), giúp quét nhanh mà vẫn giữ đủ mọi hàng như extension; nhóm **Phụ đề** có preview và các nhóm style thu gọn (dòng tóm tắt, bấm mở).
- Mỗi tuỳ chọn là một hàng nhãn + gợi ý + **switch** (`components/PreferenceToggle.tsx` dùng chung, switch là copy-in shadcn `components/ui/switch.tsx`; chạm chữ cũng đổi), thay nút Bật/Tắt. Trạng thái tắt: rãnh `--muted` có viền, núm `--muted-foreground`.
- **Kiểu**: năm skin trên một hàng năm cột đều. Lệch extension: tên dài xuống dòng trong ô của nó khi màn hẹp hoặc chữ lớn, không đè ô bên.
- Gợi ý ngắn: Dừng video khi tra từ giống extension; gợi ý Game Nghe chép ngắn hơn (lệch extension); Phát nền ở Xem chỉ app có. Gợi ý nói về dữ liệu gửi đi/lưu lại giữ nguyên.
- Tab AI: ô system prompt `/btw` chỉ hiện khi `/btw` bật (extension đồng bộ 2027-01-02; bản nháp chưa lưu bị bỏ, prompt đã lưu không đổi).

Lưu ý mobile:

- `panelSurface`, `inPagePanelWidth`, `lookupPage`, `lookupDoubleClick` bị ẩn; giá trị vẫn tồn tại trong schema để tương thích.
- `translationSource: 'on-device'` cũ được hiển thị là “Không hỗ trợ trên mobile” và xử lý như `auto`.
- `pageSubtitle` bật/tắt phụ đề ở Xem (mặc định bật như extension); `pageSubtitleStyle` là style dùng chung (mặc định và bounds giữ nguyên); `pageSubtitleInVideo` quyết định vị trí trên mobile: `false` (mặc định) = thanh dưới video, `true` = overlay trong video.
- `transcriptStyle` là kiểu chữ danh sách câu dùng chung hai nền tảng (EN/VI: phông, độ đậm, nghiêng, cỡ); màu tự động theo theme, không lưu style theo video.

### 6.8. Bottom sheet

Các tác vụ phụ đều là sheet, mười một cái:

- **Bản dịch**: câu hiện tại, nguồn, trạng thái, retry, xoá cache.
- **Tra từ**: input + kết quả; selection từ transcript mở sẵn text.
- **Giải thích câu**: ở Player và Trình duyệt dịch.
- **Hỏi AI** (`/btw`): context picker (Câu này / Cả video) ở Player/extension; quick chat không kèm video ở Home và Trình duyệt dịch (chat chỉ trong bộ nhớ phiên app).
- **Danh sách video** và **Hàng chờ** (§6.3).
- **Hẹn giờ tắt** (§6.3).
- **Cho phép dùng micro?** (lần ghi âm đầu).
- **Hành trình**: chặng đang chọn, chia sẻ, và trang chân kinh.

Style phụ đề nằm đầy đủ trong Cài đặt → Hiển thị → Phụ đề; không có sheet mở nhanh từ player.

Sheet phải:

- Dùng chung một component (`mobile/src/app/BottomSheet.tsx`, owner 2026-12-24, theo app VMS mobile): tay nắm, tiêu đề, **Đóng** (và **Quay lại** + ô tìm của Tra từ) đứng yên; chỉ phần thân cuộn, footer (ô hỏi của Hỏi AI, nút trang của chân kinh) nằm dưới.
- Kéo xuống để đóng, từ header hoặc từ thân đang ở đầu trang: sheet theo ngón tay, backdrop mờ dần; thả quá 1/4 chiều cao hoặc vuốt nhanh thì đóng, còn lại bật về. Không bắt đầu từ input/textarea/select/slider/footer, khi đang chọn chữ trong sheet, hay khi vuốt ngang; ngón thứ hai huỷ. Kéo không tính là chạm.
- Backdrop là lớp đen 40 % ở cả sáng và tối (theo dialog overlay của extension dùng màu đen), nên trang phía sau luôn tối đi.
- Có drag handle + backdrop; đóng bằng kéo/backdrop/**Đóng**/Escape/back, cùng một đường đóng, chạy một lần. Cả mười một sheet mở và đóng cùng một kiểu trượt. Reduced motion: vẫn theo ngón tay, không trượt.
- Nhường bàn phím (2026-12-24, lỗi trên iOS): sheet giữ trong phần màn hình còn thấy theo `window.visualViewport` (`app/use-visible-viewport.ts`), vì bàn phím iOS chỉ thu visual viewport; chiều cao tối đa tính theo lớp sheet (`%`, không `dvh`) nên thân cuộn thay vì đẩy tiêu đề ra ngoài màn hình. Android (thu cả layout viewport) không đổi. Kèm `env(safe-area-inset-bottom)`.
- Không che nút điều khiển player khi đang phát; pause khi mở sheet? Không bắt buộc, nhưng sheet toàn màn hình thì pause.

### 6.9. Empty / error states

| Tình huống | UI |
|---|---|
| Chưa có video | Home empty state + hướng dẫn dán link |
| URL sai | Inline error dưới input |
| Không có caption EN | Xem: video vẫn phát, một dòng nhỏ, không thẻ lỗi. Luyện: thẻ + **Thử video khác** + **Luyện A/B thủ công**. Nghe chép: báo cần phụ đề (§6.3, owner 2026-12-24) |
| Tải caption lỗi (mạng, bị chặn) | Xem: video vẫn phát, một dòng nói lỗi + **Thử lại**; Luyện/Nghe chép cũng có **Thử lại**. Không bao giờ ghi nhớ thành “không có phụ đề” |
| Caption bị chặn/login | Copy rõ; gợi ý video khác; không retry vô hạn |
| Live | “Chưa hỗ trợ video live” |
| Mất mạng | Banner offline; dùng transcript cache nếu có |
| Ad đang chạy | Xem: dải “Có thể đang quảng cáo”, phụ đề tạm ẩn. Nghe chép/Luyện: lượt chờ hết quảng cáo trước câu, hoặc bị cắt khi quảng cáo chen giữa, dải có nút **Tiếp tục câu** (§8.2) |
| Video tải chậm | **Đang tải…** trên nút phát; sau 12 s dải “Video tải chậm. Thử lại?” (§8.2) |
| Chủ video không cho nhúng / video đã gỡ | Thông báo trong khung video + **Chọn video khác** (§8.2) |
| Micro bị từ chối | Sheet giải thích + mở Settings; vẫn cho nghe mẫu |
| STT unavailable | Hint; Kiểm tra disabled |
| Gemini lỗi | Lỗi + thử lại; không fallback im lặng |
| Hết quota storage | Copy rõ; gợi ý xoá video cũ |

### 6.10. Trình duyệt dịch (#217/#218/#219/#220/#221/#222/#223/#224/#227)

Tab thứ tư ở bottom bar, mang nhãn ngắn **Trình duyệt** (tiêu đề trang đầy đủ là **Trình duyệt dịch**), luôn hiện (kể cả khi game tắt) và vào/ra độc lập với các tab cũ. Đây là ngoại lệ mobile-only đã ghi của mobile parity rule (extension không có tương đương trong đợt này, như page subtitle). Mọi bề mặt React chỉ dùng semantic token; nút bấm ≥44pt.

- **Trang chủ Trình duyệt dịch — ô nhập thông minh (#220)**: một ô nhập duy nhất kiểu trình duyệt + nút **Mở**, phân loại thuần ở `mobile/src/state/reader-url.ts` (`resolveOmniboxInput`). Nhập dạng địa chỉ (có scheme, hoặc domain/đường dẫn như `voanews.com/…`; thiếu scheme thì tự thêm `https://`; chỉ http/https, scheme khác kể cả dạng không `//` như `javascript:` bị từ chối với lỗi ngay tại ô nhập — quy tắc kế thừa từ #218 qua `normalizeArticleUrl`) thì mở đúng địa chỉ đó trong article WebView. Còn lại (một từ, hay chữ có khoảng trắng) là truy vấn tìm kiếm: mở `https://www.google.com/search?q=<query đã mã hoá>` ngay trong cùng article WebView — không gọi API tìm kiếm nào (không GDELT), không có danh sách kết quả do app tự dựng; người dùng chạm một kết quả để điều hướng tiếp trong WebView tới bài gốc. Trên **trang kết quả Google** (nhận diện theo URL `google.*` + đường dẫn `/search`, quyết định lại ở mỗi lần tải trang): lớp tiêm chỉ bật chạm từ **và bôi đen cụm chọn** để tra cứu, không chạy probe đoạn và không gắn nút Dịch/loa theo đoạn; chạm một kết quả vào bài gốc thì lần tải đó áp dụng đủ lớp tiêm như bài thường, gồm probe. Trang Google hiện consent/CAPTCHA/chặn mà tải được trên URL tìm kiếm thì hiển thị nguyên trạng trong WebView (best-effort); nhập thẳng địa chỉ/web vẫn mở như thường.
- **Bố cục trang chủ (2026-12-24):** tiêu đề dùng `comic-title` như các tab khác; preset là lưới **2 cột** ô gọn (dấu + nhãn, nhãn tối đa 2 dòng, không chevron, ≥44pt); hàng Lịch sử một viền, nút xoá icon mờ; đoạn cuối chỉ còn hai câu ngắn (câu đầu giữ disclosure từ khoá đi tới Google): “Từ khoá bạn gõ được tìm trên Google. Chạm hoặc bôi đen từ trong bài để tra nghĩa.”
- **Preset nguồn cố định (#219)**: khi ô nhập đang trống, trang chủ hiện lưới 6 preset gồm **VOA Learning English** (`https://learningenglish.voanews.com/`), **BBC Learning English** (`https://www.bbc.co.uk/learningenglish`), **Guardian** (`https://www.theguardian.com/`), **Tuổi Trẻ News** (`https://tuoitrenews.vn/` — đích preset; trang này redirect 302 sang `https://news.tuoitre.vn/`, URL cuối sau redirect mà WebView báo về, cũng được coi là trang chủ preset khi xét lịch sử ở mục dưới), **Vietnam News** (`https://vietnamnews.vn/`) và **VnExpress International** (`https://e.vnexpress.net/`) — mỗi preset là nhãn kèm dấu nhận diện bằng chữ (không tải logo nhà xuất bản), mục tiêu chạm ≥44pt; định nghĩa dữ liệu thuần ở `mobile/src/state/reader-presets.ts`, URL đích khoá bằng `mobile/tests/reader-presets.test.ts`. Chạm một preset mở thẳng URL đích đó trong article WebView như một trang thường (trang gốc trong WebView, chạm từ tra cứu và nút quay lại đúng luồng #218; không có bước danh sách RSS). Một preset mở lỗi chỉ ảnh hưởng lần mở đó và hiện trạng thái lỗi kèm nút mở bằng trình duyệt hệ thống như mọi URL khác, các preset còn lại không bị ảnh hưởng.
- **Lịch sử đọc (#224)**: mọi bài mở thành công trên trang gốc được ghi vào lịch sử cục bộ tối đa **30** mục, mới nhất lên đầu — mỗi mục `{tiêu đề, URL, nguồn, thời điểm mở}`, trong đó nguồn là **hostname của URL cuối** và tiêu đề lấy từ event tải trang (`pageLoaded` kèm URL cuối + title tài liệu phía native; title rỗng thì lấy hostname như tiêu đề header của màn hình bài). Ghi đúng tại `pageLoaded`, không ghi ở `urlChanged` (chưa tải xong). Mọi đường vào đều ghi đúng một lần: chạm kết quả từ trang Google, chạm qua trang chủ preset tới bài, địa chỉ dán vào, và mở lại từ chính lịch sử; mở lại cùng URL thì lên đầu với thời điểm mới, không trùng lặp; vượt 30 thì loại mục cũ nhất. **Trang kết quả tìm kiếm Google và trang chủ preset đúng URL gốc** (`mobile/src/state/reader-presets.ts`, so khớp theo origin+pathname nên thiếu dấu `/` cuối hay có thêm query/fragment vẫn coi là trang chủ — gồm cả URL đích sau redirect `https://news.tuoitre.vn/` của preset Tuổi Trẻ News và các trang chủ edition theo vùng của Guardian (`/international`, `/uk`, `/us`, `/au` — URL gốc 302 sang edition theo địa lý; kiểm chứng máy thật 2026-12-14), vì WebView báo URL cuối sau 302) không ghi — chạm từ đó vào bài thì bài được ghi. Lưu một tài liệu duy nhất `mobile:reader-history` (version 1) qua storage area dùng chung của app, logic thuần + validate nghiêm ở `mobile/src/state/reader-history.ts`: dữ liệu hỏng JSON hoặc sai schema (field thừa/thiếu, sai kiểu, URL trùng, thứ tự thời gian không giảm dần, quá 30 mục) coi như rỗng toàn bộ, không tin từng phần. Không lưu toàn văn bài hay bản dịch — chỉ metadata trên. Trên trang chủ Trình duyệt dịch, mục **Lịch sử** hiện khi ô nhập trống (ẩn khi đang gõ, cùng gating với lưới preset; lịch sử rỗng thì ẩn hẳn mục): mỗi hàng hiện tiêu đề + nguồn·thời gian mở tương đối, chạm hàng mở lại bài qua đúng seam `onOpenArticle`, nút xoá từng mục (icon thùng rác, mục tiêu ≥44pt) xoá ngay, **Xoá tất cả** hỏi xác nhận hai bước tại chỗ kiểu **Xoá hành trình** trước khi xoá toàn bộ.
- **Trang gốc trong app (bề mặt duy nhất)**: bài mở bằng **WebView native thứ hai** do plugin Capacitor tự viết trong repo (`mobile/plugins/article-browser`, khai báo `file:` trong `mobile/package.json`; đăng ký do `cap sync` sinh vào `CapApp-SPM/Package.swift`, `capacitor.settings.gradle`/`capacitor.build.gradle` và `packageClassList` — không sửa tay các file sinh này). Bridge WebView của app **không bao giờ** bị điều hướng sang URL bài. WebView nằm trong đúng khung chứa mà màn React dành sẵn và **chiếm trọn khung đó tới đáy**: màn bài **ẩn thanh tab dưới** (chủ app 2027-01-02 — bỏ tab navi, trở lại như cũ; không còn khoảng chừa `--tab-bar-clearance`); header điều hướng của app (**Quay lại**, tiêu đề trang, **Tra từ** khi bật tra từ, **Hỏi AI** nhanh `/btw` khi bật [chưa cấu hình thì khóa + hint, không gửi]; đã bỏ nút mở trình duyệt hệ thống khỏi header theo yêu cầu chủ app 2027-01-02 — nút đó chỉ còn ở màn lỗi tải) vẫn hiện phía trên. Rời trang bài về tab Trình duyệt thì thanh tab dưới hiện lại. Hai nút **Tra từ** / **Hỏi AI** chỉ phụ thuộc công tắc trong Cài đặt, hiện ngay cả khi trang chưa tải xong. **Tra từ** mở `LookupSheet` rỗng; **Hỏi AI** mở quick chat không kèm video/bài như Home (chat chỉ trong bộ nhớ màn hình, `/btw …` gõ trong LookupSheet cũng chuyển sang quick chat); cả hai dùng đúng cặp snapshot ẩn/hiện WebView như tra từ/bôi đen (trang tải mới thì đóng sheet và hiện lại WebView). **Trình duyệt dịch không có chế độ Focus** (chủ app 2027-01-02 — bỏ nút Focus, dải mép và nút Thoát tập trung khỏi màn bài): header luôn hiện; thanh tab dưới ẩn suốt trang bài. Liên kết trong trang điều hướng ngay trong WebView, không thoát app.
- **Chạm từ / bôi đen cụm chọn tra cứu**: lớp tiêm vào trang (pure TS string builders trong `mobile/src/state/article-inject.ts`, port từ cơ chế tap-word của Player + hằng số `tap-gesture`) gắn listener chạm: chạm ngắn trúng một từ (kể cả cú chạm bị trình duyệt cancel khi bắt đầu pan nhưng trang không cuộn) thì gửi từ về app và mở `LookupSheet` hiện có với đúng từ đó; **bôi đen một cụm** (kéo chọn một từ/cụm) thì khi lựa chọn đã đứng yên (`selectionchange` lắng xuống 300ms, gồm cả lúc thả ngón tay) gửi nguyên cụm đã chọn (gộp khoảng trắng, cắt ở 500 ký tự theo giới hạn lookup chung) qua **đúng đường `wordTap` → `LookupSheet`** như chạm từ — cụm nhiều từ đi qua plan tra cứu hiện có không fork. Riêng lựa chọn từ hai từ trở lên khi AI đã cấu hình thì đi qua mục Giải thích câu bên dưới thay vì mở LookupSheet trực tiếp. Lựa chọn rỗng/đã thu gọn, hoặc lựa chọn nằm trong link/điều khiển tương tác thì không gửi gì (giữ nguyên hành vi chạm link của trang). Áp dụng trên cả trang kết quả Google. Giới hạn nền tảng: WebView không báo reliably việc kéo quai chọn (magnifier) — trigger là thời điểm lựa chọn lắng xuống, nên độ trễ tối đa ~300ms sau lần thay đổi cuối và một số thao tác quai chọn trên máy thật có thể cần chạm lại để chốt lựa chọn (QA máy thật ngoài test tự động). Khi sheet mở, plugin **ẩn** WebView bài (`isHidden`/`INVISIBLE`, view vẫn nằm trong hierarchy — không gỡ, không huỷ) và hiện lại khi đóng sheet, nên trạng thái trang và vị trí cuộn nguyên vẹn theo thiết kế (method `close` mới gỡ view); ngay trước khi ẩn, host chụp snapshot JPEG của trang đang hiện (plugin `captureSnapshot`, best-effort) và vẽ mờ tối sau sheet thay vì vùng xám trống — khi chụp lỗi/timeout thì giữ container trống như cũ, và khi đóng sheet WebView thật hiện lại rồi snapshot mới bị bỏ. Plugin cung cấp `open/close/goBack/setVisible/captureSnapshot/resize/evaluate/openSystemBrowser` và sự kiện `wordTap`, `paragraphs`, `paragraphAction`, `urlChanged`, `pageLoaded`, `loadFailed`, `canGoBackChanged`; script tiêm chạy qua `evaluate` khi trang tải xong. Loại message lạ từ trang vẫn bị plugin bỏ qua lặng lẽ như cũ.
- **Quay lại**: nút **Quay lại** ở header lùi trong lịch sử WebView khi `canGoBack`, ngược lại về trang chủ Trình duyệt dịch; Android back cứng cùng thứ tự (đóng sheet trước, rồi lịch sử WebView, rồi route).
- **Trang gốc là bề mặt duy nhất — không có reader trích đoạn (#220)**: không còn bề mặt trích đoạn dự phòng nào; trang gốc trong WebView là cách đọc duy nhất. Chỉ khi native không hiện được trang (**tải lỗi `loadFailed`, plugin `open` bị từ chối ở bất kỳ dạng nào, hoặc không có khung chứa đo được**) bề mặt mới chuyển sang trạng thái lỗi: đóng WebView native, hiện thông báo rõ ràng kèm nút **Mở bằng trình duyệt hệ thống**. Lần tải bị huỷ vì người đọc bấm **Quay lại** hoặc chạm link khác khi trang chưa tải xong **không phải** tải lỗi: trang mới vẫn hiện bình thường, và quay lại trang từng bị cắt ngang thì trang đó vẫn có đủ chạm từ, nút Dịch/loa (iOS plugin phân biệt `NSURLErrorCancelled` với tải lỗi thật). Tiêm script thất bại giữ nguyên trang gốc (chạm/bôi đen tra cứu có thể bị hạn chế trên trang đó — chấp nhận được), và kết quả probe **không bao giờ** đổi bề mặt: trang chủ dạng thẻ tin với <3 `<p>` (Guardian) hay trang không đoạn nào vẫn ở lại WebView, đơn giản là không có đoạn nào để gắn nút Dịch/loa. Probe (`querySelectorAll('p')`) gửi danh sách `{index, text}` theo đoạn — danh sách này (cùng thứ tự duyệt) là nguồn ánh xạ chỉ số ↔ văn bản cho nút Dịch từng đoạn ở mục dưới; trang không đoạn nào thì đơn giản không có đoạn nào để gắn nút.
- **Dịch từng đoạn trên trang gốc (#221)**: sau probe, lớp tiêm duyệt đúng danh sách `<p>` đó (cùng chuẩn hoá/cắt độ dài), gắn chỉ số probe lên từng đoạn và chèn một hàng chip ngay dưới đoạn (CSS tiêm thuần trên trang nhà xuất bản: chip **icon-only 34×34px**, icon `languages` SVG nội tuyến, aria-label **Dịch đoạn này**; lệch có chủ đích khỏi chuẩn chạm ≥44pt cho chip tiêm này theo yêu cầu chủ app 2026-12-14, hàng cách đoạn bằng `padding-top` 6px — bỏ margin âm để đoạn caption không có margin dưới không bị dính chip; nút vẫn nằm trong luồng bình thường nên không che chữ). Chạm nút gửi `paragraphAction {action:'translate', index, text}` về app — index định vị hàng nút/bản dịch ngay tại đoạn, còn `text` là đúng văn bản chụp lúc gắn nút (trần chụp 1000 ký tự — cùng trần với probe và nút loa ở mục dưới) để host phát hiện ánh xạ lệch (DOM đổi giữa probe và tiêm) thay vì dịch nhầm đoạn khác; nút là `<button>` thật nên chạm vào không kích tra từ. Dịch dùng đúng pipeline hiện có dưới Hard rule 11 (`mobile/src/state/article-translate.ts`, cổng là gloss-plan dùng chung với tra từ): AI chỉ khi nguồn hiệu lực là AI (chọn thẳng AI, hoặc Tự động + **Ưu tiên AI** đã bật) và đã cấu hình; mobile không có on-device translator và văn bản bài báo không có track VI của YouTube, nên mọi nhánh còn lại (chưa bật dịch, nguồn YouTube, Tự động chưa bật Ưu tiên AI, AI chưa cấu hình) hiện lý do rõ ràng ngay tại đoạn và **không phát sinh cuộc gọi mạng nào** — chữ không bao giờ bị gửi âm thầm. Chỉ đúng đoạn vừa chạm được gửi đi (không ngữ cảnh đoạn lân cận). Kết quả (đang dịch/bản dịch/lý do) hiện ngay dưới đoạn trên trang gốc bằng `textContent`. Bản dịch nhớ trong bộ nhớ của **phiên đọc bài hiện tại** theo cặp (index + đúng văn bản nguồn): chạm lại cùng đoạn trong cùng tài liệu không gọi dịch lại, còn tài liệu mới (điều hướng/tải lại) thì xoá cache phiên — nhưng bản dịch đã xong còn được lưu bền vào cache AI `ai-answer:<fnv1a(key)>` (kind `reader-paragraph`, key gồm provider|model|effort|baseUrl|kind|text; **90 ngày / 2.000 entry** trên mobile, xoá bằng **Xoá cache AI**) nên mở lại bài ở phiên sau vẫn dùng lại được, giống cache bản dịch phụ đề. Trang kết quả Google vẫn chỉ có chạm/bôi đen tra cứu, không nút Dịch.
- **Nút loa đọc từng đoạn trên trang gốc (#223)**: cùng hàng chip với nút Dịch ở mục trên, lớp tiêm gắn thêm chip **loa** icon-only 34×34px (icon `volume-2` SVG nội tuyến, aria-label **Nghe đoạn này**, lệch có chủ đích khỏi chuẩn chạm ≥44pt theo cùng ngoại lệ chip tiêm như nút Dịch) ngay dưới từng đoạn văn đã chụp ở lúc gắn nút. Chạm chip gửi `paragraphAction {action:'speak', index, text}` qua đúng kênh `paragraphAction` sẵn có (không đổi native; sanitizer chỉ nhận `translate`/`speak` với văn bản không rỗng) — `text` là **đúng văn bản chụp lúc gắn nút (trần chụp 1000 ký tự)** cho chính đoạn đó (binding theo từng nút như bản sửa #221), không bao giờ đọc lại DOM đã đổi sau đó. Host (`mobile/src/state/article-speak.ts`) trọng tài: chạm lại cùng đoạn thì dừng; chạm đoạn khác thì dừng đoạn trước rồi đọc đoạn mới; dừng khi rời bài/unmount và khi điều hướng (`pageLoaded`/`urlChanged` epoch bump, kể cả request giọng AI đang bay bị huỷ bằng generation guard nên âm thanh đến muộn không bao giờ phát); đọc xong tự nhiên thì chip về idle (Gemini qua `onended` của source đã phát, giọng trên máy qua sự kiện end của plugin khớp utterance id). Không bao giờ tự phát — chỉ phát khi chạm. Trang kết quả Google vẫn không có chip Dịch/loa (chỉ chạm/bôi đen tra cứu). Giọng đọc dùng **đúng đường loa tra từ hiện có**, không fork: `synthesizeMobileLookupTts` + `playLookupPronunciation` với cùng cấu hình `aiTtsEnabled`/`aiTtsVoice`/`aiTtsModel` — giọng AI (Gemini) chỉ khi TTS AI đang bật (tắt thì **không có cuộc gọi mạng TTS nào**, kể cả không đọc key — có test cổng khoá hành vi này), bật mà lỗi/thiếu key/không hỗ trợ thì rơi về giọng trên máy (`@capgo/capacitor-speech-synthesis` en-US) như thẻ tra từ; khi request AI đang bay, chip ở trạng thái loading (spinner xoay thay icon loa, `aria-busy`, nhãn Đang tải…) nhưng vẫn bấm được — chạm lại giữa lúc tải thì huỷ request đang bay (generation guard) thay vì chờ hết timeout TTS — đã phát thì chip ở trạng thái playing (icon loa nhấp nhô, `aria-pressed`, nhãn Đang đọc) và chạm lại là dừng. Mở LookupSheet/sheet Giải thích thì dừng phát hiện tại (chip đang ẩn sau sheet không chạm được), và một `speak` đến trong lúc sheet đang mở bị **bỏ hẳn** (WebView đang ẩn nên không có chip nhìn thấy nào tạo ra cú chạm đó; phát sau sheet sẽ tranh loa với loa trong sheet và người học không thấy/không dừng được). Không lưu audio hay văn bản đoạn ở bất kỳ đâu (không storage, không cache phiên ngoài chính lần phát đang chạy). Đây là lần đầu TTS xuất hiện ngoài thẻ tra từ — Hard rule 19 trong `AGENTS.md` đã sửa tương ứng (vẫn chỉ khi người dùng chạm, vẫn không persist, AI chỉ khi đã bật cấu hình TTS dùng chung). Trần độ dài: văn bản đoạn chụp ở lúc gắn nút với trần 1000 ký tự (probe/actions cùng cắt ở `MAX_CHARS` 1000); đường loa đoạn truyền trần 1000 này qua tham số tuỳ chọn `maxLength` của đúng seam `synthesizeMobileLookupTts` dùng chung (mặc định 500 — loa tra từ giữ nguyên hành vi cũ khi không truyền tham số), nên giọng AI đọc trọn đoạn đã chụp tới 1000 ký tự và giọng trên máy cũng đọc trọn đoạn đó; không fork đường TTS riêng cho đoạn dài.
- **Giải thích câu bằng AI trên trang gốc (#222)**: khi lựa chọn đã lắng xuống là **cụm nhiều từ** — detector thuần `isSentenceLikeSelection` (`lib/sentence-explain.ts`, mobile re-export qua `mobile/src/state/article-explain.ts`): ít nhất 2 từ sau khi gộp khoảng trắng (văn bản chọn cắt ở 500 ký tự theo giới hạn lookup chung ở biên nhận phía trang), không cần dấu kết thúc câu (chủ app chốt 2026-12-14) — và probe cấu hình hiện có `probeAiConfigured` (chỉ đọc key hoặc Base URL + Model ID của manual, không phát sinh mạng) báo AI đã cấu hình, trừ trang kết quả Google (chỉ tra cứu như mục ô nhập thông minh), host mở **sheet offer** ngay trên trang (cùng cặp snapshot/hide/show với LookupSheet: chụp ảnh trang, ẩn WebView không gỡ, đóng sheet hiện lại nguyên vị trí cuộn; Android back đóng sheet này trước) hiện đúng câu đã chọn kèm nút **Giải thích câu này** và nút phụ **Tra từ cụm này**. Các trường hợp còn lại rơi về đúng luồng #220 — mở `LookupSheet` với nguyên văn bản chọn — trừ đúng hai ngoại lệ bị bỏ hẳn lựa chọn: cụm một từ (kể cả có dấu câu), AI chưa cấu hình hoặc probe lỗi thì đi đường tra từ như cũ; còn nếu trang đã đổi (epoch) hay màn hình đã bị gỡ trong lúc chờ probe thì lựa chọn bị bỏ (không mở sheet nào trên trang mới), và lựa chọn nhiều từ đến trong lúc sheet giải thích đang mở cũng bị bỏ như vậy — không mở kép lookup + giải thích (lúc LookupSheet đang mở thì lựa chọn nhiều từ vẫn rơi về luồng #220); chạm từ đơn không bao giờ vào nhánh probe nên hành vi cũ nguyên vẹn từng byte. Chạm **Giải thích câu này** gọi **đúng một lần** `complete` của `lib/ai` qua `resolveAiTranslateConfig` (đúng seam chat-completion của `/btw` và gloss tra từ, không fork logic provider): system prompt yêu cầu lời giải thích ngắn bằng tiếng Việt (nghĩa cả câu + điểm cấu trúc/ngữ pháp đáng chú ý nếu có, văn bản thuần không markdown), còn user message là **đúng câu người dùng chọn** sau chuẩn hoá khoảng trắng — không ngữ cảnh bài, không câu lân cận, không lịch sử hội thoại. Cổng duy nhất là AI đã cấu hình: hàm giải thích tái kiểm tra detector + probe trước mọi transport (cụm một từ thì trả unavailable mà không đọc key; chưa cấu hình thì unavailable với copy `aiTranslationFailureCopy` hiện có) và **không** gate theo `translationEnabled`/`preferAiOverOnDevice` như đường dịch #221. Kết quả hiện ngay trong sheet (đang giải thích → câu trả lời/copy lỗi AI hiện có theo `aiFailureKind`); provider không trả lời bị cắt ở 15 giây bằng `AbortController` + race phía caller (adapter dùng chung không có timeout trong), đóng sheet abort request và kết quả đến muộn bị loại theo generation/epoch như các luồng sheet khác. Transport đi qua kênh `wordTap` sẵn có của #220 — trang tiêm không đổi, không thêm message type native — vì payload `wordTap` đã mang đúng văn bản chọn và quyết định “AI có cấu hình không” thuộc host chứ không thuộc trang nhà xuất bản. Không lưu ngoài cache AI: module giải thích đọc/ghi `ai-answer:*` qua các hàm tuỳ chọn của storage (không đụng transcript hay toàn văn bài); câu trả lời được tái dùng in-memory trước rồi tới cache bền **90 ngày / 2.000 entry** trên mobile (key `provider|model|effort|baseUrl|kind|text` với kind `explain`, xoá bằng **Xoá cache AI**), không lưu hội thoại. Giới hạn đã biết của heuristic: cụm một từ đi đường tra từ như cũ, và lựa chọn dài hơn 500 ký tự bị cắt ở biên nhận selection trước khi tới detector.
- **Giải thích câu ở phần Học (#236)**: cùng detector/prompt dùng chung (`lib/sentence-explain.ts`) và cùng sheet offer `ArticleExplainSheet` (thêm enter/exit animation dùng chung keyframes của `LookupSheet`, reduced-motion đóng ngay). Ở Player, lựa chọn lắng xuống từ hai từ trở lên trong `[data-lookup-scope]` + probe `probeAiConfigured` báo AI đã cấu hình thì mở offer thay vì `LookupSheet`; chưa cấu hình/probe lỗi rơi về tra từ như cũ, lựa chọn đổi trong lúc probe (token + kiểm tra lại selection) bị bỏ — chạm-từ-đơn không qua probe. Vì bôi đen trên mobile kém tiện trong list cuộn, đường chính là nút **Giải thích** một chạm gắn câu đang học, chỉ hiện khi AI đã cấu hình và câu có từ hai từ trở lên: hàng Dịch ở Xem (câu đang phát; hàng hiện cả khi Dịch tắt nếu nút này có mặt), header card Luyện (câu đang luyện; disabled lúc đang ghi), card Nghe chép chỉ sau khi đã hiện đáp án (đã kiểm tra/xem đáp án, không lộ câu đang ẩn). Câu chốt cứng lúc mở offer; nút phụ **Tra từ cụm này** chuyển sang `LookupSheet` với nguyên văn bản. Trên **Trình duyệt dịch**, mỗi đoạn còn có chip icon **Giải thích** trong cùng hàng Dịch/Nghe, chỉ được chèn khi probe AI lúc tải trang (no-network) báo đã cấu hình; host probe lại lúc bấm, bỏ qua nếu chưa cấu hình/trang đã đổi. Chip gửi đúng đoạn đã chụp lúc gắn nút (trần 1.000 ký tự — đường giải thích nhận `maxChars` 1.000, không cắt ở 500) và mở offer `ArticleExplainSheet`; nút phụ **Tra từ cụm này** ẩn cho đường đoạn vì cả đoạn không phải cụm tra cứu. Kết quả giải thích được tái dùng in-memory trước rồi tới cache bền `ai-answer:*` (**90 ngày / 2.000 entry** trên mobile, key `provider|model|effort|baseUrl|kind|text` với kind `explain`, xoá bằng **Xoá cache AI**). Pause/resume dùng chung với lookup (`pauseVideoOnLookup`): mở offer dừng video khi toggle bật, đóng phát lại sau 350ms chỉ khi chính sheet đã dừng, chuyển explain → lookup không phát lại ở giữa; lúc một sheet đang mở, luồng chọn/chạm còn lại đứng yên. Chỉ đúng câu đó được gửi khi bấm **Giải thích câu này** (cùng cổng AI-configured như trên trang gốc, không gate theo `translationEnabled`); ngoài cache `ai-answer:*` nêu trên không lưu câu trả lời ở đâu khác. Sheet offer có nút loa đọc đúng câu/đoạn đã chọn bằng đúng đường TTS lookup (Gemini khi bật + key → Kitten đã tải model → OS, có hint fallback dưới hàng; trần 1.000 ký tự như đoạn đã chụp), chỉ phát khi chạm, dừng khi đóng/unmount. **Bố cục nút loa (owner request 2027-01-02):** nút nằm cùng hàng với box **Câu đã chọn**, sát bên phải và canh **trên cùng** (`items-start`, nút `shrink-0` để câu dài xuống dòng mà nút không trôi hay bị bóp); không đặt ở header action cạnh nút Đóng. Nút có ba trạng thái idle/loading (spinner xoay, khoá)/playing (loa nhấp nhô, chạm lại để dừng) như chip loa bài viết. Hai nút **Giải thích câu này** / **Tra từ cụm này** nằm cùng một hàng hai cột khi có lookup (mục đoạn chỉ còn một nút full-width).
- **Ẩn quảng cáo mỹ phẩm trên trang gốc (#227)**: mức nhẹ do chủ app chốt 2026-12-14 (thay chặn request ở native đợt này): lớp tiêm thêm một stylesheet thuần CSS (`buildCosmeticAdHideScript` trong `mobile/src/state/article-inject.ts`, id `riffecho-cosmetic-ad-style`, tiêm một lần mỗi lần tải trang bài sau nút Dịch, không tiêm trên trang kết quả Google) chỉ `display:none !important` các vùng quảng cáo/thanh dính phổ biến. Bộ chọn thận trọng theo dấu hiệu rõ: khối Google chương trình (`ins.adsbygoogle`, id `div-gpt-ad…`/`google_ads…`, `[data-google-query-id]`), iframe mạng quảng cáo theo `src` (doubleclick/googlesyndication/adservice.google/amazon-adsystem…), thuộc tính `data-ad-*`, phần tử `<amp-ad>`, token hãng quảng cáo (taboola/outbrain) và `ad`/`ads` dạng đoạn có dấu phân cách `-`/`_` ở đầu/giữa/cuối token class/id (`.ad-container`, `sticky-ad-bar`, `#in-article-ad`…); không dùng pattern substring trơn như `[class*="ad"]`/`[class*="ad-"]` để `.site-header`, `.address-card`, `.load-more`, JWPlayer và rail bài liên quan giữ nguyên nội dung. Tên tiêm của chính app (`.riffecho-dich-*`) không khớp bộ chọn nào. Giới hạn: chỉ ẩn hiển thị sau khi trang tải — không chặn request/tải script quảng cáo, không có toggle Cài đặt (luôn bật trên trang bài), và quảng cáo không khớp các dấu hiệu trên (mạng lạ, class tự chế, banner dạng ảnh/link thường) vẫn hiện; chấp nhận sót quảng cáo hơn ẩn nhầm nội dung bài. Tiêm thất bại giữ nguyên trang gốc như các script khác.
- **Riêng tư — các đường outbound văn bản của Trình duyệt dịch (#225 đối chiếu code đã ship)**: mọi đường ra đều do người dùng chủ động mở/chạm và không qua server RiffEcho nào; không lưu toàn văn bài, bản dịch đoạn, câu trả lời giải thích hay audio TTS (bản dịch đoạn và câu trả lời giải thích chỉ ở cache AI cục bộ `ai-answer:*` — 90 ngày / 2.000 entry trên mobile, xoá được bằng **Xoá cache AI**; lịch sử chỉ lưu metadata mục Lịch sử ở trên). Cụ thể: (1) **tìm kiếm** — từ khoá gõ vào ô thông minh tải trang kết quả `google.com/search?q=…` trong WebView của app; Google là trang người dùng tự mở trong trình duyệt nhúng, app không gọi API tìm kiếm nào và không có key tìm kiếm; (2) **tải trang bài** — trang nhà xuất bản (kèm tài nguyên nhúng của chính trang đó) tải trong WebView của app theo hành động mở/chạm link của người dùng; ẩn quảng cáo mỹ phẩm chỉ `display:none` sau khi tải, **không** chặn request nên request của trang/quảng cáo vẫn đi như trình duyệt thường; (3) **dịch đoạn** — đúng đoạn vừa chạm gửi tới provider AI đã cấu hình **chỉ khi** nguồn dịch hiệu lực là AI theo Hard rule 11 (chọn thẳng AI, hoặc Tự động + **Ưu tiên AI** đã bật), ngoài ra hiện lý do tại đoạn và không phát sinh cuộc gọi mạng nào; (4) **giải thích câu** — đúng cụm người dùng bôi chọn hoặc đoạn đã chụp khi bấm chip Giải thích gửi tới provider AI **chỉ khi** người dùng bấm **Giải thích câu này** trong sheet offer và AI đã cấu hình (chưa cấu hình thì không hiện offer/chip, không gửi gì); (5) **loa từng đoạn** — văn bản đoạn chụp lúc gắn nút gửi tới Gemini TTS **chỉ khi** `aiTtsEnabled` đang bật và người dùng chạm chip loa (tắt thì không có cuộc gọi mạng TTS nào, kể cả không đọc key; lỗi/thiếu key thì đọc bằng giọng trên máy như thẻ tra từ — mở rộng bề mặt của khai báo TTS tra từ hiện có theo Hard rule 19, không phải một đường TTS mới). Đường lui hệ thống: khi trang tải lỗi/bị chặn, nút **Mở bằng trình duyệt hệ thống** bàn URL cho trình duyệt của hệ điều hành — chỉ khi người dùng bấm. Chạm/chọn từ tra cứu dùng lại đúng đường tra từ hiện có (`dictionaryapi.dev` + gloss AI theo rule 11 như LookupSheet ở các màn khác). (6) **Hỏi AI nhanh (`/btw`) ở header** — câu hỏi người dùng nhập ở quick chat Trình duyệt dịch đi đúng đường `/btw` nhanh như Home: chỉ gửi khi người dùng bấm gửi, không kèm video/bài, chat chỉ trong bộ nhớ phiên, không lưu; chưa bật/chưa cấu hình thì chỉ hiện hint và không gửi gì. Các đường này được khai báo ở `README.md` (bảng Riêng tư) và `store/privacy-policy.md` (mục mobile app); đối chiếu từng call site với danh sách trên ở báo cáo ticket #225.

### 6.11. Player — Mẫu câu (#261)

Hành vi như design spec §23; component chung `components/lesson/` (nút ≥44pt), nằm ở chỗ transcript của Xem, cuộn dưới video và chừa đủ chỗ cho thanh tab nên thẻ cuối và các nút không bị che. Phần riêng của mobile:

- **Không tự vào Tập trung** (chủ app 2026-12-25): đây là danh sách để đọc như Xem, hàng tab chế độ và thanh điều hướng dưới giữ nguyên khi vào. Người học vẫn bật **Tập trung** được. Luyện và Nghe chép giữ luật cũ (mặc định bật).
- Vào hay rời tab thì video và lượt **Nghe** đang phát dừng. **Luyện nói** chọn câu đó trong Luyện, không tự phát.
- Đổi video vẫn ở Mẫu câu kể cả khi video mới không có phụ đề; video không có phụ đề mở bằng Mẫu câu nếu đó là mode dùng gần nhất.
- Phụ đề tải lỗi: dòng báo lỗi + **Thử lại** nằm trên bài, card nói chưa tải được phụ đề (không nói video không có).
- Đổi tab trong cùng video không huỷ yêu cầu đang soạn; đổi video hoặc rời Player thì huỷ.
- Chưa cài AI: **Cài AI cho Mẫu câu** mở Cài đặt → Luyện tập ở nhóm Mẫu câu; quay lại (kể cả sau khi ghé Tàng Kinh Các) về đúng video. Android back đóng hộp hỏi xoá bài trước.
- Bản dịch, phụ đề ở Xem, **Tự chuyển video**, **Hẹn giờ tắt** và **Phát nền ở Xem** vẫn chỉ thuộc Xem. Không cộng game, không ghi tiến độ câu.
- Bài học lưu tối đa 100 video; xoá video hoặc **Xoá toàn bộ dữ liệu** thì xoá theo. Key AI ở Keychain/Keystore như các đường AI khác.


### 6.12. Học aids P2 (2027-01-02, extension + mobile)

- **Giải thích câu:** dùng chung `lib/sentence-explain.ts` mới (4 mục, mức tự khai `Settings.aiExplainLevel`, cache `v2|<level>|<text>`, **Giải thích khác** không ghi đè cache); mobile có picker mức ở Cài đặt → AI (≥44pt), nút **Giải thích khác** trong sheet Giải thích câu của Player/Trình duyệt dịch (và card nếu có).
- **Quiz hiểu bài:** nút **Quiz** cùng hàng hành động dưới video của Xem (Dịch / Giải thích / hẹn giờ) mở bottom sheet chung (`mobile/src/screens/QuizSheet.tsx`) chứa shared `components/quiz/QuizPanel.tsx` (`size="touch"` ≥44pt, bỏ khung comic kép trong sheet); đóng sheet trả focus về nút; tối đa 5 câu vừa xem, 3 câu × 4 đáp án, chấm local, reset theo `videoId`/lần mở; không lưu.
- **RiffExtras + phím tắt:** card Luyện mobile dùng shared `components/RiffExtras.tsx` với touch 44pt, bị disable khi đang ghi/đang phát take; handler từ chối phát khi ghi/đang nghe take; bàn phím cứng Luyện Space/S/A/D/Q/R có guard repeat/recorder và nhường input/button/link/dialog; Esc chưa gắn trên mobile (chỉ extension đóng card tra từ/giải thích).
- **Mẫu câu/Catalog:** mặc định provider Gemini cho Mẫu câu là `gemini-3.5-flash-lite`; Máy nghe Gemini mặc định `gemini-transcribe-live-1` (vẫn chọn được `gemini-3.5-transcribe-live`); giá/ghi chú tăng giá dùng chung `lib/ai` + hint TTS; không thêm quyền hay outbound path ngoài quiz đã khai privacy.

## 7. Kiến trúc

### 7.1. Stack

| Layer | Chọn | Version |
|---|---|---|
| Runtime | Capacitor | `@capacitor/core` 9.2.x |
| UI | React + TypeScript | 18.3.x, TS 5.9.x |
| Build | Vite | 8.4.x |
| Style | Tailwind CSS v4 + token/skin hiện tại | 4.3.x |
| State | zustand | 5.1.x |
| Schema | zod | 3.25.x |
| Test | Vitest | 5.1.x |
| Android | `@capacitor/android` | 9.2.x |
| iOS | `@capacitor/ios` | 9.2.x |

Thiết bị/OS tối thiểu theo Capacitor 9:

- Android `minSdk 26` (Android 8.0), `compileSdk 37`.
- iOS 16+.
- Node 24+ cho toolchain mobile (máy hiện tại đang Node 22 — cần nâng hoặc dùng `nvm use 24`).
- Xcode 27+, JDK 17+ (khuyến nghị 21).

Plugin:

| Nhu cầu | Package | Version |
|---|---|---|
| HTTP native | `@capacitor/core` → `CapacitorHttp` | 9.2.x |
| Back button / app state | `@capacitor/app` | 9.0.x |
| Keyboard | không plugin (`visualViewport`) | — |
| Share | `@capacitor/share` | 9.0.x |
| Ghi file tạm cho share | `@capacitor/filesystem` | 9.0.x |
| OS STT | `@capgo/capacitor-speech-recognition` | 9.0.x |
| Keychain/Keystore | `capacitor-secure-storage-plugin` | 0.15.x (peer Capacitor 9) |
| OS TTS | `@capgo/capacitor-speech-synthesis` | 9.0.x |
| Status bar / splash | `SystemBars` của `@capacitor/core`; `core-splashscreen` (Android), `LaunchScreen.storyboard` (iOS), §8.8 | 9.0.x / 1.2.0 |
| Haptics (optional) | `@capacitor/haptics` | 9.0.x |

Không dùng `@capacitor/preferences` cho dữ liệu chính; IndexedDB là store. Không dùng `youtube-player`; viết wrapper mỏng để kiểm soát lỗi/origin.

### 7.2. Repo layout

`mobile/` là package **độc lập**, có `package.json` + lockfile riêng. Không thêm pnpm workspace ở giai đoạn này để không đụng build extension.

```
riff/
├── lib/                          # dùng chung, không sửa ngoài việc thêm dep injection
├── app/ entrypoints/ features/   # extension, không import từ mobile
└── mobile/
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig.json
    ├── capacitor.config.ts
    ├── index.html
    ├── public/
    │   ├── live-transcribe-worklet.js
    │   └── fonts/
    ├── src/
    │   ├── main.tsx
    │   ├── app/                 # shell, routes, providers
    │   ├── screens/{Home,Player,Journey,Settings}
    │   ├── modes/{Watch,Dictation,Practice}
    │   ├── features/            # ported feature UI (game, lookup, btw, translation)
    │   ├── components/          # player, subtitle, transcript, sheet, recorder, diff
    │   ├── platform/            # player, http, captions, storage, speech, share, lifecycle
    │   ├── state/               # zustand stores + controllers
    │   ├── styles/              # tokens + 5 skin + fonts
    │   └── ported/              # manifest của component copy từ extension
    ├── android/
    └── ios/
```

Alias:

```ts
// vite.config.ts + tsconfig paths
'@riff/lib': '../lib'
'@': './src'
```

`lib/` chỉ import tương đối nội bộ + `zod`; không cần alias ngược. Trong `vite.config.ts`, thêm `resolve.dedupe: ['zod']` để `lib/storage.ts` dùng cùng bản zod với mobile.

### 7.3. Layer và import rules

```
screens/modes  →  state/controllers  →  platform adapters  →  Capacitor plugins
       ↓                  ↓
   components         @riff/lib (pure)
```

- `screens/` chỉ render + gọi controller; không gọi plugin trực tiếp.
- `platform/` là nơi duy nhất import `@capacitor/*`, `@capgo/*`, `capacitor-secure-storage-plugin`.
- `@riff/lib` không được import React/Capacitor/`chrome.*`.
- `components/` presentational; không đọc storage trực tiếp.
- `features/` ported có thể dùng hook nội bộ nhưng chỉ nhận storage/controller qua props hoặc singleton platform.
- Cấm import từ `../../app`, `../../entrypoints`, `../../features` (extension). Thêm script check.

### 7.4. Chính sách reuse UI

**Import trực tiếp:** chỉ `lib/`.

**Deviation owner-directed (2026-12-13, P1/P2 — thay chính sách copy bên dưới cho nhóm này):** mobile import trực tiếp `@riff/components/*` từ repo root (`components/ui/*` shadcn primitives + các component presentational dùng chung như `ModeToggle`, `DictationResultView`, `SentenceNavRow`, `PreferenceToggle` — hàng có công tắc, §6.7, dùng chung hai app từ 2026-12-24) thay vì copy vào `mobile/`, để parity trình bày/copy/icon luôn khớp extension theo đúng mobile parity rule, không drift theo thời gian. Ràng buộc giữ nguyên: chỉ được import `components/` presentational đã allowlist qua alias `@riff/components` (và `@/components`/`@/lib` trỏ về repo root trong `mobile/vite.config.ts`, `mobile/vitest.config.ts`, `mobile/tsconfig.json` để code extension resolve đúng); cấm `@riff/app`, `@riff/features`, `@riff/entrypoints` và import tương đối ra ngoài `mobile/` (`mobile/tests/boundaries.test.ts` enforce). Điều kiện bắt buộc: `resolve.dedupe` về một bản duy nhất của `react`, `react-dom`, `scheduler`, `@base-ui/react`, `class-variance-authority`, `cn`, `lucide-react`, `zod` trong cả vite và vitest config — thiếu dedupe từng gây duplicate React (hooks dispatcher lệch, màn hình trắng, đã kiểm chứng trên simulator).

**Port (copy) có kiểm soát:** các component presentational và game UI chưa import trực tiếp được. Lý do: `mobile/` là package độc lập; import chéo sẽ kéo theo `@/components/ui`, alias, React và dependency của extension, gây duplicate React/context và build coupling.

Danh sách port:

| Nguồn | Đích | Ghi chú |
|---|---|---|
| `components/WordDiff.tsx` | `components/diff/WordDiff.tsx` | gần như nguyên |
| `components/DictationResultView.tsx` | `components/diff/` | |
| `components/SentenceNavRow.tsx` | `components/SentenceNavRow.tsx` | thêm safe-area |
| `components/ModeToggle.tsx` | `components/ModeToggle.tsx` | segmented control mobile |
| `components/TranslationBar.tsx` | `components/TranslationBar.tsx` | |
| `components/EmptyState*` | `components/` | |
| `components/ui/*` (21 file) | `components/ui/` | shadcn copy-in |
| `features/dictation/components/DictationCard.tsx`, `DictationSummary.tsx`, `DictationEmptyState.tsx` | `features/dictation/` | layout mobile |
| `features/drill/components/GuidedDrillCard.tsx`, `LiveTranscriptPanel.tsx`, `ManualAbPanel.tsx` | `features/drill/` | |
| `features/transcript/components/SegmentList.tsx` | `features/transcript/` | |
| `features/session/components/VideoHeader.tsx` | `components/` | |
| `features/settings/components/SettingsContent.tsx`, `SpeakingSettingsSection.tsx` | `features/settings/` | bỏ prop extension-only |
| `features/ai/components/AiSettingsSection.tsx`, `BtwPromptField.tsx` | `features/ai/` | |
| `features/ai/hooks/useAiSettings.ts`, `useSpeakingSettings.ts`, `useAiProviderPreference.ts` | `features/ai/hooks/` | thay `chrome.permissions` + `chrome.storage.onChanged` |
| `features/ai/btw.ts`, `constants.ts`, `copy.ts`, `settings-view.ts`, `hooks/useBtwChat.ts` | `features/ai/` | bỏ messaging, gọi AI trực tiếp |
| `features/lookup/components/LookupCard.tsx`, `PanelLookupInput.tsx`, `LookupStack.tsx` | `features/lookup/` | bỏ page overlay |
| `features/lookup/hooks/useTextLookup.ts`, `useLookupPreference.ts`, `tts-playback.ts`, `ai-gloss.ts`, `copy.ts` | `features/lookup/` | inject native fetch + storage |
| `features/page-subtitle/components/PageSubtitleSettings.tsx`, `PageSubtitlePreview.tsx`; `features/page-subtitle/page-subtitle-settings-view.ts` → `lib/page-subtitle-settings.ts` | `mobile/src/screens/PageSubtitleSettings.tsx` (view-model thuần chuyển vào `lib/page-subtitle-settings.ts`) | Port cho mobile (owner 2026-12-15; 2027-01-01 thêm placement toggle + preview dưới video như extension): hai surface `below`/`in-video`, control ≥44pt, preview nằm trong màn Cài đặt → Hiển thị → Phụ đề; style resolver dùng chung `lib/page-subtitle-style.ts` |
| `features/dictation-game/` (`art.ts`, portrait, `journey.ts`, `share.ts`, copy, hook) | `mobile/src/game/`, `mobile/src/state/{journey-view,use-dictation-game}.ts`, `screens/{Journey,Library}.tsx` | bảng trận đấu, thẻ, canvas share và CSS đánh nhau import thẳng từ `components/game/`; store và view model Tàng Kinh Các (`library.ts`, một bản cho hai app) ở `lib/dictation-game` |
| `features/translation/ai-translation*.ts`, `hooks/useRiffTranslation.ts`, `hooks/useTranslationPreference.ts`, `hooks/useSegmentTranslations.ts`, `translation-view.ts`, `youtube-translation.ts` | `features/translation/` | bỏ background messaging; gọi caption/AI trực tiếp |
| `features/ai/copy.ts`, `features/translation/ai-translation.ts` | `features/translation/` | prompt + copy dùng chung |
| `public/live-transcribe-worklet.js` | `public/` | |
| `public/tinyasr/tinyasr.wasm`, `public/third-party/*` | `public/` | TinyASR optional on-device engine runtime + license notices; model files not bundled |
| `app/sidepanel/style.css` token/skin | `styles/tokens.css`, `styles/skins/*.css` | tách khỏi layout panel |

**Hook adaptation (bắt buộc):**

Các hook ported không được giữ `chrome.*` hoặc messaging của extension. Quy tắc thay:

| Hook | Thay bằng |
|---|---|
| `getRiffStorage()` | `@/platform/storage` singleton |
| `chrome.storage.onChanged` | `useSettingsStore.subscribe` |
| `chrome.runtime.sendMessage` (AI, translation, TTS) | gọi `lib/ai` / native fetch trực tiếp trong controller |
| `chrome.permissions.request` (manual endpoint) | no-op: mobile native HTTP không cần host permission |
| `chrome.tabs` / active tab | video context trong `useAppStore` |
| `chrome.sidePanel` / surface hooks | xoá |

Nếu một hook có quá nhiều Chrome coupling (ví dụ `useVideoPolling`, `useRiffPlayback`, `useLookupPreference`), viết controller mới trong `mobile/src/state/` thay vì port.

Mỗi file port có header:

```ts
// Ported from riff/<path> at <commit>. Mobile-only changes: <list>.
```

`mobile/src/ported/manifest.json` ghi nguồn + commit. Script `check:ported` kiểm tra:

- Không còn `chrome.`, `wxt`, `@/entrypoints`, `@/app/`, `@/features/` (extension).
- Mỗi file ported có header.
- Không import file ngoài `src/`/`@riff/lib`/`@riff/components` (allowlist ở deviation §7.4); `boundaries.test.ts` enforce cả ba.

**Viết mới hoàn toàn:** Home, Player shell, navigation, player adapter, recorder UI, sheets, settings shell, game tab shell, share integration, permission flow. (Overlay phụ đề trong video là lớp app vẽ trong Player trên iframe, chỉ ở Xem — xem §6.3; dùng `lib/page-subtitle-style`.)

### 7.5. State

| Store | Nội dung | Persist |
|---|---|---|
| `useAppStore` | route stack, active video, boot status, toast | Không |
| `usePlayerStore` | player state (time, duration, paused), ad hint, loop phase | Không |
| `useSessionStore` | transcript, segments, translation state, active segment, mode | Không (đọc từ storage khi mở) |
| `useDictationStore` | `DictationSession` hiện tại | Có, theo video |
| `usePracticeStore` | index, take, transcript, diff | Take không; index có |
| `useSettingsStore` | `Settings` | Có |
| `useGameStore` | `DictationGameProfile` + counted set phiên | Có (profile) |

Nguyên tắc:

- Controller là hàm thuần + store; không nhét logic vào component.
- `lib/` state machine (`loopTick`, `drillReduce`, dictation functions) là nguồn sự thật.
- Counted set của game chỉ trong memory app session, giống panel session extension.
- Khi mở video: đọc `VideoRecord` + `Progress` + `mobile:dictation:<id>` song song.
- Khi đổi mode: flush progress + session trước, rồi đổi.

### 7.6. Storage

`createRiffStorage(area)` với `StorageAreaLike` trên IndexedDB:

- DB: `riffecho-mobile`, version 1, object store `kv`.
- `get(keys)` → object; `set(items)` → put; `remove(keys)` → delete.
- `getBytesInUse` → JSON UTF-8 size, fallback `navigator.storage.estimate()`.
- Không có `setAccessLevel`.

Key dùng lại nguyên:

```
index
video:<videoId>
progress:<videoId>
ai:key:<providerId>
ai-translation:<videoId>
game:dictation
game:play
lesson:<videoId>
```

Key mobile thêm:

```
mobile:vi:<videoId>          # transcript VI đã fetch, TTL 7 ngày
mobile:dictation:<videoId>   # DictationSession để resume, LRU 20
mobile:practice:<videoId>    # { index, updatedAt }
mobile:meta                  # { version: 1, installedAt, lastVersion }
mobile:watch-only            # video không có câu (§6.3): mảng { videoId, title, channel, durationMs, thumbnailUrl, playableInEmbed?, captionGap, positionMs, lastOpenedAt, checkedAt }, tối đa 20
mobile:playlists             # dòng playlist (§6.2): { playlists: [{ playlistId, title, channel, videoCount|null, videoId, videoTitle, thumbnailUrl, position|null, lastOpenedAt }] tối đa 10, videos: [{ videoId, aloneAt|null }] tối đa 100 — video đã mở qua playlist; aloneAt = lần mở riêng cuối, null = không có dòng riêng }
mobile:reader-history        # Trình duyệt dịch (§6.10): { version: 1, entries: [{ title, url, source, openedAt }] }, tối đa 30 mục, validate nghiêm toàn bộ-khi-đọc
mobile:pins                  # ghim dòng Học (§6.2, 2027-01-02): { videos: id[] tối đa 300, playlists: id[] tối đa 10 }, validate nghiêm từng mục
```

`video:<id>` vẫn đòi ít nhất một câu (schema dùng chung, không đổi), nên video không có câu nằm ở `mobile:watch-only` (2026-12-24). Bản app cũ bỏ qua key này: dữ liệu cũ đọc nguyên vẹn, còn video không có câu thì không hiện cho tới khi lên bản mới; **Xoá toàn bộ dữ liệu** của bản cũ vẫn xoá nó. Mục hỏng bị bỏ riêng từng mục. `mobile:playlists` cũng vậy: bản cũ bỏ qua và hiện mọi video đã lưu thành dòng video.

Không lưu: audio, take, chat history, kết quả lookup, kết quả quiz, toàn văn bài báo hay bản dịch đoạn của Trình duyệt dịch (chỉ metadata lịch sử đọc ở key trên). Xoá toàn bộ dữ liệu trong Cài đặt xoá mọi key trong storage area dùng chung (gồm `mobile:reader-history`) và đưa trò chơi đang giữ trong bộ nhớ (hành trình, trạng thái, câu đã tính) về đầu; lịch sử đọc còn xoá được từng mục và toàn bộ ngay trên trang chủ Trình duyệt dịch (§6.10).

API key:

- `SecureStorageArea` bọc `StorageAreaLike`; key bắt đầu `ai:key:` đi Keychain/Keystore, còn lại đi IndexedDB.
- `get`/`set`/`remove` xử lý mảng key hỗn hợp.
- Không log key; mask trong UI; xoá key khi đổi manual endpoint (giống extension).
- **#182 thực chiến:** key plaintext cũ ở IndexedDB (từ tab Nói (nay là Luyện tập) thời P2) được migrate vào Keychain ở lần đọc đầu tiên (`createSecureRoutingArea`), không bắt nhập lại. Lưu ý QA simulator: bản build **không ký** (`CODE_SIGNING_ALLOWED=NO`) bị Keychain từ chối ghi (`SecItemAdd` lỗi → UI “Không lưu được key”, migration lặng lẽ giữ plaintext) — bản ký thật (kể cả ad-hoc `CODE_SIGN_IDENTITY=-` trên simulator) ghi/đọc/xoá bình thường; quy trình build simulator cho các ticket đụng secure storage phải ký ad-hoc.

Dung lượng:

- Video đã lưu: **100 video, 30 MB** trên mobile (2027-01-02, hạ từ 200 theo yêu cầu chủ app; `MOBILE_STORAGE_LIMITS` qua `RiffStorageOptions.limits`), để video **Tự chuyển video** mở không đẩy video đang học và tiến độ của nó ra khỏi máy; extension giữ 50 video / 5 MB. Đầy thì bỏ video mở lâu nhất cùng tiến độ. TTL 7 ngày của `lib/storage`.
- Hiển thị dung lượng trong Settings; xoá video theo LRU khi đầy.
- Không cache video/audio.

## 8. Platform adapters

### 8.1. HTTP native

`platform/http.ts` cung cấp `fetch`-compatible:

```ts
export type NativeRequest = {
  url: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  responseType?: 'text' | 'arraybuffer';
  signal?: AbortSignal;
  timeoutMs?: number;
};

export function nativeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
```

- Native: `CapacitorHttp.request` → dựng `Response` với status/headers/body.
- `AbortSignal` → reject sớm; request native vẫn chạy nhưng kết quả bị bỏ.
- Web dev: `fetch` + Vite proxy:
  - `/__yt/youtubei/*` → `https://www.youtube.com/youtubei/*`
  - `/__yt/api/timedtext*` → `https://www.youtube.com/api/timedtext*`
  - `/__dict/*` → `https://api.dictionaryapi.dev/*`
  - `/__ai/*` → rewrite theo provider (chỉ dev).
- Không patch global `fetch`; inject vào từng consumer:
  - `fetchAndroidTranscript(id, { fetch: nativeFetch })`
  - `createAiClient`/`requestAiTranslation` nhận `fetchImpl`
  - `lib/lookup.ts` thêm tham số `fetchImpl` (thay đổi nhỏ, giữ default `fetch` để test extension).
- Mọi request có timeout 10s (caption) / 30s (AI) / 8s (dictionary). Lấy phụ đề tiếng Anh lúc mở video (reply ANDROID và track) cũng gửi lại một lần sau 3,5 s như InnerTube ở §6.2, trong cùng 10 s; rời Home hay Player thì thôi, không gửi thêm request nào cho lượt đó; riêng lượt lấy bản dịch `tlang=vi` không gửi lại vì YouTube giới hạn tần suất đường đó.

### 8.2. Player

Dùng **YouTube IFrame Player API** chính thức, load `https://www.youtube.com/iframe_api`.

```ts
export type PlayerAdapter = {
  mount(target: HTMLElement, videoId: string): Promise<void>;
  destroy(): void;
  play(): Promise<void>;
  pause(): void;
  seekTo(ms: number): void;
  setRate(rate: number): void;
  getTimeMs(): number;
  getDurationMs(): number;
  isPaused(): boolean;
  onStateChange(cb: (state: PlayerState) => void): () => void;
  onError(cb: (code: number) => void): () => void;
};
```

- `playerVars`: `controls: 1`, `rel: 0`, `modestbranding: 1`, `playsinline: 1`, `fs: 0` (tắt fullscreen native của YouTube để app tự làm fullscreen giữ overlay), `origin: window.location.origin`.
- Poll `getCurrentTime()` bằng `requestAnimationFrame`, throttle 100ms; khi pause/background dừng poll. Poll chỉ ghi state khi câu đang phát (hoặc play/pause) thực sự đổi — không re-render cả transcript 10 lần/giây khi Xem đang chạy (chủ app 2026-12-13: chạm chữ trên Android bị chậm/khó ăn vì churn này; Luyện video đứng nên mượt hơn).
- **Nhận quảng cáo ở Xem (2026-12-24):** so duration player đang báo với độ dài video đã lưu (`VideoRecord.durationMs`); lệch quá 2 s là quảng cáo, dải thông báo tự mất khi duration khớp lại (còn dải thì vẫn poll, kể cả lúc state cache chưa báo đang phát). Còn dải thì không highlight, không cuộn và không lưu vị trí theo đồng hồ đó. Chỉ khi độ dài không rõ mới dùng cách cũ: `getDuration()` đổi hoặc time nhảy > 1,5 s giữa hai lần poll. Quảng cáo phát đủ 90 s thì thôi tin độ dài đã lưu trên player đó (xem **Độ dài đã lưu sai**).
- **Mở player thử lại một lần (2026-12-24):** IFrame API tải lần đầu tối đa 8 s, hỏng thì tải lại (script mới) với 15 s. Player: nếu sau 5 s player đầu chưa sẵn sàng thì tạo thêm player thứ hai **bên cạnh** (không huỷ player đầu, để lượt tải chậm không bị bỏ phí); cái nào sẵn sàng trước được dùng, cái kia bị huỷ; mỗi cái tối đa 15 s (player đầu báo hỏng sớm thì thử cái thứ hai ngay), cả hai hỏng mới hiện lỗi như cũ. Lỗi có mã từ player (`101/150/153`…) không thử lại; rời Player giữa chừng thì huỷ luôn.
- **Danh sách câu hiện trước player (2026-12-24, lỗi mở lần đầu trên Android):** đọc xong phụ đề là hiện tiêu đề, danh sách câu và card (Xem / Luyện / Nghe chép); trong lúc player còn nạp thì **Phát** từng hàng, các nút trên card, ô gõ và hộp hỏi quyền micro đều chờ. Nghe chép vẫn ẩn chữ. Mở vào Xem (autoplay) mà đã chuyển sang Luyện/Nghe chép trước khi player tới thì player bị dừng.
- **Chờ seek tới nơi (2026-12-24):** `getCurrentTime()` của IFrame là bản cache, còn giữ vị trí cũ một lúc sau khi seek. Sau seek đầu lượt, loop chỉ nhận đồng hồ khi nó vào khoảng `[start-650, start+1000]`, player đã báo duration khác 0 **và đang phát**: IFrame thật báo đúng duration lúc còn cued và báo luôn mốc seek làm current time lúc unstarted, nên chưa phát thì chưa tính là tới. Đồng hồ **đang chạy** ở chỗ khác quá 3 s thì dừng lượt, hiện dải bị cắt. Lúc đó **Dừng** vẫn dừng được.
- **Nhận quảng cáo trong lượt (2026-12-24):** duration khác 0 lệch quá 2 s (dài hơn hay ngắn hơn) so với độ dài video đã lưu là quảng cáo. Chỉ khi độ dài không rõ mới học từ player (số dài nhất từng báo mà đủ chứa câu; ngắn hơn quá 1,5 s là quảng cáo; quên khi **Dừng** hoặc khi quá hạn). Sau quảng cáo (hoặc sau lúc chưa có duration) gửi lại seek đầu câu một lần. Quảng cáo đang phát giữa lượt đã tới câu thì dừng lượt ngay; quảng cáo trước câu thì chờ, mỗi lượt tối đa 90 s. Độ dài đã lưu mà sai thì lượt vẫn kết thúc bằng dải bị cắt ở mốc 90 s; mức chờ này tính cả lúc quảng cáo đang pause. Lệnh seek không bị kẹp theo duration đang báo. Giới hạn đã biết (2026-12-24): video **không có độ dài đã lưu** thì quảng cáo đầu video có thể làm lượt kết thúc mà không hiện dải và không phát câu; app học được độ dài rồi nên bấm lại là phát đúng.
- **Độ dài đã lưu sai (2026-12-24, video bị cắt ngắn sau khi lưu):** quảng cáo phát đủ 90 s (cộng dồn cả Xem lẫn Nghe chép/Luyện; lúc pause không tính; video quay lại thì đếm lại từ đầu) thì trên player đó bỏ độ dài đã lưu, dùng cách học từ player như khi không rõ độ dài. Khi đầu một câu phát được trong video có độ dài khác (lệch quá 2 s) thì đó là độ dài mới: dùng tiếp và ghi lại vào `VideoRecord.durationMs`; trùng độ dài cũ thì tin lại độ dài cũ. Giới hạn đã biết: quảng cáo dài hơn 90 s vẫn còn ở lần bấm sau mà đồng hồ của nó chạy đúng qua đầu câu thì độ dài của quảng cáo bị ghi nhầm; video thật quay lại, sau thêm 90 s phát, câu phát được đầu tiên ghi lại độ dài đúng ngay trong phiên đó.
- **Lượt bị cắt (2026-12-24):** chỉ gọi là quảng cáo khi có thứ khác thật sự đang chạy: sau khi seek đã tới mà đồng hồ ra ngoài `[start-500, end+1500]` (hạ cánh sớm thì lấy mốc đó; bỏ qua lúc buffering), seek không tới vì đồng hồ chạy chỗ khác, hoặc quảng cáo quá hạn: dải “Video đã nhảy khỏi câu, có thể do quảng cáo.” + **Tiếp tục câu**.
- **Tải chậm (2026-12-24):** không có gì chạy (buffering, `-1`, chưa có duration, đồng hồ đứng) không phải quảng cáo. Sau 0,7 s nút phát hiện **Đang tải…** (vẫn chạm để dừng); 12 s không tiến triển thì dừng lượt, dải “Video tải chậm. Thử lại?” + **Thử lại**. Không báo chậm khi dấu hiệu quảng cáo đang bật, hay khi player unstarted (`-1`) ngay sau một quảng cáo (khoảng đó tính vào mức chờ 90 s, nút phát hiện **Đang tải…**; áp cả Xem). Người học tự pause sau khi câu đã chạy quá 2 s thì lượt kết thúc im lặng như cũ. Ở Xem, chạm nút Play giữa khung (hay **Phát** từng hàng) mà video chưa chạy thì nút quay vòng + “Đang tải…”, sau 12 s hiện cùng dải Thử lại. Dải mất khi đổi câu, đổi chế độ, phát lượt mới hay ghi âm.
- **Video không phát được (2026-12-24):** app nghe `onError`. `101/150` (và `playableInEmbed: false` đã có trong reply ANDROID dùng để lấy phụ đề, hiện ngay, lưu trên `VideoRecord`) → “Chủ video không cho phát ngoài YouTube.” + **Chọn video khác**; `100` → “Video đã bị gỡ hoặc để riêng tư.” + **Chọn video khác**; mã khác → “Không phát được video này.” + **Thử lại**. Cạnh **Chọn video khác** có thêm **Thử lại** nhỏ (nút phụ): đọc lại reply phụ đề (bỏ qua bản đã lưu, vì chủ video có thể đã cho nhúng lại) rồi dựng lại player. Thông báo nằm trong khung video, thay nút Play và phụ đề; mọi nút cần tiếng (Nghe câu, Nghe mẫu, Phát từng hàng, Nghe thử A/B) bị khoá; ghi âm vẫn dùng được. Mount hỏng có mã dùng cùng câu chữ ở vùng dưới.
- Vào Nghe chép/Luyện thì dừng video, rời hai mode đó thì kết thúc lượt; mở player ở Xem không bị tạm dừng.
- Autoplay: vào trang Xem tự phát một lần khi player sẵn sàng (mỗi adapter một lần; quay lại Xem sau Luyện/Nghe chép không phát lại nếu đã tự phát trước đó trong cùng lần mở video — chủ app 2026-12-13). WKWebView có thể từ chối autoplay có tiếng (đã xác nhận trên simulator: cả `playVideo()` sau cue lẫn `autoplay: 1` đều bị chặn, khung hình đen và chrome của YouTube mờ đi) nên khi đang dừng ở Xem luôn có nút Play nổi giữa khung video để bấm phát ngay bằng một chạm thật. Nghe chép/Luyện không autoplay liên tục: vẫn cần bấm “Nghe câu”/nút Phát từng hàng.
- Loop:
  - `lib/loop.ts` state machine; một lượt cho Nghe chép/Luyện (`repeats: 1`, `gapMs: 0`) và replay thủ công.
  - Tick: `loopTick(state, performance.now(), player.getTimeMs(), { frameMs })`.
  - Action `seek` → `seekTo`; `play`/`pause` → adapter.
  - Stop threshold dùng `stopAtMs`/`frameMs`; pause tại `end - safety` (12–30ms) rồi seek về start.
  - Nếu `currentTime` lệch khỏi `[start-500, end+1500]` khi đang loop → `loopStop('ad' | 'video-changed')`, hiện banner, không tự chạy lại (cách áp dụng: bullet **Lượt bị cắt** ở trên).
- Ads:
  - IFrame API không cho biết ad như DOM. Dùng duration so với độ dài đã lưu (**Nhận quảng cáo** ở trên); buffering kéo dài là tải chậm, không phải ad.
  - Không chặn ad. Ad cắt ngang lượt đang chạy: pause loop, hiện banner, cho người học bấm **Tiếp tục câu**; ad chạy trước khi câu kịp bắt đầu thì chờ hết ad rồi phát câu (§8.2 **Nhận quảng cáo trong lượt**).
- Fullscreen:
  - App tự làm fullscreen (owner request 2026-12-15): nút Maximize2 (≥44pt) nổi ở góc trên-phải khung video, hiện ~1.5s khi vào video hoặc mỗi lần chạm video rồi tự ẩn; không nằm ở header. Cross-origin iframe không gửi click/hover sang parent nên tap được bắt qua `window.blur`, chỉ khi `document.activeElement` là iframe YouTube và trang đang hiện (bỏ qua lúc đổi app/ẩn), rồi focus lại parent để lần chạm sau còn bắt; không dùng lớp phủ chặn video vì sẽ làm mất tap vào controls YouTube.
  - Nút bật stage `fixed inset-0 z-50` nền đen, khung video 16:9 căn giữa vừa viewport (`width: min(100vw, calc(100dvh * 16 / 9))`), overlay phụ đề vẫn phủ trên video (§6.3); không có top bar cố định.
  - Trong fullscreen, nút Minimize2 (≥44pt) ở góc trên-phải màn hình (né safe-area, phủ tạm lên góc video) dùng **cùng logic** với nút Maximize2: hiện ~1.5s khi vào fullscreen hoặc mỗi lần chạm video rồi tự ẩn. Fallback không phụ thuộc focus iframe: chạm vùng nền đen/letterbox của stage cũng hiện lại nút; nếu WebView bỏ qua `window.focus()` khiến iframe vẫn giữ focus (kiểm tra `document.activeElement` sau ~100ms), nút Minimize2 giữ hiện liên tục đến khi thoát thay vì tự ẩn — không thể kẹt fullscreen. Timer focus/kiểm tra được clear khi unmount/đổi state. Khi vào fullscreen, app ẩn system bars native (status bar + navigation/gesture bar trên Android, status bar + home indicator trên iOS) qua `SystemBars.hide()`, hiện lại khi thoát/unmount (`SystemBars.show()`); khung 16:9 và cỡ phụ đề `cqw` tự adaptive khi xoay máy/đổi kích thước cửa sổ (app vốn edge-to-edge nên ẩn/hiện bars không đổi kích thước viewport). Ẩn nút fullscreen gốc của YouTube bằng `fs: 0` để mọi lối phóng to đều qua stage của app; khoá scroll body khi fullscreen; back Android cũng thoát fullscreen; rời Player tự đóng. Xoay máy chỉ đổi kích thước khung (portrait width-limited, landscape height-limited), không reload iframe; wrapper ngoài cùng/body/nút luôn có trong cây DOM để đổi class không remount iframe.
  - Stage đổi class trên wrapper ngoài cùng, không đổi cây DOM quanh iframe, nên player không remount.
- Background: `@capacitor/app` `appStateChange` → pause + `loopStop('hidden')`.
- Lỗi player: xem **Video không phát được** ở trên.

**P0 phải xác nhận:** IFrame API chạy trong WebView iOS với `origin` `capacitor://localhost` (default; app đã boot đúng với scheme này). YouTube có thể từ chối origin này. `iosScheme` **không thể** là `http`/`https` (WKWebView đã xử lý hai scheme này — Capacitor docs), nên fallback là `server.url` tới một local https origin (dev-only; `server.url` không dành cho production theo Capacitor docs) hoặc chấp nhận giới hạn. Lần chạy `iosScheme: 'https'` cho WebView trắng (2026-12-13) đúng như tài liệu. Android `https://localhost` kiểm sau.

**Kết quả P0 (2026-12-13):** `capacitor://localhost` bị YouTube từ chối với **error 153**; cùng bundle phục vụ qua http origin (dev-only `server.url`) mount và play được. Caption bench đủ nhóm (21 URL, gồm native VI/tlang/Shorts/>1h/age/live/no-caption) đạt **17/21 = 81%**, toàn bộ 17 video có track EN parse thành công; loop 150 pass ở 0.75×/1×/1.25× có median 190–193 ms, p95 198–199 ms. Origin production là blocker 1; rotation/fullscreen/ad/101-150 được controller chấp nhận là chưa đo trong P0. Chi tiết trong [`mobile-spike-results.md`](mobile-spike-results.md).

**Quyết định origin (P1.0, 2026-12-13, ticket #162):** cả ba biến thể trên scheme mặc định (`origin` = app origin, bỏ trống, `https://www.youtube.com`) đều error 153. App tự phục vụ bundle tại `http://127.0.0.1:51823` bằng HTTP server nội bộ chỉ-bind-loopback (`LocalServer.swift`, khởi động ở `AppDelegate`); `server.url` mặc định trỏ origin này, `SPIKE_SERVER_URL` chỉ override khi `NODE_ENV=development`; ATS chỉ gồm `NSAllowsLocalNetworking` + exception `127.0.0.1`. Đã xác nhận trên simulator không cần dev server: player mount, một lượt loop xong với drift 187 ms.

### 8.3. Caption

Luồng:

1. `parseYouTubeUrl(input)` → `videoId`.
2. Đọc `video:<id>`; nếu `isFresh(video, PARSER_VERSION)` → dùng cache.
3. Gọi:

```ts
fetchAndroidTranscript(videoId, {
  fetch: nativeFetch,
  timeoutMs: 10_000,
  preferNativeVi: settings.preferVietnameseCaptions,
});
```

4. Thành công → `putVideo({ videoId, title, channel, durationMs, thumbnailUrl, transcript })`.
5. Thất bại → map reason → UI; giữ cache cũ nếu có; cho retry 1 lần.
6. Dịch VI:
   - Nếu bật dịch + nguồn YouTube: gọi `fetchAndroidTranscript(videoId, { translateTo: 'vi', preferNativeVi })`.
   - Lưu `mobile:vi:<id>`; mỗi cue dịch thuộc nhiều nhất một câu theo ô thời gian của câu (`sentenceCell`, design spec §6.6, 2026-12-24); cue ghi công và cue hết trước câu tiếng Anh đầu tiên không hiện.
   - Nếu track VI native có sẵn, đánh dấu `translated: false`; nếu `tlang`, `translated: true`.
7. AI translation: chỉ khi nguồn AI hoặc fallback được bật; dùng `AI_TRANSLATION_SYSTEM_PROMPT`, batch tối đa 3 câu, cache `ai-translation:<id>`.

Không dùng YouTube Data API chính thức (`captions.download` cần OAuth chủ video).

Track selection / parse: `lib/youtube.ts`; gộp câu: `lib/segmentation.ts` (design spec §6.4).

**Cache theo parser (2026-12-24):** video đã lưu có `parserVersion` cũ được tải và gộp lại khi mở (lỗi/offline hoặc quá 3,5 giây chưa có trả lời thì mở bằng bản cũ; trả lời về muộn chỉ được lưu cho lần mở sau, không đổi màn đang mở; dán link hay chọn kết quả tìm khi tải lỗi cũng mở bản đã lưu); cache `mobile:vi:<id>` cũng bỏ qua bản khác `parserVersion`. Câu đang làm map theo thời gian; câu trả lời Nghe chép không còn khớp bị bỏ.

Lỗi và copy:

| Reason | Copy | Hành động |
|---|---|---|
| `no-captions` | Video này không có phụ đề tiếng Anh. | Xem phát bình thường; Luyện A/B |
| `blocked` | YouTube chặn tải phụ đề của video này. | Xem phát bình thường; Thử lại |
| `login-required` | Video cần đăng nhập | Không hỗ trợ |
| `live-unsupported` | Chưa hỗ trợ live | — |
| `empty-track` | Phụ đề tải về bị trống. | Xem phát bình thường; Thử lại |
| `parse-failed` | Không đọc được phụ đề của video này. | Xem phát bình thường; Thử lại |
| `fetch-failed` | Chưa tải được phụ đề. (Home, khi không mở được video: Không tải được phụ đề. Kiểm tra mạng rồi thử lại.) | Xem phát bình thường; Thử lại |
| `not-translatable` | Track không dịch được | Tắt dịch |

Không có cookie YouTube → video age-restricted/private sẽ fail; không cố lách.

### 8.4. Storage adapter

```ts
export function createIndexedDbArea(dbName = 'riffecho-mobile'): StorageAreaLike;
export const storage = createRiffStorage(createSecureArea(createIndexedDbArea()));
```

- `createIndexedDbArea` mở DB lazy, cache promise.
- Transaction `readonly`/`readwrite`; lỗi quota → `StorageQuotaError`.
- `getBytesInUse` đo JSON; nếu > 50MB hiện cảnh báo.
- `createSecureArea` route `ai:key:*` sang plugin; các key khác qua IDB.
- Boot: `await storage.getIndex()`; nếu lỗi schema → tạo default index (không xoá dữ liệu game).
- Migration: `mobile:meta.version`; lần đầu set version 1. Không import dữ liệu từ extension ở v1.

### 8.5. Speech + recording

Interface:

```ts
export type SpeechEngineId = 'os' | 'gemini';

export type SpeechSession = {
  start(opts: { language: 'en-US'; onPartial: (text: string) => void }): Promise<void>;
  stop(): Promise<string>;        // transcript cuối
  cancel(): Promise<void>;
};

export type SpeechEngine = {
  id: SpeechEngineId;
  availability(): Promise<
    | { available: true; onDevice: boolean }
    | { available: false; reason: 'unsupported' | 'permission' | 'model-missing' }
  >;
  createSession(): SpeechSession;
};
```

**OS engine:**

- `@capgo/capacitor-speech-recognition` 9.x.
- `available()` → `isOnDeviceRecognitionAvailable({ language: 'en-US' })`.
- `start({ language: 'en-US', partialResults: true, popup: false, useOnDeviceRecognition: true })`.
- `partialResults` → `onPartial`.
- `error` → map `not-allowed`/`service-not-allowed` → permission.
- Android phải dùng inline (`popup: false`) để on-device hoạt động.
- iOS: `SFSpeechRecognizer`; xin `NSSpeechRecognitionUsageDescription` + `NSMicrophoneUsageDescription`.

**TinyASR engine (2027-01-01, tuỳ chọn):**

- Chỉ khi `aiLiveTinyasr` bật và `aiLivePreferAi` tắt. Dùng chung `lib/tinyasr/` (core/model/view/engine/worker) với extension và `components/TinyasrSettingsCard.tsx`.
- Runtime WASM `tinyasr.wasm` đi kèm app (`mobile/public/tinyasr/tinyasr.wasm` → `/tinyasr/tinyasr.wasm`); model `en-ru-uk` (~35 MB nén: `en-ru-uk.tzf.gz` + `silero_vad.onnx.gz`) không đóng gói, tải một lần từ `raw.githubusercontent.com` pin commit `c2e03f26442ab2e4b9e14c3919a85eede2f86d84`, kiểm tra đúng byte + SHA-256, lưu gzip trong IndexedDB (`riffecho-tinyasr`), xoá bằng **Xoá model TinyASR**. Chỉ tải từ toggle/nút tải.
- `mobile/src/platform/tinyasr-model.ts` giữ một `TinyasrModelController` (probe chỉ đọc IndexedDB, không tự tải); `mobile/src/state/use-tinyasr-model.ts` là binding React; `mobile/src/platform/tinyasr-live.ts` tạo `TinyasrEngine` dùng worklet `live-transcribe-worklet.js` (resample 16 kHz như Gemini) và `createTinyasrLiveSession`. Một engine sống suốt các take trong Player (giữ model đã nạp), dispose khi rời Player/đổi engine. `use-live-transcript.ts` chọn engine qua `resolveLiveTranscriptEngine`; transcript lỗi/thiếu model hiện copy `TINYASR_ERROR_*` và không fallback ngầm. Không lưu audio/transcript.
- Vercel-style asset: worker Vite đóng thành `assets/worker-*.js`; WebView loopback phục vụ file tĩnh; không thêm quyền native, không thêm plugin Capacitor.

**Gemini engine:**

- Chỉ khi `aiLivePreferAi` + có key.
- Mint ephemeral token trực tiếp từ app bằng native HTTP (`LIVE_TRANSCRIBE_TOKEN_URL`), key trong header; token TTL 30 phút.
- WebSocket `LIVE_TRANSCRIBE_WS_URL`, setup message từ `lib/live-transcribe`.
- Audio: `getUserMedia` → `AudioContext` → `AudioWorklet` 16kHz PCM16 → chunk 100ms → base64.
- Reuse `live-transcribe-worklet.js`, `buildLiveAudioMessage`, `applyLiveServerEvent`.
- **Đệm trước setup (2026-12-24):** audio ghi được trong lúc xin token/mở socket được giữ đủ trần một take (15 s, 150 chunk) rồi gửi khi setup xong, nên mạng chậm không làm mất đầu câu.
- Kết nối lỗi → báo lỗi; không tự chuyển OS.

**Recording:**

- `getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })`.
- `MediaRecorder` với MIME khả dụng:
  - Android: `audio/webm;codecs=opus` nếu có.
  - iOS: `audio/mp4` nếu webm không có.
- Lưu blob trong memory; playback bằng `<audio>` + object URL; revoke khi xong.
- Waveform: `AnalyserNode` (fftSize 256) → 24 bars, cập nhật 10Hz.
- **Pause video trước khi ghi** (hard rule): mobile chờ video dừng thật (poll `isPaused`, trần 3s dùng chung `PAUSE_WAIT_TIMEOUT_MS`) trước khi mở micro; không dừng được thì không ghi và hiện copy `pause-timeout` của extension (chủ app 2026-12-13/14 — trước đây chỉ `pause()` rồi chờ settle 150ms không kiểm chứng).
- **Tự dừng theo trần như extension:** take tự dừng ở `autoStopMs(câu)` = min(15s, max(6s, thời lượng câu + 2s)) dùng chung `lib/recorder`; đồng hồ trên thẻ hiện `đã ghi / trần`. Nghe chép: Kiểm tra cũng dừng lượt phát như Xem đáp án, và tốc độ chọn áp dụng ngay cho lượt đang phát (không chỉ lượt sau) — parity extension 2026-12-14. Luyện và Nghe chép dùng cùng control **Tốc độ nghe** (0.5x–2x), mỗi mode giữ tốc độ riêng (2026-12-24). Phát lại bản ghi lỗi hiện copy “Không phát được bản ghi — thử lại.” như extension (trước đây im lặng).
- Không lưu take.
- **Từ chối nhận dạng giọng nói vẫn ghi được (2026-12-24):** trạng thái quyền trên iOS gộp cả nhận dạng giọng nói, nên gặp `denied` app vẫn thử `getUserMedia` và để lỗi của nó quyết định; mở được micro thì coi là `granted`. Trang đang ẩn sau hộp xin quyền thì không bắt đầu ghi.
- **Dừng Máy nghe (2026-12-24):** text về muộn của lượt cũ bị bỏ; lỗi xảy ra lúc đang dừng vẫn hiện; dừng khi engine OS còn đang khởi động vẫn gọi native stop, và lần khởi động đã hỏng trước đó được báo (không kết thúc im lặng với chữ rỗng); lỗi xảy ra lúc dừng mà đã nghe được chữ thì chỉ là dòng gợi ý, **Kiểm tra** vẫn bật (lỗi giữa chừng take vẫn chặn như cũ); recorder dừng lỗi vẫn kết thúc phiên Máy nghe.
- **P2 spike (ticket #170, 2026-12-13, iPhone 18 Pro simulator iOS 27.2):** Recorder chạy thật: `getUserMedia` + `MediaRecorder` (`audio/mp4`, 6 giây ≈ 37–38 KB trên mock device), `AnalyserNode` có tín hiệu, phát lại bằng `<audio>` được. OS STT qua `@capgo/capacitor-speech-recognition` 9.0.1 chết ngay ở init (`KLSRERRORDOMAIN_300 Failed to initialize recognizer`) ở **cả ba** cấu hình (SpeechAnalyzer hiện đại / legacy on-device / server) **và cả khi chạy một mình không recorder** — tức lỗi của Speech framework trên simulator (input là `Mock audio device 1`, không có speech assets), không phải xung đột micro: blob ghi vẫn hoàn chỉnh y hệt trong mọi run có/không thử STT. Plugin `start()` **resolve `undefined`** khi recognizer lỗi ngay (không reject) — engine phải coi `error` event + không partial nào là session hỏng, không tin lời resolve. Probe on-device lệch nhau theo path (modern=false, legacy=true) trong khi cả hai đều init hỏng trên simulator.
  - **Quyết định:** giữ thiết kế đồng thời của §8.5 (recorder + OS STT session chạy cùng lúc; Gemini dùng chung mic stream của take khi bật). Engine OS: probe `isOnDeviceRecognitionAvailable(en-US)`; chỉ dùng đường **on-device** (không bao giờ fallback server-based — giữ lời hứa “Trên máy”); init lỗi ở path hiện đại thì thử lại một lần bằng legacy `preferLegacyRecognizer` (vẫn on-device), hỏng nữa thì báo unavailable. STT hỏng/không có → card vẫn ghi/nghe lại được, hint “Không có Máy nghe”, Kiểm tra tắt (đúng §6.5), không chặn luồng.
  - **Gemini Live trên iOS (sửa 2026-12-13, sau #173):** WKWebView bỏ qua option `sampleRate: 16000` của `AudioContext` (chạy ở tốc độ phần cứng 44.1/48 kHz) nên kiểm tra rate cứng như extension làm session chết ngay — bản mobile chấp nhận rate thật và worklet (`mobile/public/live-transcribe-worklet.js`, bản sao có lệch có chủ đích duy nhất so với extension) resample tuyến tính về 16 kHz; rate lấy từ `processorOptions.inputSampleRate` (fallback `sampleRate` trong scope worklet). Lỗi mở capture (không có AudioContext/worklet) có copy riêng (`GEMINI_ERROR_CAPTURE`) khác lỗi socket (`GEMINI_ERROR_FAILED`). Server frames có thể đến dạng `Blob` (binaryType mặc định) — engine đọc đủ string/ArrayBuffer/Blob như extension (`readServerText`); bỏ sót Blob khiến `setupComplete` vô hình và session chết kiểu setup-timeout (đã kiểm chứng trên simulator với key thật: session sống, panel TRỰC TIẾP; transcript chữ vẫn là manual QA máy thật do mic simulator câm).
  - **Manual QA còn mở trên máy thật:** transcript OS STT + sống chung thật với tiếng nói người (simulator của môi trường này không khởi tạo được recognizer; input simulator là mock device). Nếu máy thật cho thấy hai bên giành micro (một bên câm), phương án dự phòng là Gemini Live một stream, hoặc ghi-trước-đánh-giá-sau như nhánh spike đã liệt kê.

### 8.6. Translation

Nguồn hiệu lực trên mobile:

| Setting | Hành vi |
|---|---|
| `youtube` | Native VI → `tlang=vi`; lỗi thì không dịch |
| `ai` | AI only; lỗi hiện hint, không fallback |
| `auto` + `preferAiOverOnDevice=false` | Native VI → `tlang=vi`; không AI |
| `auto` + `preferAiOverOnDevice=true` | Native VI → AI → `tlang=vi`; AI lỗi fallback có hint |
| `on-device` | Không hỗ trợ; hiện hint và xử lý như `auto` |

- **#182 (đã nối AI):** `ai` = AI only (chưa cấu hình/lỗi → hint `aiTranslationFailureCopy`, không fallback); `auto` + Ưu tiên AI + đã cấu hình = native VI → AI → `tlang=vi` kèm hint fallback khi AI lỗi; `auto` không Ưu tiên AI (hoặc chưa cấu hình) không bao giờ gọi AI. Tab AI (mục 5) sở hữu provider/key/model/effort/manual endpoint + Xoá cache AI; key nằm trong Keychain/Keystore qua `capacitor-secure-storage-plugin` (`SecureStorageArea`/`ai:key:*` routing ở §7.5), không log. VI hiện ở Xem (dưới từng dòng transcript + sheet Dịch), Luyện (dưới câu đích trên card + dưới từng hàng danh sách câu) và Nghe chép (chỉ sau khi câu đã kiểm tra hoặc xem đáp án; 2027-01-02), cùng độ đậm và màu với extension: EN và thời gian in đậm màu chữ chính, VI nghiêng nét mảnh `foreground/75` sáng / `foreground/85` tối ở cả hàng active lẫn thường (owner 2026-12-26; nâng tương phản 2027-01-02).
- AI chỉ gửi câu đang học + tối đa 3 câu kế tiếp + câu EN trước và câu EN ngay sau làm context, giống extension ở Xem và Luyện. Ở Nghe chép (2027-01-02) chỉ gửi đúng câu đã lộ đáp án (đã kiểm tra hoặc xem đáp án), không gửi context trước/sau và không prefetch câu kế; khi câu còn ẩn thì hook inert, không có request nào, đổi sang câu ẩn khác xoá sạch bản dịch đang giữ, và hàng đợi ẩn chữ không bao giờ hiện bản dịch hay `Đang dịch…`.
- Cache `ai-translation:<videoId>` **90 ngày, 100 video / 10.000 entry** (mobile nới qua `RiffStorageOptions.limits`; extension giữ 30 ngày / 50 video / 2.000 entry); cache `ai-answer:<hash>` cho giải thích câu + bản dịch đoạn **90 ngày / 2.000 entry**.
- Không dịch toàn bộ video trước; chỉ active + prefetch (trừ Nghe chép, xem trên).
- Prompt dùng `features/translation/ai-translation.ts` port.

### 8.7. Lookup, TTS, `/btw`

**Lookup:**

- Trigger: selection trong transcript, hoặc input trong Lookup sheet.
- Single word → `dictionaryapi.dev` qua native HTTP; multi-word → bỏ dictionary.
- Nghĩa VI: AI gloss nếu có key/nguồn AI; không on-device translator.
- Cache trong memory phiên; không lưu storage.
- Cap 500 ký tự.
- Không page-wide lookup.
- **#183 (đã nối):** sheet Tra từ mở từ selection trong transcript (long-press, vùng `[data-lookup-scope]`: dòng Xem, danh sách + thẻ Luyện, thẻ Nghe chép khi đáp án đã hiện sau Kiểm tra/Xem đáp án — hàng đợi ẩn chữ không bao giờ là scope nên selection không rò đáp án) hoặc nút Tra từ ở header Player (dùng selection hiện có nếu có, không thì nhập tay). Dictionary qua native HTTP với parser/cap giống `lib/lookup` (3 nghĩa × 2 định nghĩa); gloss AI-only theo đúng route hiệu lực của #182, không key thì định nghĩa + hint; kết quả ở cache memory của `lib/lookup`, không lưu storage. TTS: nút loa chỉ phát khi bấm — mặc định OS TTS `en-US` qua `@capgo/capacitor-speech-synthesis`, bật **Ưu tiên AI** ở nhóm Phát âm trong tab Luyện tập (#226 chuyển từ tab AI; #232: engine Gemini cố định không phụ thuộc provider AI, model/voice chỉ hiện khi bật) thì gọi Gemini qua native HTTP → Web Audio, mọi lỗi fallback giọng OS kèm hint ngắn như extension. **#210 (2026-12-13):** thêm đường bấm-chữ của mobile — tap ngắn vào một từ trong vùng chữ Anh `[data-lookup-text]` tra từ ngay (caret tại điểm bấm → `expandWordAt` ở `lib/lookup`; khi caret API của WKWebView hụt thì fallback theo rect từng ký tự `wordAtPointInText`, ngưỡng xê dịch 24px; từ được chốt ngay lúc chạm xuống chứ không phải lúc nhấc tay, nên ngón tay trượt nhẹ hay auto-scroll đang chạy không chọn nhầm từ bên cạnh; Android chuyển gesture cho scroller sau ~8px và gửi `pointercancel` không có `pointerup` — cancel chỉ tính là tap khi xê dịch ≤ 12px, press dưới 500ms và danh sách quanh chữ thật sự không cuộn (đọc `scrollTop` của scroller gần nhất sau 120ms, dung sai 2px — cú vuốt làm list cuộn thì không mở sheet; pan đúng lúc chạm đáy/đỉnh list hoặc nhích dưới 2px vẫn có thể lọt, chấp nhận); sửa vụ bấm mấy lần mới ăn + “lệch từ” trên Android 2026-12-13), không cần dí lâu bôi đen; bấm vào mốc giờ/bản dịch VI/chrome UI không tra; dòng EN của phụ đề ở Xem (cả thanh dưới video lẫn overlay trong video, khi bật tra từ) cũng là vùng `[data-lookup-text]` — bấm vào dòng EN mở sheet như mọi vùng chữ Anh, dòng VI và phần còn lại của overlay vẫn không nhận chạm (2027-01-02); bôi đen cụm dài vẫn mở sheet như cũ. Toggle tab Chung **Dừng video khi tra từ** (`Settings.pauseVideoOnLookup`, mặc định bật; có cả trên extension cho tra từ trong panel): bật thì mở sheet tra (bấm chữ, bôi đen, nút Tra từ) video tự dừng và đóng sheet thì phát lại nếu chính lookup đã dừng nó (video người học đã tự dừng từ trước thì giữ nguyên dừng); tắt thì không đụng trạng thái phát — video đang chạy trước đó phát tiếp sau sheet (chủ app 2026-12-13, cả hai nền tảng). Bấm chữ không còn là nút tạm dừng/phát. Tap vào nút Phát từng hàng không rơi vào đường này (nút là vùng kích hoạt riêng). Lần đầu vào Luyện/Nghe chép, phát liên tục từ Xem tự dừng (`stop()` của dictation player luôn pause adapter). Sheet hiện hàng “Đang tra…” ngay từ frame đầu, và định nghĩa dictionary hiện ngay khi về trong lúc gloss AI còn chạy (partial qua `onDictionaryReady`, gloss xong tự thay — không phải chờ cả hai mới hiện kết quả, 2026-12-13). Trong kết quả, từ trong định nghĩa/ví dụ bấm được để tra tiếp liền tại chỗ (**nested lookup**, tối đa 5 lớp, vệt đường đi `từ1 › từ2`, nút quay lại khôi phục kết quả trước nguyên trạng không refetch; từ tiếng Việt không bấm được). Phát lại sau khi đóng sheet hoãn ~350ms và bị huỷ nếu mở lại trong khoảng đó, để bấm lặp lại không giật play/pause liên tục.

**TTS:**

- Mặc định OS TTS (`@capgo/capacitor-speech-synthesis`), `en-US`.
- Gemini TTS opt-in: gọi native HTTP, nhận audio base64 → Web Audio; tắt thì không có request mạng TTS nào.
- Kitten TTS 2 Nano on-device tuỳ chọn (v1.46): cùng `lib/kitten-tts/` với extension, engine chạy ngay trong app (`mobile/src/platform/kitten-tts.ts`, runtime asset copy từ `public/kitten-tts` qua `mobile/scripts/sync-kitten-tts.mjs`), model 7 file (~29 MB) tải bằng fetch WebView từ `huggingface.co/KittenML/kitten-tts-2-nano` pin commit khi bấm **Tải model Kitten**, lưu IndexedDB `riffecho-kitten-tts`, xoá được; không gọi mạng khi tổng hợp.
- Thứ tự khi bấm loa (lookup và chip loa đoạn đọc): Google Gemini TTS (nếu `aiTtsEnabled` + key) → Kitten TTS đã tải model → OS TTS; fallback hiển thị hint ngắn (`Chưa có key Google — đang dùng giọng trên máy.`, `Google TTS không phản hồi — đang dùng giọng trên máy.`, `Kitten TTS không phản hồi — đang dùng giọng trên máy.`); lookup không chờ TTS, không lưu audio/văn bản.
- **Phản hồi khi phát âm (2027-01-01):** nút loa trong sheet Tra từ/Giải thích câu (dùng chung `mobile/src/state/use-lookup-speaker.ts`) và chip loa trên trang bài viết có ba trạng thái: idle (icon loa), loading (spinner xoay, nút khoá ở sheet còn chip trên bài vẫn chạm được để huỷ; `aria-busy`, chờ tổng hợp và phát), playing (loa nhấp nhô, chạm lại để dừng). `speakOnDevice` nhận callback kết thúc để trạng thái playing tự về idle khi giọng hệ thống đọc xong; reduced motion tắt chuyển động.
- Không tự phát khi mở card; chỉ khi bấm loa.

**`/btw`:**

- Chỉ khi `aiBtwEnabled` + provider configured.
- **#184 (đã nối):** điểm vào là nút Hỏi AI ở header Player (ẩn ở Nghe chép như extension để đáp án không rò qua chat; ẩn hẳn khi `aiBtwEnabled` tắt theo yêu cầu chủ app 2026-12-13 — kể cả nút hỏi-nhanh ở Home; bật nhưng chưa cấu hình thì bấm hiện hint, không gửi request nào) và gõ `/btw …` trong sheet Tra từ. Context picker Câu này (đóng băng câu ở lúc mở sheet) / Cả video (truncate 12.000 ký tự như extension), khoá sau lượt trả lời đầu; New chat mở khoá và dùng system prompt mới. Custom system prompt + cờ bật/tắt ở tab AI như extension. Hook nằm ở Player: đóng sheet cho lượt đang chạy tiếp, Stop/đổi video (unmount Player) abort; history tối đa 24 tin trong memory, không persist, không storage key nào chứa chat. Parser/prompt/context port nguyên văn từ `features/ai/btw.ts` sang `mobile/src/state/btw.ts`. **Bổ sung theo yêu cầu chủ app (2026-12-13):** Home có nút **Tra từ/câu** ở đầu trang (mở sheet Tra từ như Player, khi `lookupEnabled`; 2026-12-24 thay ô tra từ) và nút Hỏi AI hỏi-nhanh không ngữ cảnh kiểu popup extension (`POPUP_BTW_SYSTEM_PROMPT`, không picker ngữ cảnh; gõ `/btw …` trong ô của Home hoặc trong sheet Tra từ cũng mở chat này seeded câu hỏi); tuỳ chọn bật/tắt trong Settings là switch riêng của mobile (2026-12-24, thay nút “Bật/Tắt” cao 44pt).
- Context: Câu này (freeze khi mở) / Cả video (truncate). Ở Xem, mở giữa hai câu thì “Câu này” là câu vừa nói (câu cuối đã bắt đầu trước vị trí đang phát); trước câu đầu thì tắt (2026-12-24).
- History tối đa 12 lượt trong memory; không persist.
- Mỗi tin có nút chép (≥44pt) như extension, dùng chung `components/ChatBubble.tsx`; không cần plugin Capacitor, không kéo được sheet từ nút này (owner 2026-12-24).
- **Tạo context luyện nói** như extension (design spec §18), trong sheet Hỏi AI ở Player (về video) và ở Home (tình huống ngẫu nhiên); request và chữ dùng chung `lib/btw-practice.ts`, nút dùng chung `components/PracticeContextButton.tsx` (owner 2026-12-24).
- **Nhập bằng giọng nói (2027-01-01, `mobile/src/state/use-btw-voice.ts` + `lib/btw-voice.ts`):** nút mic cạnh ô nhập của sheet Hỏi AI ở Player và Home; dùng đúng `useLiveTranscript`/engine Máy nghe đang chọn (`gemini > tinyasr > device`) và disclosure “Khi nói” (mobile đổi “hệ thống nhận dạng giọng nói”), không tạo engine thứ tư hay fallback ngầm. Bấm **Nói câu hỏi** → xin quyền micro hiện có (`checkMicPermission`/`requestMicPermission`, `denied` vẫn để `getUserMedia` quyết định như Luyện) → mở stream ngắn hạn; chữ interim/final ghép dần vào draft đã chốt lúc bắt đầu (không nhân đôi partial, tối đa 2.000 ký tự) và không tự gửi; tự dừng sau 30 giây. Đang nói thì ô nhập read-only và **Gửi**, **Thử lại**, ngữ cảnh, **Tạo context luyện nói**, **Giải thích câu này** bị khoá; đóng sheet, **New chat**, app ẩn/lên nền, unmount hoặc đổi engine huỷ phiên và nhả mic/worker/socket; lỗi engine giữ chữ đã nghe nếu có. Không ghi audio/transcript vào storage; chữ chỉ nằm trong draft/chat memory như trước.
- Stop/New chat/video change → abort.
- Custom system prompt từ Settings; freeze ở lượt đầu.

### 8.8. Share, lifecycle, misc

- **Share:** game canvas `toBlob` → `Filesystem.writeFile` vào `Cache` → `Share.share({ files: [uri] })`; fallback `navigator.share` nếu có.
- **Back:** `@capacitor/app` `backButton` → `navigation.back()`.
- **Keyboard:** không dùng plugin bàn phím; bottom sheet tự nằm trong phần nhìn thấy phía trên bàn phím theo `visualViewport` (§6.8).
- **Safe area:** CSS `env(safe-area-inset-*)`; status bar style theo theme **của app**, không theo thiết bị (2026-12-24): `setSystemBarsStyle` — theme `system` → `Default`, tối → `Dark`, sáng → `Light` (best-effort). Trên iOS chỉ đổi màu chữ status bar là chưa đủ (máy tối + app sáng vẫn có dải mờ xám, bàn phím tối, vùng đen sau bàn phím), nên plugin nội bộ `AppAppearance` (`ios/App/App/CapacitorView.swift`) đặt `overrideUserInterfaceStyle` cho view controller và window theo theme app; `system` gỡ override để `prefers-color-scheme` lại theo thiết bị. Android không đổi.
- **Splash (một màn hình mở app, owner 2026-12-24):** từ lúc chạm icon tới màn hình đầu tiên chỉ có một bức tranh, **luôn theo màu icon app** (owner: “dùng màu icon app”), giống nhau ở mọi skin, máy sáng hay tối, theme app sáng hay tối; không có biến thể tối và không nhớ theme lần trước. Nền là giấy kem của icon `#f7ebd2`; giữa màn hình là hình vẽ của `public/icon/icon.svg` ở cỡ 128 **bỏ ô vuông và khung đen** (nền chính là ô của icon), dời vào giữa; không có chữ. Ba chỗ vẽ giống nhau: `LaunchScreen.storyboard` (`LaunchMark`, `LaunchPaper`), splash Android (`drawable/launch_icon.xml`, trong vùng tròn 192dp; `values/colors.xml`) và `#launch` trong `index.html` (SVG inline, có ngay ở frame đầu).
  - Native giữ màn của mình tới khi trang đã load và vẽ: iOS phủ view của storyboard lên WebView, Android giữ splash, cả hai tối đa 10 s; plugin `AppAppearance.whenUncovered` báo lúc đã gỡ.
  - `#launch` mờ đi (0,2 s) khi màn đầu tiên đã có nội dung, tức là mọi lần đọc storage lúc mở đã xong (`app/launch-screen.ts`, không phải hẹn giờ cố định), rồi bị xoá khỏi trang; không hiện lại khi chuyển màn hay quay lại từ nền. Không thêm thời gian chờ tối thiểu.
  - Thanh tiến trình mảnh (xanh của icon trên rãnh nhạt) chỉ hiện sau 300 ms. Giảm chuyển động: màn mở app không mờ dần, thanh hiện ngay sau mốc đó và đứng yên. Trình đọc màn hình: đọc “Đang mở RiffEcho…” một lần, `#root` bị `inert` cho tới khi màn mở app đi.
  - Icon thanh hệ thống **tối** suốt lúc màn mở app còn đó, máy sáng hay tối (`SystemBars.style: 'LIGHT'`, `UIStatusBarStyle`, theme splash Android); khi nó bắt đầu đi thì áp kiểu thanh theo theme app.
  - Bậc giới hạn: native 10 s → web thôi hỏi native 11 s → web gỡ màn mở app 12 s (hiện màn của app) → script của app không chạy được thì `index.html` tự gỡ sau 15 s và, nếu trang trống, hiện “RiffEcho gặp lỗi. Hãy đóng hẳn app rồi mở lại.”. React lỗi (lúc mở hay sau đó) hiện cùng câu này.
  - iOS **cache launch screen** cho tới khi gỡ app: đổi hình thì phải cài lại (không chỉ cài đè) mới thấy.
- **Theme boot:** đọc theme từ IDB trước render (hoặc inline script đọc localStorage mirror) để tránh flash; mirror theme vào `localStorage` như extension.
- **Clipboard:** `navigator.clipboard.readText()` trong gesture; fallback plugin nếu WebView chặn.
- **External link:** mở YouTube bằng `window.open(url, '_system')` hoặc `Browser` plugin nếu cần.
- **Network:** `navigator.onLine` + lỗi fetch; banner offline.
- **Orientation:** cho phép xoay; player 16:9; fullscreen stage của app (không dùng fullscreen native của IFrame; `fs: 0`).
- **Notifications/background audio (mobile-only opt-in, owner 2026-12-16):** `Settings.backgroundAudio` mặc định tắt, toggle **Phát nền ở Xem** ở Cài đặt → Chung. Khi bật, chỉ ở **Xem** và khi YouTube player đang PLAYING (1) hoặc BUFFERING (3), video tiếp tục phát khi app xuống nền/khoá máy; thiếu một điều kiện (Luyện/Nghe chép, pause/end/cued/unstarted, tắt toggle) thì vẫn xử lý như ticket #167: pause video, dừng pass dictation, flush save. Rời Player hoặc tắt toggle dừng native session; đổi video trong Player (tự chuyển, thanh, sheet) giữ nguyên session đang chạy (mục khoá máy dưới đây); quay lại foreground không tự play/resume (chỉ đọc lại state player để đồng bộ). Poll Xem vẫn 0 tick khi background; buffering giữ nguyên một session, không stop/start. Không có đường mạng/audio rời máy; không lưu audio/transcript.
  - **Android WebView giữ page visible khi phát nền:** khi service active, `BackgroundAudioWebView` (subclass `CapacitorWebView`, được `MainActivity.load()` thay vào trước khi Bridge tạo) ánh xạ window-visibility ẩn thành `VISIBLE`, nên Chromium và YouTube IFrame không nhận `visibilitychange` và không pause `<video>`; khi service dừng nó áp lại visibility thật (kể cả lúc app đang nền), và nếu service bật lại lúc app đã nền thì áp `VISIBLE` trở lại. Poll Xem vẫn dừng khi app nền nhờ `appStateChange` của Capacitor (vì page không còn `document.hidden`). Nếu WebView vẫn bị ẩn trong một chuyển cảnh (race trước khi service active, iOS/WebView khác), hook vẫn có fallback: nhận `visibilitychange` ẩn (capture) từ PLAYING/BUFFERING, giữ nguyên native session và gọi lại `play()` **đúng một lần** cho mỗi lần chuyển nền (cửa sổ chờ 1,5s; resume không lên PLAYING/BUFFERING trong 2s thì dừng session; pause sau đó trong nền là dừng thật); handler background của Player bỏ qua pause khi resume đang chờ; **Dừng** trên notification huỷ resume đang chờ; `appStateChange`/`onStop` + timer 250ms là fallback nếu state event bị lỡ.
  - **iOS:** plugin local `mobile/plugins/background-audio` bật `AVAudioSession` `.playback` + active khi session Xem chạy, lưu category/mode/options cũ và khôi phục khi stop; `Info.plist` khai báo `UIBackgroundModes: audio` (feature opt-in, không tự bật âm thanh). Không cần runtime notification permission.
  - **Android:** cùng plugin chạy foreground service `mediaPlayback` (khai báo + merge quyền `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `POST_NOTIFICATIONS`, `WAKE_LOCK`) với ongoing notification (tiêu đề video, “Đang phát trong nền”, action **Mở ứng dụng** + **Dừng**, tap notification mở app), partial wake lock giữ khi khoá máy, `stopWithTask` dọn khi gạt app. **Dừng** dừng service, broadcast `stopRequested` → JS pause adapter; service báo active/inactive qua listener tĩnh để `BackgroundAudioWebView` áp lại visibility và Chromium tự pause. Toggle bật lần đầu xin `POST_NOTIFICATIONS` (Android 13+); từ chối không chặn phát, chỉ có thể ẩn notification. Notification hiện trong lúc bật toggle + Xem đang phát kể cả foreground (yêu cầu foreground service) và mất khi pause/end/rời Player/đổi mode/tắt toggle/app bị gạt.
  - Manifest app cuối cùng thêm các quyền trên từ plugin (không xin thừa); plugin đăng ký qua `cap sync` như `article-browser`. **Manual QA còn mở trên máy thật:** hành vi YouTube IFrame thật khi background/khoá máy trên thiết bị thật (emulator bị YouTube từ chối embed error 152 nên không phát được video); emulator đã xác nhận với `<video>` local + iframe cross-origin rằng khi service active, Home/khoá màn hình giữ `document.visibilityState = 'visible'`, video (cả trong iframe) tiếp tục chạy, audio `state:started`, notification **Dừng** dừng service + pause video + trả page về hidden, còn khi service không active thì Home vẫn ẩn/pause như cũ. Bản 1.6.4 (JS hidden-pause resume) vẫn bị owner báo tắt tiếng khi rời app trên Android, nên 1.6.5 chuyển sang native keep-visible.

- **Khoá máy khi chuyển video và hẹn giờ (#257, owner 2026-12-24; chỉ khi bật Phát nền ở Xem):**
  - **Giữ phiên:** phiên nền không dừng trong lúc video kế đang được chọn, đang nạp và chưa phát, và trong lúc một lượt đổi video do người học bấm (thanh hoặc sheet) còn đang tải. Kết thúc khi không còn gì để phát, khi **Huỷ**, **Dừng**, hết giờ hẹn hoặc lỗi. Trong khoảng đó app xin thêm thời gian nền (iOS `beginBackgroundTask`; Android đã có wake lock của service). Không xin quyền mới.
  - **Không đếm ngược khi không ai thấy màn hình** (khoá máy, app ở nền): đổi thẳng. Khoá máy lúc đang đếm thì đổi ngay. Trên Android “không thấy” gồm cả lúc Activity đã stop (page vẫn visible vì service); trên iOS chỉ tính khi page ẩn, kéo Control Center không tính.
  - **Chỗ đang học khi khoá máy:** đang phát nền ở Xem thì câu đã tới được lưu nhiều nhất mỗi 5 s, và ngay khi dừng, khi hết giờ hẹn, khi bấm **Dừng** và trước khi đổi video; không vẽ lại hay cuộn danh sách; đồng hồ quảng cáo không tính; video đổi lúc khoá máy giữ chỗ của chính nó. Luyện và Nghe chép giữ luật riêng. Tắt Phát nền thì không lưu gì ở nền.
  - **Thông báo Android:** đổi tên theo video mới. **Dừng** dừng phát, huỷ tự chuyển, huỷ lượt đổi đang tải và video kế đang nạp; hàng chờ giữ nguyên, mở/đóng sheet sau đó không tự chạy.
  - **Máy chặn video kế:** lượt đổi diễn ra lúc app ở nền mà 20 s sau vẫn không phát thì app dừng hẳn video đó, kết thúc phiên nền và khi mở lại app ghi “Điện thoại đã chặn phát video tiếp khi khoá màn hình. Bấm phát để xem tiếp.” Video còn đang buffering thì chờ thêm một lượt 20 s rồi mới ghi “Chưa tải được video tiếp theo.”
  - **Hẹn giờ trên đồng hồ native:** ngoài timer của web, plugin `background-audio` giữ mốc giờ (`setDeadline`/`clearDeadline`, event `deadline`). Đến giờ nó gọi web làm như thường (chờ hết câu, tối đa 15 s); 20 s sau mà web không trả lời và app không ở trước mặt thì native tự dừng (iOS `pauseAllMediaPlayback` rồi trả audio session; Android dừng service để page về hidden). Mốc giờ rơi trong 1,5 s đầu sau khi khoá máy không bị lượt tự `play()` lại của hidden-pause phá.
  - **Chưa kiểm trên máy thật (không khẳng định là chạy được):** YouTube IFrame có tự phát video kế khi khoá máy hay không (iOS và Android); phiên nền có sống qua khoảng lặng giữa hai video qua ít nhất 3 video; thông báo Android đổi tên và nút **Dừng** giữa lúc đổi video; đồng hồ native đúng giờ khi máy khoá lâu (Android `Handler` đứng khi CPU ngủ sâu, đang dựa vào wake lock); đường dự phòng 20 s của native có thật sự làm video im khi web ngủ (Android dựa vào việc WebView pause khi page hidden).
  - **Chính sách YouTube (đọc 2026-12-24; việc còn mở trước mọi bản lên store, không phải ý kiến pháp lý):** [Developer Policies](https://developers.google.com/youtube/terms/developer-policies) III.I.9 cấm tính năng phát nội dung từ “background player” (nội dung không hiển thị trên màn hình người dùng đang xem); [Required Minimum Functionality](https://developers.google.com/youtube/terms/required-minimum-functionality) cấm mọi lớp phủ che bất kỳ phần nào của player (đụng tới thẻ đếm ngược và phụ đề trong video) và chỉ cho tự phát khi player đang hiển thị, mỗi lúc một player. Hai trang không nhắc playlist, hàng chờ hay tự chuyển video. Vì vậy **Phát nền ở Xem** (kèm phần khoá máy này), thẻ đếm ngược và phụ đề trong video cần owner quyết định trước khi đưa app lên App Store / Google Play.

### 8.9. Native notes

**Android:**

- `minSdk 26`, `compileSdk 37`, `targetSdk` theo Capacitor 9.
- Permissions: `INTERNET`, `RECORD_AUDIO` (merge từ plugin nhận dạng), `MODIFY_AUDIO_SETTINGS` (manifest app), và từ plugin background-audio: `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `POST_NOTIFICATIONS`, `WAKE_LOCK`; không xin quyền thừa. (`POST_NOTIFICATIONS` chỉ hỏi khi bật **Phát nền ở Xem**.)
- `android:allowBackup="false"` hoặc backup rules loại trừ secure storage.
- `usesCleartextTraffic=false` (trừ dev localhost).
- `configChanges` cho rotation/keyboard để WebView không recreate.
- Back button qua `@capacitor/app`; không dùng gesture riêng.
- OS SpeechRecognizer cần model `en-US`; nếu máy chưa có, hiện trạng thái và hướng dẫn.
- Splash + adaptive icon; không dùng icon YouTube.

**iOS:**

- iOS 16+; Swift Package Manager hoặc CocoaPods theo template Capacitor 9.
- `Info.plist`: `NSMicrophoneUsageDescription`, `NSSpeechRecognitionUsageDescription`, `UIBackgroundModes: audio` (chỉ active `AVAudioSession` `.playback` qua plugin `background-audio` khi bật **Phát nền ở Xem** và Xem đang phát; mặc định tắt).
- Safe area: notch/Dynamic Island; bottom home indicator.
- WKWebView: test `capacitor://localhost` với IFrame API; `iosScheme` không thể là http/https, nên fallback là `server.url` local https (dev-only) hoặc chấp nhận giới hạn.
- MediaRecorder MIME: `audio/mp4` fallback.
- Share sheet qua `@capacitor/share`.
- Không dùng `UIWebView`; WKWebView only.

## 9. Hợp đồng lỗi

Mọi adapter trả union rõ ràng, không throw string:

```ts
type PlayerError = 'embed-blocked' | 'not-found' | 'invalid-id' | 'html5' | 'unknown';
type SpeechError = 'permission' | 'unsupported' | 'model-missing' | 'network' | 'aborted';
type StorageError = 'quota' | 'invalid' | 'unavailable';
```

- UI map lỗi → copy tiếng Việt + hành động.
- Không hiện stack trace.
- Log dev chỉ trong `import.meta.env.DEV`; redact key/URL có token.
- Caption lỗi không xoá cache cũ; chỉ đánh dấu stale.
- AI lỗi không tự retry quá 1 lần; hiện nút **Thử lại**.

## 10. Phi chức năng

### Hiệu năng

- App khởi động < 2s trên máy Android tầm trung (không tính video).
- Bundle initial < 450KB gzip; lazy-load Journey/game/lookup.
- Poll player 10Hz khi active, 0 khi pause/background (kể cả lúc phát nền opt-in — native session giữ audio, poll Xem dừng khi `document.hidden`).
- Scroll transcript: danh sách > 80 câu virtualize hàng bằng `@tanstack/react-virtual` (`SentenceList` và `XemTranscript`, dùng chung hook với extension #276, 2027-01-02); hàng active được ghim mounted để tự cuộn vẫn tìm thấy; ≤ 80 câu giữ DOM đầy đủ với `content-visibility: auto` cho hàng ngoài khung nhìn; không render 1000 row cùng lúc.
- Player (2026-12-24): hàng danh sách câu và transcript Xem ngoài khung nhìn dùng `content-visibility: auto` (trừ hàng đang chọn, để không cắt bóng); từ #276 (2027-01-02) danh sách Xem tách thành `XemTranscript`; `SentenceList` được memo nên gõ đáp án không render lại danh sách; waveform và đồng hồ ghi âm nằm ngoài React state của màn nên khi ghi không render lại Player.
- Ghi settings debounce 300ms; progress 1s; flush khi background.

### Accessibility

- Touch target ≥ 44×44pt.
- Label cho icon button; `aria-live` cho diff/reward.
- Focus visible; hỗ trợ screen reader cho transcript/HUD.
- Reduced motion: tắt animation game.
- Contrast theo WCAG AA; không chỉ dùng màu cho đúng/sai (có icon/text).
- Font scale: layout không vỡ ở 130%; ghi chú test 200% ở P4.

### Bảo mật / riêng tư

- Không analytics, không crash reporting mặc định.
- API key: Keychain/Keystore; không log; không sync.
- Android `allowBackup=false` hoặc backup rules loại trừ secure prefs.
- Chỉ HTTPS; không cleartext (trừ dev localhost).
- Micro disclosure trước lần ghi đầu.
- Không lưu audio/transcript STT/chat/lookup.
- Caption request không kèm cookie/account.
- Privacy policy + Data safety cho store.

### Store / ToS

- Dùng IFrame Player chính thức; không chặn ad; không tải stream; không phát nền trừ tùy chọn opt-in **Phát nền ở Xem** (§8.8).
- Không dùng logo/thương hiệu YouTube gây nhầm lẫn.
- App name/icon riêng; mô tả “học tiếng Anh với video YouTube”.
- Chuẩn bị privacy manifest iOS, microphone/speech usage descriptions.

## 11. Testing

### Unit (Vitest, mobile)

- `platform/http`: Response shim, timeout, abort, proxy mapping.
- `platform/captions`: cache hit/miss, retry, error mapping, VI align.
- `platform/storage`: IDB area fake, quota, secure key routing.
- `platform/player`: loop driver với fake clock/player; ad heuristic; background.
- `platform/speech`: engine availability, partial/final, error mapping, Gemini token.
- `state`: resume, mode switch, counted set.
- `settings`: mapping extension-only fields, `on-device` fallback.
- `share`: canvas → file path.

`lib/` tests giữ nguyên 74 file; chạy trong CI mobile với alias `@riff/lib`.

### Component / integration

- Testing Library + jsdom cho Home, DictationCard, PracticeCard, Settings.
- Mock platform adapters; không mock `lib/`.
- iOS simulator smoke thủ công (P0–P1); XCUITest chỉ ở P4.
- Maestro (Android) smoke sau, khi Android build chạy lại:
  1. Launch → Home.
  2. Dán URL mẫu → Player.
  3. Xem → tap row seek.
  4. Nghe chép → nhập → Kiểm tra → diff.
  5. Settings → đổi theme → restart → giữ theme.

### Manual device matrix

| Loại | Thiết bị/OS |
|---|---|
| iOS chính (P0–P3) | iPhone 18 Pro simulator, iOS 27.2; iOS 16/18/26 khi có máy |
| Android thấp (sau) | Android 10, 3GB RAM |
| Android chính (sau) | Android 13/15 |
| Android mới (sau) | Android 16 |
| Tablet (sau) | Android tablet, iPad (layout) |

### Caption sample (P0)

20 video, tối thiểu:

- 5 manual EN captions.
- 5 ASR EN.
- 2 có track VI native.
- 2 chỉ có `tlang` (không VI native).
- 2 có nhạc/`[music]`.
- 1 video dài > 1h.
- 1 Shorts.
- 1 age-restricted (kỳ vọng fail).
- 1 live (kỳ vọng fail).
- 1 không có caption (kỳ vọng fail).

Đo: success rate, latency p50/p95, lỗi theo reason.

### Loop test

- 10 đoạn 4–12s, mỗi đoạn 5 lần.
- Đo drift = `actualStop - expectedEnd`; median/p95.
- Test ở 0.75x/1x/1.25x.
- Test khi có ad, khi xoay màn hình, khi background.

## 12. Phases và tiêu chí nghiệm thu

### P0 — Spike (2–3 ngày)

Deliverable:

- `mobile/` scaffold Capacitor 9 + React + Vite + Tailwind.
- iOS simulator build chạy trên iPhone 18 Pro (iOS 27.2); Android debug APK để sau.
- IFrame player mount/play/seek/pause.
- `nativeFetch` + `fetchAndroidTranscript` cho 20 video mẫu.
- `StorageAreaLike` IndexedDB + `createRiffStorage`.
- Loop driver trên player thật.
- Ghi lại kết quả vào spec/issue.

Go/no-go:

- ≥ 80% video mẫu có caption lấy được (trong nhóm có caption).
- Loop median drift ≤ 250ms, p95 ≤ 500ms.
- IFrame API chạy ổn định trên iOS WKWebView; Android WebView chưa xác nhận.
- Không cần server/CORS workaround ngoài native HTTP.
- **Verdict P0 là iOS-only:** Android WebView gate (origin/caption/loop) chạy lại trước Android release hoặc trước khi tuyên bố parity Android.

Nếu fail caption < 60% hoặc IFrame không chạy: dừng, đánh giá lại (native player/relay) trước khi làm UI.

### P1 — Học cơ bản (1,5–2 tuần)

- Home, paste URL, recents, resume.
- Player shell, Xem, transcript, seek, auto-scroll, overlay EN (VI khi dịch bật ở P3).
- Nghe chép đầy đủ + diff + summary + lưu session.
- Settings 5 tab shell + core hoạt động + đủ 5 skin mirror extension (token oklch, Inter/Bangers + Nunito preset phụ đề, `.dark` + `[data-theme-style]`; chốt 2026-12-13, thay kế hoạch cũ Sổ tay/Comic ở P1).
- Progress/storage + xoá video.
- Error states caption.

Exit:

- Dán URL → Xem/Nghe chép hoạt động trên iOS simulator; Android sau.
- Kill app → mở lại resume đúng câu/mode.
- Không có `chrome.*` trong bundle mobile.
- Không crash khi xoay/background/mất mạng.

**Kết quả P1 (2026-12-13, iPhone 18 Pro simulator):** đủ 6 ticket (#162 origin loopback, #163 shell/Home/resume, #164 Xem, #165 Nghe chép, #166 Settings/5 skin, #167 resilience). Paste URL → Xem (highlight/auto-scroll/overlay EN/tap-seek) và Nghe chép (nút nghe tay lần đầu, diff, summary, lưu session) chạy; kill/mở lại resume đúng câu + mode từ storage. Theme/layout/copy/icon mirror extension (xem nguyên tắc parity §4.11). Mất mạng (tắt Wi-Fi máy chủ): player lỗi inline + **Thử lại**, không treo; mount có timeout 15s. Background: `@capacitor/app` `appStateChange` pause video + dừng vòng nghe chép + flush session trước khi WebView bị treo — verify trên simulator bằng cách mở Safari đè lên app (app xuống nền thật): frame + câu đang phát đứng nguyên (4:19) khi quay lại foreground và 5 giây sau đó, không tự phát lại. Xoay máy: verify trực quan ngang/dọc trên simulator — không crash, video phát liền mạch qua lúc xoay (câu 3:40 → 4:02), layout landscape co đúng. Chưa đạt các mục P2+ (Luyện/ghi âm, dịch, tra từ, game HUD) như kế hoạch phase.

### P2 — Luyện (1,5–2 tuần)

- Recorder + waveform + playback.
- OS STT + Gemini Live + Máy nghe.
- Kiểm tra + diff + game HUD.
- Manual A/B.
- Permission flow + fallback.

Exit:

- Ghi → nghe lại → transcript → Kiểm tra trên iOS simulator; Android 10/13/15 sau.
- Pause video trước khi ghi.
- Từ chối mic vẫn dùng được phần nghe mẫu.
- Game commit đúng một lần/video+câu/phiên.

**Kết quả P2 (2026-12-13, iPhone 17/18 Pro simulator iOS 27.2):** đủ 6 ticket (#170 spike recorder/STT, #171 recorder engine, #172 Luyện + Máy nghe OS + Kiểm tra, #173 Gemini Live + tab Nói (nay là Luyện tập), #174 game HUD tối thiểu, #175 Manual A/B) cộng một vòng review bố cục theo yêu cầu chủ sản phẩm (bỏ dòng hint tĩnh ở Xem/Nghe chép/Luyện, card Nghe chép một hàng header, nút **Tập trung** thay nút thu gọn — ẩn hàng tab mode + thanh điều hướng dưới, danh sách câu là vùng cuộn chính; bỏ overlay phụ đề trong video và tab Phụ đề ở Cài đặt ở §6.3/§6.7). Trên simulator đã chạy thật: ghi take + nghe lại giao diện, Nghe mẫu phát đúng câu/đoạn A–B một lượt, pause video trước khi ghi (code path dùng chung với Kiểm tra), Máy nghe Gemini connect/setup/stream với key thật (#173; panel hiện trạng thái), game HUD commit đúng một lần trong Nghe chép và giữ nguyên qua Home round-trip (#174), Manual A/B end-to-end với TEMP seed transcript rỗng đã gỡ trước commit (#175: đặt A/B → Nghe thử → Luyện → ghi → Kiểm tra tắt `no-target` → Chỉnh A/B). Mobile gate Node 24 xanh: 191 tests + production build; diff P2 (`cb1663a..HEAD`) chỉ đụng `mobile/` + spec này, extension không bị đụng. **Tồn đọng manual QA máy thật (chưa đạt trên simulator, ghi trung thực):** transcript chữ từ giọng nói thật của cả hai engine (OS STT chết init trên simulator `KLSRERRORDOMAIN_300`, mic simulator câm nên Gemini chỉ tới trạng thái “Đang nghe…”), recorder/OS-STT cùng tranh micro trên máy thật, dedupe chéo Nghe chép ↔ Luyện end-to-end bằng giọng thật, đường từ chối mic trên máy thật, Manual A/B với video thật không có caption, và Android 10/13/15 (chưa làm theo kế hoạch, sau iOS).

### P3 — Đủ chức năng (2 tuần)

- Game đầy đủ: Hành trình, Tàng Kinh Các, Thỉnh Kinh, share.
- Dịch YouTube + AI + cache.
- Lookup + `/btw` + TTS.
- 5 skin hoàn chỉnh.
- Hidden commands.

Exit:

- Parity matrix P3 xanh.
- Share PNG mở được share sheet.
- Không silent AI; mọi request AI có disclosure.
- Game content 3 quyển hiển thị đúng.

**Kết quả exit (2026-12-13, ticket #185):**

- Parity matrix P3 xanh: các hàng Game đầy đủ + Hành trình + Tàng Kinh Các (#178/#179), Dịch YouTube + AI + cache (#181/#182), Lookup + `/btw` + TTS (#183/#184), Share PNG (#180), hidden commands (#179) đều ✅ theo bằng chứng từng ticket; smoke lại ở exit trên simulator: Hành trình hiện Quyển 2 “Hậu Thỉnh Kinh” (9 chặng, boss/portrait gốc, thẻ Tôn Ngộ Không) và sheet chặng mở đúng trang kinh.
- Share PNG mở share sheet thật trên simulator (#180: đủ 3 loại thẻ + chia sẻ theo dòng ngộ); module share không đổi từ #180 tới exit.
- Disclosure audit (#185): rà toàn bộ egress trong `mobile/src` — chat completions chỉ nằm ở dịch/gloss (kênh AI tường minh hoặc Tự động + Ưu tiên AI, lỗi hiện hint, không silent) và `/btw` (cổng `aiBtwEnabled` + probe cấu hình, khoá thì chỉ hiện hint); TTS chỉ khi `aiTtsEnabled` và nhấn loa; token Gemini Live chỉ khi **Ưu tiên AI** bật; catalog model chỉ tải lười ở lần dùng AI tường minh đầu tiên (OpenCode Go) hoặc khi mở tab AI (probe ở Player/Home chỉ đọc key presence); dictionary chỉ nhận text do người chọn (≤500 ký tự). Không có điểm gọi AI/ngoài nào khác. **Cập nhật #209 (2026-12-13):** thêm một đường text do người dùng chủ động kích hoạt — từ khoá ở ô tìm kiếm trên Home mobile gửi tới `youtube.com` (InnerTube search qua native HTTP) khi bấm Tìm; kết quả chỉ ở memory, không lưu. Ngoài các đường trên, không có egress nào khác. **Cập nhật 2026-12-24 (#252):** cùng đường tìm YouTube đó nay gửi thêm, chỉ khi người học chạm: từ khoá khi chọn tab **Playlist**, và id playlist (kèm token trang kế) khi mở một playlist hay dán link playlist. **Cập nhật 2026-12-30:** kiểm tra Usage OpenCode Go (parity extension, §6.7 mục 5) gửi chính key OpenCode Go đã lưu tới `opencode.ai/inference/go/v1/usage` khi mở tab AI (provider OpenCode Go, đã lưu key) hoặc bấm **Kiểm tra key**; không gửi văn bản học, audio hay transcript, không lưu số liệu usage; Gemini/manual/chưa có key/tab AI đóng không phát sinh request. **Cập nhật 2027-01-01 (TinyASR):** thêm một đường tải dữ liệu tĩnh do người học chủ động bật/bấm — hai file model TinyASR (~35 MB) từ `raw.githubusercontent.com` (GitHub raw); không gửi audio, transcript hay văn bản học; model lưu IndexedDB trên máy và xoá được trong Cài đặt → Luyện tập; nhận dạng sau đó chạy hoàn toàn trên máy bằng WASM đi kèm app, không phát sinh request mạng lúc ghi. **Cùng ngày (`/btw` voice):** nút mic trong sheet Hỏi AI dùng đúng engine Máy nghe đã chọn; với engine on-device/TinyASR audio ở lại máy, chỉ khi bật **Ưu tiên AI** + có key Gemini mới stream audio tới Gemini Live như Luyện; chữ chỉ vào draft, không tự gửi, huỷ khi đóng/ẩn/New chat/đổi engine, không lưu audio/transcript. **Cập nhật 2027-01-01 (Kitten TTS):** thêm đường tải dữ liệu tĩnh do người học chủ động bấm — bảy file model Kitten TTS (~29 MB) từ `huggingface.co/KittenML/kitten-tts-2-nano` pin commit; không gửi audio/văn bản học; model lưu IndexedDB `riffecho-kitten-tts`, xoá được; tổng hợp phát âm chạy hoàn toàn trên máy, không phát sinh request mạng (kể cả khi Google TTS tắt thì tuyệt đối không có request TTS nào).
- Extension chỉ bị đụng ở dùng chung đã thống nhất: `lib/lookup.ts` thêm `fetchImpl` tuỳ chọn (#183, mặc định `fetch` — hành vi extension không đổi) và `components/PreferenceToggle` thêm `className` tuỳ chọn (#184). Full lane ở exit: root compile + 75 files/1445 tests xanh; mobile 43 files/363 tests + build xanh.
- Tồn đọng trung thực, chờ máy thật/P4: transcript OS STT và Gemini Live với giọng thật (simulator không khởi tạo được OS STT, mic mock câm); nghe được thật phát âm OS/Gemini TTS; dedupe game liên-mod end-to-end; hiển thị trực quan video có track VI native; Android và store (P4).

### P4 — Store (1–2 tuần)

**Chuẩn bị Android (2026-12-13):** platform đã thêm bằng `cap add android`; embedded loopback server Android mirror iOS (`LocalServer.java` bind 127.0.0.1:51823 phục vụ `assets/public`, SPA fallback + cache policy như Swift; `network_security_config.xml` chỉ mở cleartext cho 127.0.0.1) để `server.url` dùng chung một origin với iOS. Icon app iOS + Android sinh từ master `public/icon/icon.svg` qua các nguồn trong `mobile/assets/` bằng `@capacitor/assets` (foreground Android thu 75% vào safe-zone của adaptive icon; nền `#F7EBD2`); splash không còn sinh bằng `@capacitor/assets` (2026-12-24: asset vẽ tay, xem §8.8; chạy lại công cụ đó phải bỏ phần splash). Build Android cần **JDK 21** (`JAVA_HOME` trỏ openjdk@21 — toolchain của Capacitor yêu cầu đúng 21) + `sdk.dir` trong `local.properties` (không commit). Smoke trên emulator Android 15 arm64 (API 35): Home render đúng, mở video chạy Player + captions + highlight, không lỗi 153. Manifest đã merge tự động mang `RECORD_AUDIO` từ plugin `@capgo/capacitor-speech-recognition` (dependency P2 có từ trước) — giữ chủ đích cho ticket ghi âm Android kế tiếp, ghi nhận ở đây để quyền mic không vào bằng đường vòng. **Check sâu Android (2026-12-13):** khai báo thêm `MODIFY_AUDIO_SETTINGS` trong manifest app — `BridgeWebChromeClient` của Capacitor xin cả hai quyền cho mỗi `getUserMedia` và chỉ grant khi CẢ HAI granted, thiếu một quyền là ghi âm bị deny vĩnh viễn dù `RECORD_AUDIO` đã cấp (đã verify trên emulator: primer → dialog hệ thống → ghi âm chạy, dừng lưu take, Máy nghe lỗi graceful khi recognizer unavailable). Hệ quả: manifest app cuối cùng có `INTERNET` + `RECORD_AUDIO` (merge từ plugin) + `MODIFY_AUDIO_SETTINGS` (khai báo tay); không thêm quyền thừa nào khác. Máy nghe on-device trên emulator báo `CLIENT` vì thiếu gói offline English (US) của Google SpeechRecognizer — cần kiểm chứng máy thật; ghi âm/MediaRecorder không phụ thuộc gói này. `android:allowBackup="true"` là mặc định template: siết lại (`false`/`dataExtractionRules`) ở ticket release cùng signing. Còn lại của P4 (Luyện/ghi âm/STT trên Android WebView, release/AAB/signing, store) làm tiếp theo ticket riêng.

**Deep-check Android vòng 2 (2026-12-13, emulator Pixel 9/Android 15):** đã chạy thật end-to-end các luồng: Home + recents giữ qua reinstall và force-stop; Xem (captions, highlight, tự cuộn, tap-dòng seek, dịch VI qua AI); Nghe chép (phát một lượt theo thao tác, gõ đáp án, Kiểm tra với diff, game cộng XP/mở ngộ); Luyện ghi âm (primer → cấp quyền → timer/waveform → dừng lưu take; Kiểm tra tắt đúng khi transcript rỗng/lỗi, Máy nghe lỗi graceful); Hành trình (thẻ Đại đồ đệ, sheet chặng gồm boss + ngộ mới→cũ, danh sách đồng hành khóa đúng); Tàng Kinh Các (quyển khóa không lộ text, kệ trang khóa, tab Ngộ phân biệt dòng đã mở/chưa mở); Share PNG 1080×1350 ra Android share sheet; tra từ ở Home (`dictionaryapi.dev` + nghĩa VI qua AI, nút loa không crash); Cài đặt đủ 4 tab render trên Android (Dịch, Nói với quyền micro đã cấp và Máy nghe on-device mặc định, AI với OpenCode Go/Gemini đã lưu key trong Keystore — không đụng vào key đã lưu khi kiểm tra). Vòng bố cục theo phản hồi chủ app cùng ngày: nút Nghe câu/Phát lại cùng hàng Thử lại và chia đều như hàng Câu trước/Câu sau/Bỏ qua ở cả extension lẫn mobile (PR #195/#196), thanh tiến độ không dính vào video ở Focus mode và margin tiến độ → HUD → card đồng nhất 8px, bỏ hẳn thu gọn video ở Focus (PR #197). **Còn manual QA máy thật:** transcript từ giọng nói thật của Máy nghe on-device (emulator thiếu gói offline English (US) nên lỗi `CLIENT` graceful) và Gemini Live khi bật Ưu tiên AI (cần nói thật với key Gemini), reader trang kinh đã mở (profile kiểm tra chưa hạ boss chặng 1), dedupe game liên-mode end-to-end bằng giọng thật, nghe được phát âm trên máy thật, và ma trận máy thật/Android 10/13 khác.

**CI (2026-12-13; bỏ iOS simulator 2026-12-15):** `.github/workflows/ci.yml` chạy kiểm tra extension/mobile/Android trên mỗi PR + push `main` (ticket 1, không secret). `.github/workflows/release.yml` chạy 2 track độc lập (version extension và mobile cố ý không đồng bộ nhịp): tag `v*` khớp version extension trong `package.json` ở root chỉ phát hành zip extension; tag `mobile-v*` khớp version trong `mobile/package.json` chỉ phát hành APK Android debug-signed cài được ngay, tên file mang tag mobile để khớp version nội bộ của app — mỗi track một GitHub Release riêng ("RiffEcho Extension v…" / "RiffEcho Mobile …"); chạy tay bằng `workflow_dispatch` build mọi artifact không phát hành (ticket 2, tách track 2026-12-13; bỏ artifact iOS simulator khỏi CI/CD 2026-12-15). Ký store + upload TestFlight/Play internal là ticket 3, chờ tài khoản Apple/Google.

- iOS archive, signing, TestFlight (trước).
- Android release build/AAB, signing, versionCode (sau).
- Accessibility pass, font scale, reduced motion.
- Performance pass, bundle splitting.
- Privacy policy, store listing, screenshots.
- Device matrix.

Exit:

- iOS TestFlight trước; AAB cài qua internal testing sau.
- Không crash trong 30 phút smoke.
- Không network ngoài YouTube/dictionary/AI.
- Store checklist đầy đủ.

## 13. Rủi ro

| Rủi ro | Mức | Dấu hiệu | Giảm |
|---|---|---|---|
| Caption InnerTube fail/403/PoT | Cao | success < 80% | P0 sớm; cache; manual A/B; cập nhật ANDROID client; chấp nhận best-effort |
| IFrame API không chạy trong WebView/origin | Cao | player không load | P0 test iOS trước (`capacitor://localhost`, fallback scheme/local https); Android sau; `origin`/scheme; fallback iframe thuần |
| Loop drift/ads | Trung bình | drift > 500ms | rAF + poll 10Hz; safety; resync; không hứa gapless |
| Fullscreen không có phụ đề | Thấp | user phàn nàn/chờ overlay như kỳ vọng cũ | Đã xử lý 2026-12-15: app fullscreen stage giữ overlay (§6.3/§8.2); nút fullscreen native của YouTube tắt (`fs: 0`) |
| OS STT + recorder tranh mic | Trung bình | STT câm/lỗi | P2 spike; Gemini Live một stream; fallback tự đánh giá |
| Gemini Live WebSocket trong WebView | Trung bình | connect fail | P2 test; OS mặc định; báo lỗi rõ |
| iOS WKWebView audio/MediaRecorder | Trung bình | không ghi được | P2 test sớm trên iOS; MIME fallback; plugin native nếu cần |
| Port UI drift | Trung bình | component lệch | manifest + check script; chỉ port file cần |
| Bundle/game art nặng | Thấp | startup chậm | lazy route; code split; đo |
| Store reject (YouTube/ToS) | Trung bình | review hỏi | IFrame chính thức; không ad-block/download; privacy rõ |
| Reuse `lib/` kéo Chrome | Thấp | build lỗi | import rule + check script; `lib/` purity |
| Age-restricted captions | Thấp | fail | chấp nhận; copy rõ |

## 14. Quyết định mở

1. **Tên app + bundle id** (`com.riffecho.app`?) và người sở hữu domain.
2. **Share-target/deep link** (nhận link YouTube từ app khác) có vào v1 không? Đề xuất P4.
3. **5 skin ngay P1** hay chỉ Sổ tay + Comic rồi P3? — **Đã chốt 2026-12-13: đủ 5 skin ngay P1**, mirror nguyên văn hệ theme của extension (token, font, cấu trúc theo `[data-theme-style]`). Lý do: style/theme mobile phải giống extension; token block dùng chung gần như nguyên văn nên chi phí thêm 3 skin là nhỏ.
4. **Game HUD ở P2, game đầy đủ P3** — giữ hay đẩy game đầy đủ sớm hơn?
5. **Android**: chạy lại P0 bench/loop trên Android khi máy dev đủ khoẻ; trước Android release. (2026-12-13: iOS simulator là platform test chính.)
6. **Node 24**: nâng toolchain mobile bằng nvm hay hạ Capacitor 8? Đề xuất Node 24.
7. **Caption fallback dài hạn**: chấp nhận manual A/B, hay cho phép relay tùy chọn sau này? Đề xuất không relay.
8. **Tablet layout**: single column max-width hay hai cột ở P4? Đề xuất single column trước.

## 15. Definition of Done

Một bản mobile được coi là “xong v1” khi:

- [ ] Dán URL → học được cả 3 mode trên iOS simulator; Android sau.
- [ ] Caption success ≥ 80% nhóm video có caption; lỗi có copy + đường lùi.
- [ ] Nghe chép diff đúng; summary đúng; resume sau kill.
- [ ] Luyện ghi/nghe/STT/check đúng; pause trước ghi; không lưu audio.
- [ ] Game 3 quyển, HUD, Hành trình, Tàng Kinh Các, share hoạt động.
- [ ] Dịch YouTube + AI đúng nguồn; không silent AI.
- [ ] Lookup + `/btw` hoạt động (kể cả nhập câu hỏi bằng giọng nói qua engine Máy nghe, không lưu audio/transcript/chat/lookup).
- [ ] Settings 4 tab (Chung, Hiển thị gồm Dịch + Phụ đề với placement Trong video/Dưới video, Luyện tập, AI); 5 skin; theme đúng sau restart.
- [ ] Không có `chrome.*` trong bundle; không import extension UI.
- [ ] API key trong secure storage; không log.
- [ ] iOS TestFlight trước; Android AAB sau.
- [ ] Không crash trong smoke 30 phút; xoay/background/mất mạng/mic denied ổn.
- [ ] Privacy policy + store metadata hoàn chỉnh.

## Appendix A — Mapping Settings

| Field | Mobile |
|---|---|
| `theme`, `themeStyle` | Giữ |
| `autoScroll` | Giữ |
| `backgroundAudio` | Mobile-only, mặc định tắt: **Phát nền ở Xem** (§8.8) |
| `autoNext` | Mobile-only, mặc định tắt: **Tự chuyển video** (§6.3) |
| `dictationGame` | Giữ |
| `dictationIgnoreEdgeExtras` | Giữ |
| `practiceMode` | Giữ (mode gần nhất) |
| `translationEnabled` | Giữ |
| `translationSource` | Giữ; `on-device` → `auto` + hint |
| `preferVietnameseCaptions` | Giữ |
| `preferAiOverOnDevice` | Giữ, đổi label thành “Ưu tiên AI trong Tự động” |
| `pageSubtitle` | Bật/tắt phụ đề ở Xem (mặc định bật) |
| `pageSubtitleInVideo` | Chọn vị trí phụ đề ở Xem: `false` (mặc định) = thanh dưới video, `true` = overlay trong video |
| `pageSubtitleStyle` | Style dùng chung cho thanh dưới video và overlay trong video |
| `transcriptStyle` | Kiểu chữ danh sách câu EN/VI (phông, độ đậm, nghiêng, cỡ), dùng chung schema hai nền tảng |
| `lookupEnabled` | Giữ |
| `lookupSelection` | Luôn bật trong app |
| `lookupAutoOpen` | Giữ |
| `lookupDoubleClick` | Ẩn |
| `lookupPage` | Ẩn |
| `panelSurface`, `inPagePanelWidth` | Ẩn |
| `ai*` | Giữ (kể cả `aiLessonProvider`/`aiLessonModel`/`aiLessonEffort` của Mẫu câu) |
| `aiLivePreferAi` | Giữ (OS vs Gemini) |
| `aiLiveProvider` | Ẩn/legacy |
| `defaultRepeats`, `defaultRate`, `gapMode` | Ẩn/legacy |
| `uiLang` | Giữ (vi/en) |

## Appendix B — Storage keys

| Key | Nội dung | TTL/cap |
|---|---|---|
| `index` | `Index` (videos + settings) | — |
| `video:<id>` | `VideoRecord` (EN transcript) | 7 ngày; tổng 100 video, 30 MB (extension: 50, 5 MB) |
| `progress:<id>` | `Progress` | — |
| `ai:key:<provider>` | API key (secure) | — |
| `ai-translation:<id>` | `AiTranslationCache` | 90 ngày, 100 video/10.000 entry |
| `ai-answer:<hash>` | `AiAnswerEntry` | 90 ngày, 2.000 entry |
| `game:dictation` | `DictationGameProfile` | — |
| `game:play` | `DictationGamePlay` | tuần: 7 ngày |
| `lesson:<id>` | Bài học Mẫu câu | 100 video (extension: 50), không hết hạn |
| `mobile:vi:<id>` | VI transcript | 7 ngày |
| `mobile:watch-only` | Video không có câu và chỗ đang xem | 20 video |
| `mobile:playlists` | Playlist đang học (không lưu danh sách video) | 10 playlist |
| `mobile:pins` | Ghim dòng Học (video/playlist id) | 300 video / 10 playlist |
| `mobile:dictation:<id>` | `DictationSession` | LRU 20 |
| `mobile:practice:<id>` | `{ index, updatedAt }` | LRU 20 |
| `mobile:meta` | `{ version, installedAt }` | — |

## Appendix C — P0 checklist

- [ ] Cài Node 24; JDK 21 chỉ cần khi build Android sau; `npx cap doctor`.
- [ ] `npm create vite` mobile; cài Capacitor 9; `cap add ios` (Android sau).
- [ ] iOS simulator app chạy trên iPhone 18 Pro.
- [ ] IFrame API mount + play/seek/pause.
- [ ] `nativeFetch` + caption 20 video; ghi success/latency/reason.
- [ ] IndexedDB area + `createRiffStorage`; đọc/ghi 5MB.
- [ ] Loop 10 đoạn; ghi drift median/p95.
- [ ] Thử ad, xoay, background, tai nghe Bluetooth.
- [ ] Ghi kết quả + quyết định go/no-go vào spec.
