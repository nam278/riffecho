/**
 * Tây Du Ký ngộ lines and scripture pages (v1.32, issue #122).
 *
 * Original Vietnamese content for the two reward tiers:
 *
 * - one deterministic ngộ line per tribulation, nine per chapter, keyed
 *   `ngo-1`…`ngo-81` and themed around that chapter's everyday/office story;
 * - nine chapter scriptures (`chapter-1`…`chapter-9`) opened only when the
 *   chapter boss falls, plus one final page (`final`) that opens at 81 whether
 *   or not the final boss survives.
 *
 * Tone: "xàm nhưng có lý" — deadpan mock logic, invented statistics, office
 * and everyday life. Every line is a joke, never advice or a scold. No viral
 * TikTok copy, no copyrighted IP, no mockery of Buddhism or scripture.
 *
 * Pure data + pure helpers: no Chrome, React or storage. The content is
 * authored here so the engine (profile.ts) only deals in ids.
 */

import {
  DICTATION_GAME_CHAPTERS,
  type DictationGameNgoId,
  type DictationGameScriptureId,
} from './data';
import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
  chapterNumberForTribulation,
} from './journey';

export const DICTATION_GAME_NGO_MAX_LENGTH = 180;
export const DICTATION_GAME_SCRIPTURE_TITLE_MAX_LENGTH = 60;
export const DICTATION_GAME_SCRIPTURE_TEXT_MAX_LENGTH = 320;

/** Terms that must never appear in the shipped content (copyright guard). */
export const DICTATION_GAME_BANNED_TERMS = [
  'dragon ball',
  'goku',
  'songoku',
  'super saiyan',
  'saiyan',
  'doraemon',
  'ngọc rồng',
  '7 viên ngọc',
  'orb',
] as const;

export type DictationGameNgo = {
  id: DictationGameNgoId;
  /** Completed tribulation this line belongs to, 1–81. */
  tribulation: number;
  /** Chapter for grouping in Tàng Kinh Các, 1–9. */
  chapter: number;
  text: string;
};

export type DictationGameChapterScripture = {
  id: DictationGameScriptureId;
  /** 1-based chapter number, matching the boss that drops it. */
  chapter: number;
  title: string;
  text: string;
};

export type DictationGameFinalScripture = {
  id: 'final';
  title: string;
  text: string;
};

export type DictationGameScripturePage =
  | ({ kind: 'chapter'; chapterName: string } & DictationGameChapterScripture)
  | ({ kind: 'final' } & DictationGameFinalScripture);

export type DictationGameContent = {
  ngos: readonly DictationGameNgo[];
  scriptures: readonly DictationGameChapterScripture[];
  final: DictationGameFinalScripture;
};

export type DictationGameFinalStatus = {
  /** True when all nine chapter pages are open. */
  complete: boolean;
  /** 0–9 chapter pages opened. */
  openedChapters: number;
  /** Chapter numbers still missing, ascending. */
  missingChapters: number[];
  /** Matching page ids still missing, in chapter order. */
  missingScriptureIds: DictationGameScriptureId[];
};

/**
 * The 81 ngộ lines in unlock order. Chapter boundaries are exactly every nine
 * entries; `dictationGameNgoForTribulation` maps the id and chapter back.
 */
