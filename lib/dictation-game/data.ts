/**
 * Tây Du Ký journey data (v1.32, issues #118/#119).
 *
 * Pure data: nine chapters, their bosses, the four companion beats and the
 * minions that fill regular tribulations. The chapter/boss/companion arrays
 * are the Quyển 1 definition: `volume.ts` assembles them into
 * `DICTATION_GAME_VOLUME_1`, and the engine, battle adapter and UI read them
 * only through a volume (v1.34, #140), so adding a volume is a data entry,
 * not a UI fork. Minions and the player are shared by every volume.
 *
 * Names and classic traits come from the public-domain Journey to the West;
 * every line here is original and everyday themed (office, relatives,
 * communication, growing up).
 */

/**
 * Stored-id prefix of a volume: empty for Quyển 1 (the historical ids), `qN-`
 * from Quyển 2 (`dictationGameVolumeIdPrefix`).
 */
export type DictationGameVolumeIdPrefix = '' | `q${number}-`;

/**
 * A ngộ line id, kept in `journey.ngos`: `ngo-1`…`ngo-81` in Quyển 1,
 * `q2-ngo-1`… in later volumes.
 */
export type DictationGameNgoId = `${DictationGameVolumeIdPrefix}ngo-${number}`;

/** A chapter page id: `chapter-1`…`chapter-9`, `q2-chapter-1`… */
export type DictationGameChapterScriptureId =
  `${DictationGameVolumeIdPrefix}chapter-${number}`;

/** A volume's summary page id: `final`, `q2-final`… */
export type DictationGameFinalScriptureId =
  `${DictationGameVolumeIdPrefix}final`;

/**
 * A scripture page id kept in `journey.scriptures`: a chapter page or a
 * volume's summary page. The id names its volume, so `q2-final` is Quyển 2's
 * summary, never Quyển 1's; resolve ids through the volumes
 * (`dictationGameScripturePage`) instead of comparing with a literal.
 */
export type DictationGameScriptureId =
  | DictationGameChapterScriptureId
  | DictationGameFinalScriptureId;

export type DictationGameChapter = {
  /**
   * Chapter id, `chapter-1` … `chapter-9` (`qN-` prefixed from Quyển 2). The
   * chapter's scripture page is looked up by chapter number in the volume's
   * `scriptures`, not by this id.
   */
  id: string;
  /** 1-based chapter number, matching the ninth tribulation it closes. */
  number: number;
  /** Chapter name from the journey map. */
  name: string;
  /** Everyday/office theme for the chapter's nine ngộ lines (#122). */
  theme: string;
  /** Boss waiting on this chapter's ninth tribulation. */
  bossId: string;
  /** Companion beat after this chapter, or null when nobody joins. */
  companionId: string | null;
};

export type DictationGameBoss = {
  id: string;
  /** Chapter number whose ninth tribulation this boss guards. */
  chapter: number;
  name: string;
  /** Danh hiệu shown in the boss intro stamp. */
  title: string;
  /** One-line taunt; original, office/everyday tone. */
  taunt: string;
};

export type DictationGameCompanion = {
  id: string;
  name: string;
  /** Role/danh hiệu in the journey drawer and HUD support portrait. */
  title: string;
  /**
   * Chapter after which the companion joins: 0 means present from the start,
   * 2 means they appear once chapter 2 is cleared.
   */
  joinsAfterChapter: number;
  /** One-line join beat for the journey drawer. */
  beat: string;
};

export type DictationGameMinion = {
  id: string;
  name: string;
  title: string;
};

/** The protagonist, always present; the journey drawer shows this card. */
export type DictationGamePlayer = {
  id: string;
  name: string;
};

export type DictationGamePlayerFormKey =
  | 'stone'
  | 'monkey'
  | 'sage'
  | 'pilgrim'
  | 'buddha';

/**
 * The protagonist's public-domain form milestones. The first stage at or
 * below the completed tribulation wins; chapter boundaries keep the arc
 * readable without adding another counter.
 */
export type DictationGamePlayerForm = {
  key: DictationGamePlayerFormKey;
  label: string;
  /** First completed tribulation that shows this form (0–81). */
  fromTribulation: number;
};

