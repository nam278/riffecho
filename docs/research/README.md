---
title: Research
status: current
last_updated: 2027-01-02
---

# Research

Vùng ghi chép và bằng chứng của repo. **Không phải nguồn sự thật.**

## 1. Luật

- **Không trích như canonical.** Muốn chốt thì canonize sang [`../product-truth/`](../product-truth/README.md).
- **Chỉ chứa nội dung không vừa trong issue hoặc code comment:** kết quả spike, điều tra nhiều vòng, bảng số đo, handoff cũ.
- **Mỗi file ghi rõ:** ngày, trạng thái (`draft`, `done`, `superseded`), nguồn hoặc điều kiện đo.
- **Không secret/credential.**
- **Ngoài phạm vi luật tài liệu** trong `docs/documentation/`; metadata ở đây là khuyến nghị, không bắt buộc.
- **Chỉ tạo thư mục con khi có nội dung.**

## 2. Cấu trúc

| Thư mục | Chứa |
| --- | --- |
| `spikes/` | Kết quả spike kỹ thuật, kèm lệnh chạy lại và kết luận |
| `investigations/` | Điều tra sâu một chủ đề, nhiều nguồn |
| `handoffs/` | Bản bàn giao phiên làm việc cũ, giữ để truy nguyên |

## 3. Đã có

- [`spikes/2026-12-01-wxt-tailwind-shadcn.md`](spikes/2026-12-01-wxt-tailwind-shadcn.md) — xác nhận `shadcn init` không nhận WXT; chốt cách dùng manual `components.json` + CLI `add`, Base UI, alias override.
- [`spikes/2026-12-01-caption-acquisition.md`](spikes/2026-12-01-caption-acquisition.md) — GO cho caption pipeline: runtime `pot` + `c=WEB` + srv3, ANDROID 20.x fallback, manual A/B; 6 ASR-only + 8 no-caption + 2 live.
- [`spikes/2026-12-13-riffecho-mobile-p0-spike.md`](spikes/2026-12-13-riffecho-mobile-p0-spike.md) — plan P0 (đã xong trên iOS simulator, Android deferred) cho app mobile Capacitor: shell native, caption qua HTTP native, IndexedDB, IFrame player/loop, bench đủ nhóm video, go/no-go. Kết quả: [`mobile-spike-results.md`](../product-truth/projects/riff/mobile-spike-results.md). Spec [#153](https://github.com/nam278/riffecho/issues/153), tickets [#154](https://github.com/nam278/riffecho/issues/154)–[#160](https://github.com/nam278/riffecho/issues/160).
- [`investigations/2026-12-01-spec-review-similar-apps.md`](investigations/2026-12-01-spec-review-similar-apps.md) — rà soát spec v1: gap trong loop, client/PoT caption, ASR rolling, storage ID, DSP/mic permission, rAF tab ẩn; so sánh 20 app/tool và đề xuất patch.
- [`investigations/2027-01-02-feature-research.md`](investigations/2027-01-02-feature-research.md) — khảo sát đối thủ video/YouTube và AI speaking 2026–2027 (PlayLingo, Language Reactor, Trancy, Lingopie, LingQ, Migaku, FluentU, asbplayer, eJOY, Duolingo, Speak, ELSA…), nguồn chính chủ về Gemini pricing/live/TTS, Chrome sidePanel/offscreen/Web Speech/Translator, Capacitor local notifications, widget/quick actions, Anki FSRS + import text; gap với RiffEcho extension 1.47.0 + mobile 1.13.0; đề xuất P0/P1/P2 (Sổ từ + xuất file, Xếp câu/Cloze, làm sáng từ đích live, Xem tự dừng/ẩn chữ, ôn cách quãng, nhắc local…). Thay bản 2026-12-13.
- [`handoffs/2026-12-01-riff-handoff.md`](handoffs/2026-12-01-riff-handoff.md) — trạng thái trước khi có product code; đã được thay bằng `AGENTS.md` + cây tài liệu này.