const NGO_TEXTS = [
  // Chặng 1 — Thạch Hầu Xuất Thế · Ngày đầu đi làm, bắt đầu từ con số không
  'Ngày đầu đi làm ai cũng muốn để lại dấu ấn. Ba tháng sau, dấu ấn duy nhất còn lại là vết cà phê trên bàn phím.',
  'Bắt đầu từ con số không nghe rất oai. Nhưng lương cũng bắt đầu từ con số không thì hơi bị thật.',
  'Ngày đầu tiên bạn được giới thiệu với mười hai người. Nhớ được đúng hai tên: người phát wifi và người giữ bánh sinh nhật.',
  "Người ta bảo cứ hỏi khi chưa biết. Bạn hỏi bốn mươi câu trong một ngày và được tặng danh hiệu 'bạn mới cần đào tạo'.",
  'Công ty cho bạn một chiếc laptop. Bạn cho công ty tám tiếng mỗi ngày. Bên nào lời hơn thì tuỳ phòng nhân sự.',
  'Sự nghiệp là chặng đường dài. Ngày đầu nó dài tám tiếng, chưa tính bốn mươi lăm phút chờ thang máy.',
  'Bạn chưa có kinh nghiệm nhưng đã có tài khoản email công ty. Vậy là đủ để bắt đầu nhận trách nhiệm.',
  'Ngày đầu đi làm bạn học được ba thứ: cách in tài liệu, cách gọi cà phê, và rằng không ai biết tài liệu nằm ở đâu.',
  'Bước đầu tiên của hành trình ngàn dặm là mở máy tính. Bước thứ hai là bấm quên mật khẩu.',
  // Chặng 2 — Ngũ Hành Sơn · Bẫy "để mai", vùng an toàn
  "'Để mai' là kế hoạch dài hạn duy nhất mà mọi người đi làm đều hoàn thành đúng hạn.",
  'Vùng an toàn không phải nơi không có sóng gió. Đó là nơi có điều hoà, wifi mạnh và deadline còn xa.',
  'Tối nay để mai làm. Mai để mốt làm. Mốt để tuần sau làm. Bạn vừa xây xong một dây chuyền sản xuất.',
  'Bạn không trì hoãn. Bạn đang chờ cảm hứng. Cảm hứng vừa nhắn lại là nó đang kẹt xe ở quận bảy.',
  'Ngày mai là ngày đẹp nhất: nó chưa bao giờ đến. Vì khi đến, nó đổi tên thành hôm nay.',
  'Đừng sợ bắt đầu lại từ đầu. Sợ là bắt đầu lại mà vẫn mang theo đúng bộ thói quen cũ.',
  'Vùng an toàn tiện lắm: làm sai cũng không sao, vì có làm gì đâu.',
  'Mở tài liệu ra rồi đóng lại được tính là đã đọc. Cơ thể nhận tín hiệu, kiến thức tự đến sau.',
  "Bẫy lớn nhất không phải núi đè, mà là cảm giác 'để mai cũng được' ngay trước giờ tan làm.",
  // Chặng 3 — Cao Trang · Ham vui, tiêu trước trả sau
  'Trả góp 0% là món quà của thương mại hiện đại. Bạn trả mười hai tháng, nhưng niềm vui chỉ kéo dài ba ngày.',
  'Ví điện tử tiện thật: chỉ một cú chạm là hết tiền, nhanh hơn hẳn ngày xưa phải đếm.',
  'Hôm nay tự thưởng vì đã làm việc. Ngày mai tự thưởng vì hôm qua đã tự thưởng.',
  'Tiêu trước trả sau giống như mượn tiền của tương lai. Tương lai chưa đòi, nhưng nó có ghi sổ.',
  'Sale 50% nghĩa là bạn tiết kiệm được một nửa. Mua năm món là tiết kiệm 250%, ngân hàng phải trả lại bạn.',
  'Trà sữa không giải quyết được deadline, nhưng nó chia deadline thành từng ngụm. Đó là quản lý dự án.',
  'Vui trước khổ sau là một chiến lược. Khổ sau có thể không đến nếu bạn nhất quyết không mở sao kê.',
  'Tháng này bạn chi nhiều cho ăn uống. Đó không phải chi tiêu, đó là đầu tư vào tinh thần đồng nghiệp.',
  'Vui vẻ miễn phí. Đồ ăn, vé phim và trà sữa thì không. Người ta gọi là trải nghiệm, kế toán gọi là chi phí.',
  // Chặng 4 — Lưu Sa Hà · Notification, so sánh, mạng xã hội
  'Tắt thông báo là cách nhanh nhất để tập trung. Nhưng lỡ có ai khen ảnh mới của bạn thì sao?',
  'Bạn lướt mạng xã hội để thư giãn. Hai tiếng sau bạn mệt hơn lúc bắt đầu. Thuật toán gọi đó là giữ chân người dùng.',
  'Ai cũng sống cuộc đời tuyệt vời trên mạng. Riêng bạn đang đọc về cuộc đời tuyệt vời của họ trong lúc ăn mì gói.',
  'Chấm đỏ trên app có sức hút hơn đèn báo cháy. Đèn chỉ kêu khi có cháy, còn số 99 thì lúc nào cũng cháy.',
  'So sánh mình với người khác giống như so trailer với phim. Trailer bao giờ cũng đẹp hơn, và ngắn hơn.',
  'Một người đăng ảnh khoe thành tích. Chín người xem thấy áp lực. Đó là nền kinh tế của sự ganh đua.',
  'Bạn vuốt màn hình bốn ngàn lần một ngày. Đó cũng là vận động, chỉ là cơ ngón tay phát triển nhanh hơn cơ tay.',
  'Thế giới cần bạn nghe nhiều hơn nói. Nhưng nút ghi âm trên mạng xã hội lại nằm ngay dưới ngón tay cái.',
  'Không có thông báo nào là không quan trọng. Đó là lý do bạn không bao giờ đọc hết thông báo nào.',
  // Chặng 5 — Hỏa Diệm Sơn · Deadline, sếp, áp lực
  'Deadline không tự đến. Nó được lên lịch từ tuần trước và bạn đã quên.',
  'Sếp không giận. Sếp chỉ đang góp ý với tinh thần xây dựng. Bạn nên xây dựng một bản kế hoạch mới.',
  'Áp lực tạo nên kim cương. Bạn thì tạo nên một email xin lỗi rất dài và rất lịch sự.',
  'Họp lúc bốn giờ năm mươi lăm để chốt việc trước năm giờ. Đó gọi là quản lý thời gian, không phải tra tấn.',
  'Khi sếp hỏi em đang làm gì, câu trả lời tốt nhất là không nói dối. Câu an toàn nhất là hỏi ngược anh cần em làm gì.',
  'Có hai loại deadline: loại bạn biết và loại bạn được thông báo. Cả hai đều đã trễ.',
  'Deadline chọn người theo một tiêu chí rất công bằng: ai cũng bị đốt, kể cả người đang xin nghỉ phép.',
  'Một ngày tám tiếng, mở email bốn mươi lần. Vậy là mỗi tiếng bạn nghỉ năm lần, đúng chuẩn sức khoẻ.',
  'Nộp đúng hạn là kỹ năng. Nộp sớm là huyền thoại. Nộp muộn nhưng giải thích hay là chính trị.',
  // Chặng 6 — Ba Tiêu Động · Tool, app, quy trình
  'Bạn tải thêm một app năng suất. Bây giờ bạn có mười hai app năng suất và không còn phút nào rảnh để dùng chúng.',
  'Quy trình được tạo ra để mọi người làm giống nhau. Thực tế mỗi người làm một kiểu, còn tài liệu quy trình nằm ở ổ D.',
  'Họp để quyết định dùng tool nào. Họp tiếp theo để quyết định không dùng tool nào nữa.',
  'Tool giúp bạn tiết kiệm hai tiếng, sau khi bạn bỏ ra ba tiếng để học cách dùng.',
  'Mọi thứ đều tự động. Chỉ cần một người ngồi canh xem nó có tự động đúng không.',
  'Quy trình hoàn hảo nhất là quy trình không cần họp. Nhưng làm sao chốt được nếu không ai họp?',
  'Có ba cách làm một việc: cách cũ, cách mới, và cách mọi người vẫn làm vì đã quen.',
  'App ghi chú nhắc bạn rằng bạn đã ghi chú. Đó là mức thông minh bạn đang trả tiền hàng tháng.',
  'Tool mạnh nhất vẫn là ghi nhớ những gì cần làm. Nhưng ghi nhớ thì không có tính năng đồng bộ đám mây.',
  // Chặng 7 — Bạch Cốt Động · Thành công giả, làm màu
  'Một bức ảnh thành công cần một giờ chụp và ba mươi phút chỉnh. Một thất bại thật thì không cần chỉnh.',
  'Ai cũng có thể viết hành trình của tôi bắt đầu từ con số không. Không ai đăng bảng lương lúc đó.',
  'Làm màu chỉ có tác dụng khi có người xem. Nhưng bận sửa ảnh nên bạn chưa kịp làm thật.',
  'Thành công giả có điểm cộng: không ai đòi bạn giải thích cách làm.',
  'Bạn đăng ảnh cà phê và cuốn sách. Cuốn sách chưa mở, nhưng ảnh đã mở được hai ngàn lượt xem.',
  'Nếu cây đổ trong rừng mà không ai nghe thấy, nó có đổ không? Nếu bạn thành công mà không đăng lên, thành công đó có thật không?',
  'Hồ sơ cần passion for excellence. Bạn có passion for nghỉ trưa. May mắn là hai thứ đó không đá nhau.',
  'Khóa học dạy bạn bán khóa học. Nếu học xong mà chưa bán được thì tại bạn chưa học đủ.',
  'Người làm thật thì ít nói. Người làm màu thì livestream. Thuật toán thích bên thứ hai hơn.',
  // Chặng 8 — Tiểu Lôi Âm · Guru, khóa học làm giàu
  'Thầy dạy bạn kiếm mười tỷ bằng cách bán khóa học. Khóa học của thầy bán chạy thật, nên thầy không nói sai.',
  'Tài sản lớn nhất của bạn là thời gian. Thầy bán cho bạn khóa học bốn mươi tiếng về việc đó.',
  'Nếu bạn chưa giàu, chưa phải lỗi của bạn. Là do bạn chưa đủ quyết tâm mua khóa học.',
  'Học phí cao để lọc người nghiêm túc. Người nghiêm túc là người trả được học phí.',
  'Hàng ngàn học viên đã đổi đời. Trong đó có ba người, còn lại đang livestream cảm ơn.',
  'Bí mật của người giàu: không nói hết bí mật. Phần còn lại nằm trong gói VIP.',
  'Tư duy triệu phú bắt đầu từ việc nghĩ về tiền. Đúng rồi, ai nghĩ về tiền chẳng nghĩ về tiền.',
  'Guru bảo bạn phải ra khỏi vùng an toàn. Nhưng mở ví ra thì vùng an toàn của bạn cũng vơi đi đáng kể.',
  'Đầu tư vào bản thân là khoản đầu tư sinh lời nhất. Chưa chứng minh được lợi nhuận, nhưng cảm giác rất đúng.',
  // Chặng 9 — Linh Sơn · Sức khoẻ, tuổi tác, chính mình
  'Sức khoẻ quan trọng nhất. Ai cũng chỉ nghĩ vậy lúc hai giờ sáng khi vừa hết tập phim cuối.',
  'Ngồi lâu có hại. Vì thế bạn đứng dậy đi lấy trà sữa, rồi ngồi xuống tiếp.',
  'Bạn mua gói tập mười hai tháng để có động lực. Đến tháng thứ hai, gói tập là động lực duy nhất còn lại.',
  'Chạy bộ hai mươi phút mỗi ngày là tốt. Chạy trên mạng xã hội hai mươi phút thì cũng nhanh, nhưng không giảm cân.',
  'Càng lớn tuổi bạn càng hiểu bản thân. Đến mức biết chắc mình sẽ trì hoãn đúng việc đó.',
  'Ngủ đủ tám tiếng là thứ xa xỉ nhất mà cơ thể yêu cầu miễn phí.',
  'Bạn không cần thay đổi bản thân. Chỉ cần thỉnh thoảng nghe lời chính mình thay vì nghe lời một cái app.',
  'Tuổi tác chỉ là con số. Nhưng con số đó bắt đầu đau khi leo cầu thang.',
  'Đến cuối hành trình mới biết cần nhất không phải đích đến, mà là một buổi tối ngủ đủ. Chân kinh ghi đúng.',
] as const;