export const DICTATION_GAME_CHAPTERS = [
  {
    id: 'chapter-1',
    number: 1,
    name: 'Thạch Hầu Xuất Thế',
    theme: 'Ma mới công sở: thử việc, làm quen, nhóm chat công ty',
    bossId: 'boss-hon-the-ma-vuong',
    companionId: 'companion-duong-tang',
  },
  {
    id: 'chapter-2',
    number: 2,
    name: 'Ngũ Hành Sơn',
    theme: 'Để mai tính, động lực thoái hóa, sáng thứ Hai',
    bossId: 'boss-hac-phong-quai',
    companionId: 'companion-bach-long-ma',
  },
  {
    id: 'chapter-3',
    number: 3,
    name: 'Cao Trang',
    theme: 'Ra mắt, xem mắt, bao giờ cưới',
    bossId: 'boss-tru-bat-giai',
    companionId: 'companion-tru-bat-giai',
  },
  {
    id: 'chapter-4',
    number: 4,
    name: 'Lưu Sa Hà',
    theme: 'Nhóm chat, đã xem không trả lời, mạng xã hội',
    bossId: 'boss-sa-tang',
    companionId: 'companion-sa-tang',
  },
  {
    id: 'chapter-5',
    number: 5,
    name: 'Hỏa Diệm Sơn',
    theme: 'Deadline, sếp, họp hành, tăng ca',
    bossId: 'boss-nguu-ma-vuong',
    companionId: null,
  },
  {
    id: 'chapter-6',
    number: 6,
    name: 'Ba Tiêu Động',
    theme: 'Tết, họ hàng hỏi han, con nhà người ta',
    bossId: 'boss-thiet-phien-cong-chua',
    companionId: null,
  },
  {
    id: 'chapter-7',
    number: 7,
    name: 'Bạch Cốt Động',
    theme: 'Giao tiếp giả trân, xã giao, sống ảo',
    bossId: 'boss-bach-cot-tinh',
    companionId: null,
  },
  {
    id: 'chapter-8',
    number: 8,
    name: 'Tiểu Lôi Âm',
    theme: 'Thầy chữa lành, khóa học làm giàu',
    bossId: 'boss-hoang-mi-quai',
    companionId: null,
  },
  {
    id: 'chapter-9',
    number: 9,
    name: 'Linh Sơn',
    theme: 'Tuổi băm, sức khỏe, nghĩ nhiều, làm người lớn',
    bossId: 'boss-luc-nhi-mi-hau',
    companionId: null,
  },
] as const satisfies readonly DictationGameChapter[];

export const DICTATION_GAME_BOSSES = [
  {
    id: 'boss-hon-the-ma-vuong',
    chapter: 1,
    name: 'Hỗn Thế Ma Vương',
    title: 'Ma Vương Thử Việc',
    taunt: 'Thử việc lương 85%, nhiệt huyết phải 100%. Còn thắc mắc gì không em?',
  },
  {
    id: 'boss-hac-phong-quai',
    chapter: 2,
    name: 'Hắc Phong Quái',
    title: 'Kẻ Bắt Ngươi Để Mai',
    taunt: 'Gấp gì, để mai tính. Mai nào thì... để mai tính tiếp.',
  },
  {
    id: 'boss-tru-bat-giai',
    chapter: 3,
    name: 'Trư Bát Giới',
    title: 'Chàng Rể Cao Gia',
    taunt: 'Ra mắt nhà vợ mà đi tay không? Ít ra cũng phải mang theo cái bụng đói.',
  },
  {
    id: 'boss-sa-tang',
    chapter: 4,
    name: 'Sa Tăng',
    title: 'Thần Đã Xem',
    taunt: 'Ta đọc hết rồi. Trả lời thì... để ta lặn thêm chút nữa.',
  },
  {
    id: 'boss-nguu-ma-vuong',
    chapter: 5,
    name: 'Ngưu Ma Vương',
    title: 'Vua Deadline',
    taunt: 'Không gấp đâu em. À mà tối nay gửi anh bản nháp nhé.',
  },
  {
    id: 'boss-thiet-phien-cong-chua',
    chapter: 6,
    name: 'Thiết Phiến Công Chúa',
    title: 'Dì Ba Hỏi Thăm',
    taunt: 'Lương nhiêu rồi? Có bồ chưa? Dì hỏi vì thương thôi chứ dì không kể ai đâu.',
  },
  {
    id: 'boss-bach-cot-tinh',
    chapter: 7,
    name: 'Bạch Cốt Tinh',
    title: 'Nữ Hoàng Giả Trân',
    taunt: 'Trời ơi lâu quá không gặp, nhớ ghê! Mà... em tên gì ấy nhỉ?',
  },
  {
    id: 'boss-hoang-mi-quai',
    chapter: 8,
    name: 'Hoàng Mi Quái',
    title: 'Thầy Chữa Lành',
    taunt: 'Con không nghèo. Con chỉ chưa đóng học phí khóa tiếp theo.',
  },
  {
    id: 'boss-luc-nhi-mi-hau',
    chapter: 9,
    name: 'Lục Nhĩ Mi Hầu',
    title: 'Kẻ Nghĩ Nhiều',
    taunt: 'Ngủ chưa? Chưa hả. Vậy nhớ lại chuyện năm lớp bảy đi.',
  },
] as const satisfies readonly DictationGameBoss[];

