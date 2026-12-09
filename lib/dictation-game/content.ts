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
 * Tone: "Đường Tăng giảng pháp" — deadpan sermon logic that rationalises
 * laziness, avoidance and everyday nonsense. Original, everyday Vietnamese;
 * every page is a joke, never advice or a scold. No viral TikTok copy, no
 * copyrighted IP, no mockery of Buddhism or scripture.
 *
 * Pure data + pure helpers: no Chrome, React or storage. The content is
 * authored here so the engine (profile.ts) only deals in ids.
 */

import {
  DICTATION_GAME_CHAPTERS,
  type DictationGameNgoId,
} from './data';
import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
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

export type DictationGameChapterScriptureId = `chapter-${number}`;

export type DictationGameChapterScripture = {
  id: DictationGameChapterScriptureId;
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
  missingScriptureIds: DictationGameChapterScriptureId[];
};

/**
 * The 81 ngộ lines in unlock order. Chapter boundaries are exactly every nine
 * entries; `dictationGameNgoForTribulation` maps the id and chapter back.
 */
const NGO_TEXTS = [
  // Chặng 1 — Thạch Hầu Xuất Thế · Ngày đầu đi làm, bắt đầu từ con số không
  'Ngày đầu đi làm, bần tăng được giới thiệu với mười hai người. Nhớ đúng hai tên: người phát wifi và người giữ bánh sinh nhật.',
  'Bắt đầu từ con số không nghe rất oai. Nhưng lương cũng bắt đầu từ con số không thì hơi thật.',
  'Ngày đầu đi làm ai cũng muốn thể hiện năng lực. Bần tăng thể hiện bằng cách đến sớm nhất, và được giao việc mở cửa.',
  'Công ty cấp cho bần tăng một chiếc laptop. Bần tăng bán cho công ty tám tiếng mỗi ngày; bên nào lời hơn thì hỏi phòng nhân sự.',
  'Bần tăng chưa có kinh nghiệm nhưng đã có tài khoản email công ty. Vậy là đủ để nhận trách nhiệm thay người khác.',
  'Ngày đầu đi làm, bần tăng học được ba thứ: cách in tài liệu, cách gọi cà phê, và rằng không ai biết tài liệu nằm ở đâu.',
  'Bước đầu tiên của hành trình ngàn dặm là mở máy tính. Bước thứ hai là bấm quên mật khẩu.',
  'Sự nghiệp là chặng đường dài. Ngày đầu nó dài tám tiếng, chưa tính bốn mươi lăm phút chờ thang máy.',
  'Hết ngày đầu, nhiệt huyết của bần tăng cũng hết; chỉ còn lại hộp cơm và một cái deadline.',
  // Chặng 2 — Ngũ Hành Sơn · Bẫy "để mai", vùng an toàn
  'Thí chủ gọi “để mai” là trì hoãn. Bần tăng gọi đó là làm việc với múi giờ của tương lai.',
  'Vùng an toàn không phải nơi không có sóng gió. Đó là nơi có điều hoà, wifi mạnh và deadline còn xa.',
  'Tối nay để mai làm. Mai để mốt làm. Mốt để tuần sau làm. Bần tăng vừa xây xong một dây chuyền sản xuất.',
  'Bần tăng không trì hoãn. Bần tăng đang chờ cảm hứng. Cảm hứng vừa nhắn lại là nó đang kẹt xe.',
  'Chén bát chưa rửa không phải bẩn, đó là bằng chứng bần tăng đã ăn no. Rửa bát để mai, vì hôm nay cần nghỉ ngơi sau khi ăn.',
  'Đống quần áo trên ghế không phải chưa gấp, đó là tủ đồ dự phòng. Cần gì thì lục, lâu dần thành kỹ năng.',
  'Bần tăng định tập thể dục. Nhưng giày còn mới, sân còn xa, và bần tăng còn phải nghỉ để lấy sức tập.',
  'Ngày mai là ngày đẹp nhất: nó chưa bao giờ đến. Vì khi đến, nó đổi tên thành hôm nay.',
  'Bần tăng mở tài liệu ra rồi đóng lại. Cơ thể nhận tín hiệu, kiến thức tự đến sau.',
  // Chặng 3 — Cao Trang · Ham vui, tiêu trước trả sau
  'Trả góp 0% là món quà của thương mại hiện đại. Bần tăng trả mười hai tháng, nhưng niềm vui chỉ kéo dài ba ngày.',
  'Ví điện tử tiện thật: chỉ một cú chạm là hết tiền, nhanh hơn hẳn ngày xưa phải đếm.',
  'Hôm nay tự thưởng vì đã làm việc. Ngày mai tự thưởng vì hôm qua đã tự thưởng.',
  'Tiêu trước trả sau giống như mượn tiền của tương lai. Tương lai chưa đòi, nhưng nó có ghi sổ.',
  'Sale 50% nghĩa là bần tăng tiết kiệm được một nửa. Mua năm món là tiết kiệm 250%, ngân hàng phải trả lại bần tăng.',
  'Trà sữa không giải quyết được deadline, nhưng nó chia deadline thành từng ngụm. Đó là quản lý dự án.',
  'Bần tăng đi chợ với danh sách ba món. Về nhà có bảy món, trong đó không có món nào trong danh sách.',
  'Thấy rau tăng giá, bần tăng mua nhiều hơn để tiết kiệm. Tủ lạnh chật, rau héo, nhưng tinh thần tiết kiệm vẫn tươi.',
  'Tháng này bần tăng chi nhiều cho ăn uống. Đó không phải chi tiêu, đó là đầu tư vào tinh thần đồng nghiệp.',
  // Chặng 4 — Lưu Sa Hà · Chuông báo, so sánh, mạng xã hội
  'Tắt thông báo là cách nhanh nhất để tập trung. Nhưng lỡ có ai khen ảnh mới của bần tăng thì sao?',
  'Bần tăng lướt mạng xã hội để thư giãn. Hai tiếng sau mệt hơn lúc bắt đầu; thuật toán gọi đó là giữ chân người dùng.',
  'Ai cũng sống cuộc đời tuyệt vời trên mạng. Riêng bần tăng đang đọc về cuộc đời tuyệt vời của họ trong lúc ăn mì gói.',
  'Chấm đỏ trên app có sức hút hơn đèn báo cháy. Đèn chỉ kêu khi có cháy, còn số 99 thì lúc nào cũng cháy.',
  'So sánh mình với người khác giống như so trailer với phim. Trailer bao giờ cũng đẹp hơn, và ngắn hơn.',
  'Bần tăng vuốt màn hình bốn ngàn lần một ngày. Đó cũng là vận động, chỉ là cơ ngón tay phát triển nhanh hơn cơ tay.',
  'Hàng xóm đăng ảnh đi du lịch. Bần tăng đăng ảnh nằm ở nhà, góc máy đẹp đến mức ai cũng tưởng bần tăng đang ở resort.',
  'Nhóm chat gia đình có một trăm hai mươi tám tin nhắn. Bần tăng đọc hết, và biết thêm ba mươi sáu cách chữa đau lưng.',
  'Không có thông báo nào là không quan trọng. Đó là lý do bần tăng không bao giờ đọc hết thông báo nào.',
  // Chặng 5 — Hỏa Diệm Sơn · Deadline, sếp, áp lực
  'Deadline không tự đến. Nó được lên lịch từ tuần trước và bần tăng đã quên.',
  'Sếp không giận. Sếp chỉ đang góp ý với tinh thần xây dựng. Bần tăng nên xây dựng một bản kế hoạch mới.',
  'Áp lực tạo nên kim cương. Bần tăng thì tạo nên một email xin lỗi rất dài và rất lịch sự.',
  'Họp lúc bốn giờ năm mươi lăm để chốt việc trước năm giờ. Đó là quản lý thời gian, không phải tra tấn.',
  'Khi sếp hỏi em đang làm gì, câu trả lời tốt nhất là không nói dối. Câu an toàn nhất là hỏi ngược sếp cần em làm gì.',
  'Có hai loại deadline: loại bần tăng biết và loại bần tăng được thông báo. Cả hai đều đã trễ.',
  'Một ngày tám tiếng, bần tăng mở email bốn mươi lần. Vậy là mỗi tiếng nghỉ năm lần, đúng chuẩn sức khỏe.',
  'Nộp đúng hạn là kỹ năng. Nộp sớm là huyền thoại. Nộp muộn nhưng giải thích hay là ngoại giao.',
  'Sếp bảo bần tăng phải có tầm nhìn xa. Bần tăng nhìn xa đến mức thấy luôn ngày nghỉ phép năm sau, và xin trước.',
  // Chặng 6 — Ba Tiêu Động · Đồ đa năng, mua thêm cho gọn
  'Bần tăng mua nồi chiên không dầu để ăn healthy. Giờ bần tăng chiên gà, chiên khoai, chiên cả bánh mì; healthy ở đây là tên của cái nồi.',
  'Thí chủ mua hộp đựng đồ để nhà gọn hơn. Hộp về nhà, đồ vẫn nằm ngoài, nhưng bần tăng có thêm một hộp để đựng hộp.',
  'Nhà bần tăng nhỏ, nên bần tăng mua máy hút bụi cầm tay. Nhà nhỏ hơn sau khi có thêm máy hút bụi, pin sạc và ba loại đầu hút.',
  'Món đồ nào cũng có chế độ tự động. Chỉ cần một người ngồi canh xem nó có tự động đúng không.',
  'Kệ về nhà để sắp xếp lại mọi thứ. Nhà gọn hơn thật, vì mọi thứ đã chuyển lên kệ; tìm gì cũng không thấy.',
  'Thí chủ đọc hướng dẫn sử dụng ba lần. Lần thứ tư thì phát hiện mình lắp sai từ lần một, nhưng vẫn chạy được.',
  'Mỗi món đồ tiện lợi đều tiết kiệm cho bần tăng mười lăm phút. Bần tăng dành mười lăm phút đó để tìm lại món đồ.',
  'Cái kẹp đa năng kẹp được giấy, kẹp được túi, kẹp được cả ngón tay; còn việc nhà thì vẫn phải làm.',
  'Thí chủ bảo đồ đa năng phải bền. Bần tăng bảo đồ đa năng phải đẹp, vì nó sẽ nằm trên kệ rất lâu.',
  // Chặng 7 — Bạch Cốt Động · Thành công giả, làm màu
  'Một bức ảnh thành công cần một giờ chụp và ba mươi phút chỉnh. Một thất bại thật thì không cần chỉnh.',
  'Ai cũng có thể viết hành trình của mình bắt đầu từ con số không. Không ai đăng bảng lương lúc đó.',
  'Bần tăng đăng ảnh cuốn sách chưa mở. Hai ngàn lượt xem, và không ai hỏi bần tăng đọc đến trang nào.',
  'Thành công mà không ai chứng kiến vẫn là thành công. Nhưng bần tăng sẽ kiểm tra lại bằng cách đăng lên.',
  'Hồ sơ cần passion for excellence. Bần tăng có passion for nghỉ trưa. May mắn là hai thứ đó không đá nhau.',
  'Bần tăng check-in quán cà phê đẹp để làm việc. Ngồi ba tiếng, chụp bốn mươi tấm, làm được hai dòng.',
  'Mua điện thoại mới để chụp ảnh đẹp hơn; ảnh đẹp hơn thật, nhưng bần tăng vẫn ở trong đó.',
  'Đám cưới người ta có pháo hoa, mâm cỗ, sân khấu. Bần tăng đến muộn, chụp tấm ảnh góc bàn, caption "chúc phúc".',
  'Người làm thật thì ít nói. Người làm màu thì livestream. Thuật toán thích bên thứ hai hơn.',
  // Chặng 8 — Tiểu Lôi Âm · Thầy bán khóa học, làm giàu
  'Thầy dạy bần tăng kiếm mười tỷ bằng cách bán khóa học. Khóa học của thầy bán chạy thật, nên thầy không nói sai.',
  'Tài sản lớn nhất của bần tăng là thời gian. Thầy bán cho bần tăng khóa học bốn mươi tiếng về việc đó.',
  'Nếu bần tăng chưa giàu, chưa phải lỗi của bần tăng. Là do bần tăng chưa đủ quyết tâm mua khóa học.',
  'Học phí cao để lọc người nghiêm túc. Người nghiêm túc là người trả được học phí.',
  'Hàng ngàn học viên đã đổi đời. Trong đó có ba người, còn lại đang livestream cảm ơn.',
  'Bí mật của người giàu: không nói hết bí mật. Phần còn lại nằm trong gói VIP.',
  'Tư duy triệu phú bắt đầu từ việc nghĩ về tiền. Đúng rồi, ai nghĩ về tiền chẳng nghĩ về tiền.',
  'Guru bảo bần tăng phải ra khỏi vùng an toàn. Nhưng mở ví ra thì vùng an toàn của bần tăng cũng vơi đi đáng kể.',
  'Bần tăng đăng ký khóa học làm giàu. Giờ bần tăng nghèo hơn nhưng có thêm chứng chỉ, coi như đổi nghề.',
  // Chặng 9 — Linh Sơn · Sức khỏe, tuổi tác, chính mình
  'Sức khỏe quan trọng nhất. Ai cũng chỉ nghĩ vậy lúc hai giờ sáng khi vừa hết tập phim cuối.',
  'Ngồi lâu có hại. Vì thế bần tăng đứng dậy đi lấy trà sữa, rồi ngồi xuống tiếp.',
  'Bần tăng mua gói tập mười hai tháng để có động lực. Đến tháng thứ hai, gói tập là động lực duy nhất còn lại.',
  'Gym mở lúc năm giờ sáng. Bần tăng mua gói tập lúc tám giờ tối. Hai bên chưa từng gặp nhau.',
  'Càng lớn tuổi bần tăng càng hiểu bản thân. Đến mức biết chắc mình sẽ trì hoãn đúng việc đó.',
  'Ngủ đủ tám tiếng là thứ xa xỉ nhất mà cơ thể yêu cầu miễn phí.',
  'Bần tăng leo cầu thang ba tầng và tự thưởng một ly trà sữa. Vậy là vừa tập tim mạch, vừa bù lại lượng đường đã mất.',
  'Đi khám sức khỏe định kỳ, bác sĩ bảo phải giảm cân; bần tăng bảo để mai, bác sĩ ghi vào sổ.',
  'Tuổi tác chỉ là con số. Nhưng con số đó bắt đầu đau khi leo cầu thang.',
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
      text: 'Ngày đầu đi làm, ai cũng muốn để lại dấu ấn. Bần tăng để lại vết cà phê trên bàn phím; ba tháng sau, đó vẫn là thứ duy nhất người ta nhớ về bần tăng.',
    },
    {
      id: 'chapter-2',
      chapter: 2,
      title: 'Kinh Để Mai',
      text: '“Để mai” là kế hoạch dài hạn duy nhất bần tăng hoàn thành đúng hạn. Việc hôm nay để mai, mai để mốt; đến mốt thì việc tự thấy không cần làm nữa.',
    },
    {
      id: 'chapter-3',
      chapter: 3,
      title: 'Kinh Ham Vui',
      text: 'Thí chủ mua đồ vì “biết đâu sau này cần”. Bần tăng có ba cái máy ép trái cây chưa bóc hộp; đến lúc cần thật thì đi mua ly nước mía.',
    },
    {
      id: 'chapter-4',
      chapter: 4,
      title: 'Kinh Chuông Báo',
      text: 'Chuông reo, thí chủ tưởng cơ hội gọi tên. Bần tăng mở ra thì thấy nhóm chat một trăm hai mươi tám người đang hỏi trưa nay ăn gì.',
    },
    {
      id: 'chapter-5',
      chapter: 5,
      title: 'Kinh Deadline',
      text: 'Deadline không đốt người, chỉ đốt người chờ tới phút chót rồi tính lãi theo giờ. Bần tăng chờ lâu đến mức deadline phải tự gia hạn.',
    },
    {
      id: 'chapter-6',
      chapter: 6,
      title: 'Kinh Đồ Đa Năng',
      text: 'Thí chủ mua đồ đa năng để đỡ phải mua nhiều món. Về nhà mới biết nó cần thêm ba phụ kiện, một ổ cắm và một người biết dùng; vậy là mua một món, được cả bộ môn.',
    },
    {
      id: 'chapter-7',
      chapter: 7,
      title: 'Kinh Làm Màu',
      text: 'Ảnh cà phê và cuốn sách chưa mở được thí chủ gọi là bình yên. Hai ngàn lượt xem cũng gọi đó là bình yên; chỉ bần tăng gọi đó là chụp nhanh.',
    },
    {
      id: 'chapter-8',
      chapter: 8,
      title: 'Kinh Thầy Bán Khóa Học',
      text: 'Thầy dạy thí chủ kiếm mười tỷ bằng cách bán khóa học. Khóa học của thầy bán chạy thật, nên thầy không nói sai; chỉ có thí chủ chưa kịp giàu trước khi hết học phí.',
    },
    {
      id: 'chapter-9',
      chapter: 9,
      title: 'Kinh Về Đích',
      text: 'Đi hết tám mươi mốt kiếp nạn, bần tăng vẫn chưa thành Phật. Nhưng bần tăng đã học được cách ngủ đủ giấc giữa lúc núi lửa cháy; vậy là chuyến đi có lãi.',
    },
  ];

export const DICTATION_GAME_FINAL_SCRIPTURE: DictationGameFinalScripture = {
  id: 'final',
  title: 'Chân Kinh Tổng Kết',
  text: 'Tám mươi mốt kiếp nạn không làm bần tăng thành Phật. Nó chỉ chứng minh một điều: yêu quái nào rồi cũng có giờ nghỉ trưa; chân kinh là vậy, thí chủ đừng tìm thêm.',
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
  const missing = DICTATION_GAME_CHAPTER_SCRIPTURES.filter(
    (entry) => !opened.has(entry.id),
  );

  return {
    complete: missing.length === 0,
    openedChapters: DICTATION_GAME_CHAPTER_SCRIPTURES.length - missing.length,
    missingChapters: missing.map((entry) => entry.chapter),
    missingScriptureIds: missing.map((entry) => entry.id),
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