export const DICTATION_GAME_NGOS: readonly DictationGameNgo[] = NGO_TEXTS.map(
  (text, index) => {
    const tribulation = index + 1;
    return {
      id: `ngo-${tribulation}`,
      tribulation,
      chapter: chapterNumberForTribulation(tribulation),
      text,
    };
  },
);

export const DICTATION_GAME_CHAPTER_SCRIPTURES: readonly DictationGameChapterScripture[] =
  [
    {
      id: 'chapter-1',
      chapter: 1,
      title: 'Kinh Ngày Đầu Đi Làm',
      text: 'Ngày đầu đi làm ai cũng là khỉ đá vừa xuất thế: chưa biết gì nhưng rất tự tin. Qua được ba tháng thử việc mới gọi là tu thành chính quả.',
    },
    {
      id: 'chapter-2',
      chapter: 2,
      title: 'Kinh Thoát Bẫy',
      text: 'Núi đè không giết khỉ đá, chỉ dạy nó cách chờ. Nhưng chờ lâu quá thì núi chuyển thành ghế văn phòng, và bạn quên mất mình từng muốn đi.',
    },
    {
      id: 'chapter-3',
      chapter: 3,
      title: 'Kinh Ham Vui',
      text: 'Trư Bát Giới thấy gì cũng muốn ăn, thấy gì cũng muốn mua. Người ta gọi đó là sống trọn vẹn, kế toán gọi đó là âm tháng.',
    },
    {
      id: 'chapter-4',
      chapter: 4,
      title: 'Kinh Notification',
      text: 'Chuông reo không phải tiếng gọi của cơ hội. Phần lớn là tiếng gọi của nhóm chat một trăm hai mươi tám người không ai nhớ tên.',
    },
    {
      id: 'chapter-5',
      chapter: 5,
      title: 'Kinh Deadline',
      text: 'Deadline không đốt người nhanh. Nó chỉ đốt người chờ tới phút chót, rồi tính lãi theo giờ.',
    },
    {
      id: 'chapter-6',
      chapter: 6,
      title: 'Kinh Dùng Tool',
      text: 'Tool xịn đến đâu cũng cần người bấm nút. Người ta gọi đó là tự động hoá, nhưng thực ra là chuyển việc sang ngón tay.',
    },
    {
      id: 'chapter-7',
      chapter: 7,
      title: 'Kinh Nhìn Thấu',
      text: 'Muốn nhìn thấu người khác thì nhìn họ lúc không có ai khen. Muốn nhìn thấu mình thì nhìn lúc không có ai xem.',
    },
    {
      id: 'chapter-8',
      chapter: 8,
      title: 'Kinh Thành Công Giả',
      text: 'Thầy bán giấc mơ, học viên mua niềm tin, nền tảng thu phí quảng cáo. Chỉ có người làm thật là không xuất hiện trong câu chuyện.',
    },
    {
      id: 'chapter-9',
      chapter: 9,
      title: 'Kinh Về Đích',
      text: 'Đi hết tám mươi mốt kiếp nạn mới hiểu: không phải bạn mạnh lên, chỉ là bạn thôi bỏ cuộc giữa đường.',
    },
  ];