export const DICTATION_GAME_PLAYER = {
  id: 'player-te-thien',
  name: 'Tôn Ngộ Không',
} as const satisfies DictationGamePlayer;

export const DICTATION_GAME_PLAYER_FORMS = [
  { key: 'stone', label: 'Thạch Hầu', fromTribulation: 0 },
  { key: 'monkey', label: 'Mỹ Hầu Vương', fromTribulation: 9 },
  { key: 'sage', label: 'Tề Thiên Đại Thánh', fromTribulation: 27 },
  { key: 'pilgrim', label: 'Hành giả', fromTribulation: 54 },
  { key: 'buddha', label: 'Đấu Chiến Thắng Phật', fromTribulation: 81 },
] as const satisfies readonly DictationGamePlayerForm[];

export type DictationGamePlayerFormEntry =
  (typeof DICTATION_GAME_PLAYER_FORMS)[number];

export const DICTATION_GAME_COMPANIONS = [
  {
    id: 'companion-duong-tang',
    name: 'Đường Tăng',
    title: 'Sư Phụ Kể Kinh',
    joinsAfterChapter: 0,
    beat: 'Kiếp này sư phụ tu ở công ty; mỗi kiếp nạn là một chuyện đời của sư phụ.',
  },
  {
    id: 'companion-bach-long-ma',
    name: 'Bạch Long Mã',
    title: 'Chiến Mã Đồng Hành',
    joinsAfterChapter: 2,
    beat: 'Bạch Long Mã gia nhập sau chặng 2.',
  },
  {
    id: 'companion-tru-bat-giai',
    name: 'Trư Bát Giới',
    title: 'Đồng Nghiệp Ham Vui',
    joinsAfterChapter: 3,
    beat: 'Đánh xong chặng 3, Trư Bát Giới gia nhập.',
  },
  {
    id: 'companion-sa-tang',
    name: 'Sa Tăng',
    title: 'Đồng Nghiệp Trầm Tính',
    joinsAfterChapter: 4,
    beat: 'Đánh xong chặng 4, Sa Tăng gia nhập.',
  },
] as const satisfies readonly DictationGameCompanion[];

export const DICTATION_GAME_MINIONS = [
  {
    id: 'minion-tieu-yeu-ca-phe',
    name: 'Tiểu Yêu Cà Phê',
    title: 'Quái Vật Thức Khuya',
  },
  {
    id: 'minion-tieu-yeu-deadline',
    name: 'Tiểu Yêu Hạn Chót',
    title: 'Sứ Giả Hạn Chót',
  },
  {
    id: 'minion-tieu-yeu-thong-bao',
    name: 'Tiểu Yêu Thông Báo',
    title: 'Kẻ Gọi Lúc Nửa Đêm',
  },
] as const satisfies readonly DictationGameMinion[];