export const DICTATION_GAME_FINAL_SCRIPTURE: DictationGameFinalScripture = {
  id: 'final',
  title: 'Chân Kinh Tổng Kết',
  text: 'Tám mươi mốt kiếp nạn không làm bạn thành Phật, chỉ làm bạn thành người biết mình đang đi đâu. Chân kinh thật nằm ở chỗ: ngày mai vẫn ngồi xuống chép tiếp.',
};

export const DICTATION_GAME_CONTENT: DictationGameContent = {
  ngos: DICTATION_GAME_NGOS,
  scriptures: DICTATION_GAME_CHAPTER_SCRIPTURES,
  final: DICTATION_GAME_FINAL_SCRIPTURE,
};

/** The ngộ line for a completed tribulation, or null outside 1–81. */
export function dictationGameNgoForTribulation(
  tribulation: number,
): DictationGameNgo | null {
  if (
    !Number.isInteger(tribulation) ||
    tribulation < 1 ||
    tribulation > DICTATION_GAME_JOURNEY_TRIBULATIONS
  ) {
    return null;
  }
  return DICTATION_GAME_NGOS[tribulation - 1] ?? null;
}

/** Resolve a stored scripture id into a renderable page. */
export function dictationGameScripturePage(
  id: string,
): DictationGameScripturePage | null {
  if (id === DICTATION_GAME_FINAL_SCRIPTURE.id) {
    return { kind: 'final', ...DICTATION_GAME_FINAL_SCRIPTURE };
  }
  const scripture = DICTATION_GAME_CHAPTER_SCRIPTURES.find(
    (entry) => entry.id === id,
  );
  if (scripture === undefined) {
    return null;
  }
  const chapter = DICTATION_GAME_CHAPTERS.find(
    (entry) => entry.number === scripture.chapter,
  );
  return chapter === undefined
    ? null
    : { kind: 'chapter', ...scripture, chapterName: chapter.name };
}

/**
 * Final-page completeness from the stored `journey.scriptures`: which chapter
 * pages are still missing. The `final` id itself does not count as a chapter.
 */
export function dictationGameFinalStatus(
  scriptures: readonly string[],
): DictationGameFinalStatus {
  const opened = new Set(scriptures);
  const missingScriptureIds = DICTATION_GAME_CHAPTER_SCRIPTURES.filter(
    (entry) => !opened.has(entry.id),
  ).map((entry) => entry.id);
  const missingChapters = DICTATION_GAME_CHAPTER_SCRIPTURES.filter(
    (entry) => !opened.has(entry.id),
  ).map((entry) => entry.chapter);

  return {
    complete: missingScriptureIds.length === 0,
    openedChapters:
      DICTATION_GAME_CHAPTER_SCRIPTURES.length - missingScriptureIds.length,
    missingChapters,
    missingScriptureIds,
  };
}

/**
 * Structural/content guard for the shipped pages. Pure so tests can pass a
 * broken copy and assert every rule. Returns an empty list when clean.
 */
export function validateDictationGameContent(
  content: DictationGameContent = DICTATION_GAME_CONTENT,
): string[] {
  const issues: string[] = [];
  const expectedNgoCount = DICTATION_GAME_JOURNEY_TRIBULATIONS;
  const expectedChapterCount = DICTATION_GAME_CHAPTERS.length;

  if (content.ngos.length !== expectedNgoCount) {
    issues.push(
      `expected ${expectedNgoCount} ngộ lines, got ${content.ngos.length}`,
    );
  }
  if (content.scriptures.length !== expectedChapterCount) {
    issues.push(
      `expected ${expectedChapterCount} chapter scriptures, got ${content.scriptures.length}`,
    );
  }

  const ngoIds = content.ngos.map((ngo) => ngo.id);
  if (new Set(ngoIds).size !== ngoIds.length) {
    issues.push('ngộ ids must be unique');
  }
  const scriptureIds = content.scriptures.map((scripture) => scripture.id);
  if (new Set(scriptureIds).size !== scriptureIds.length) {
    issues.push('scripture ids must be unique');
  }

  const seenTexts = new Set<string>();
  content.ngos.forEach((ngo, index) => {
    const tribulation = index + 1;
    const expectedId = `ngo-${tribulation}`;
    const expectedChapter = chapterNumberForTribulation(tribulation);

    if (ngo.id !== expectedId) {
      issues.push(`ngo-${tribulation} must have id ${expectedId}, got ${ngo.id}`);
    }
    if (ngo.tribulation !== tribulation) {
      issues.push(
        `ngo-${tribulation} must document tribulation ${tribulation}, got ${ngo.tribulation}`,
      );
    }
    if (ngo.chapter !== expectedChapter) {
      issues.push(
        `ngo-${tribulation} must belong to chapter ${expectedChapter}, got ${ngo.chapter}`,
      );
    }
    if (ngo.text.trim().length === 0) {
      issues.push(`ngo-${tribulation} has no text`);
    }
    if (ngo.text.length > DICTATION_GAME_NGO_MAX_LENGTH) {
      issues.push(
        `ngo-${tribulation} must be at most ${DICTATION_GAME_NGO_MAX_LENGTH} characters`,
      );
    }
    if (seenTexts.has(ngo.text)) {
      issues.push('ngộ lines must not repeat');
    }
    seenTexts.add(ngo.text);
  });

  content.scriptures.forEach((scripture, index) => {
    const chapterNumber = index + 1;
    const expectedId = `chapter-${chapterNumber}`;
    const chapter = DICTATION_GAME_CHAPTERS[index];

    if (scripture.id !== expectedId) {
      issues.push(
        `chapter-${chapterNumber} must have id ${expectedId}, got ${scripture.id}`,
      );
    }
    if (scripture.chapter !== chapterNumber) {
      issues.push(
        `chapter-${chapterNumber} must document chapter ${chapterNumber}, got ${scripture.chapter}`,
      );
    }
    if (chapter === undefined) {
      issues.push(`chapter-${chapterNumber} is missing from the journey data`);
    }
    if (!scripture.title.startsWith('Kinh ')) {
      issues.push(`chapter-${chapterNumber} must start with "Kinh "`);
    }
    if (scripture.title.trim().length === 0) {
      issues.push(`chapter-${chapterNumber} has no title`);
    }
    if (scripture.title.length > DICTATION_GAME_SCRIPTURE_TITLE_MAX_LENGTH) {
      issues.push(
        `chapter-${chapterNumber} title must be at most ${DICTATION_GAME_SCRIPTURE_TITLE_MAX_LENGTH} characters`,
      );
    }
    if (scripture.text.trim().length === 0) {
      issues.push(`chapter-${chapterNumber} has no text`);
    }
    if (scripture.text.length > DICTATION_GAME_SCRIPTURE_TEXT_MAX_LENGTH) {
      issues.push(
        `chapter-${chapterNumber} must be at most ${DICTATION_GAME_SCRIPTURE_TEXT_MAX_LENGTH} characters`,
      );
    }
  });

  if (content.final.id !== 'final') {
    issues.push(`final page must have id final, got ${content.final.id}`);
  }
  if (content.final.title.trim().length === 0) {
    issues.push('final page has no title');
  }
  if (content.final.text.trim().length === 0) {
    issues.push('final page has no text');
  }
  if (content.final.text.length > DICTATION_GAME_SCRIPTURE_TEXT_MAX_LENGTH) {
    issues.push(
      `final page must be at most ${DICTATION_GAME_SCRIPTURE_TEXT_MAX_LENGTH} characters`,
    );
  }

  const blob = [
    ...content.ngos.map((ngo) => ngo.text),
    ...content.scriptures.flatMap((scripture) => [
      scripture.title,
      scripture.text,
    ]),
    content.final.title,
    content.final.text,
  ]
    .join('\n')
    .toLowerCase();
  for (const term of DICTATION_GAME_BANNED_TERMS) {
    if (blob.includes(term)) {
      issues.push(`content contains the banned term "${term}"`);
    }
  }

  return issues;
}
