/**
 * Tây Du Ký ngộ lines and scripture pages (v1.32, issue #122; story pass).
 *
 * Vietnamese content for the two reward tiers:
 *
 * - one deterministic ngộ line per tribulation, nine per chapter, keyed
 *   `ngo-1`…`ngo-81` and themed around that chapter's everyday story
 *   (office, relatives, communication, growing up);
 * - nine chapter scriptures (`chapter-1`…`chapter-9`) opened only when the
 *   chapter boss falls, plus one final page (`final`) that opens when the
 *   boss of 81 falls. Each page is a short story — paragraphs
 *   separated by a blank line — narrated by "bần tăng" with a recurring cast
 *   (anh Bát, anh Tĩnh, sếp, mẹ, dì Ba), closed by a one-line `moral` (tâm
 *   pháp) that the share PNG uses because the whole story does not fit.
 *
 * Tone: funny, satirical everyday philosophy in natural, familiar Vietnamese;
 * borrowing current social-media catchphrases ("+1 máy", "thua đời 1:0",
 * "deadline dí", "giả trân", "chữa lành"…) is welcome. Tâm pháp and ngộ are
 * deadpan jokes whose logic is "sai sai mà đúng": the lesson stays implied,
 * no lecture, only a few pages end warm, and a ngộ never gives away its
 * page's joke. No copyrighted IP, no real people or brands, no mockery of
 * Buddhism or scripture.
 *
 * Pure data + pure helpers: no Chrome, React or storage. The content is
 * authored here so the engine (profile.ts) only deals in ids.
 */

import {
  DICTATION_GAME_CHAPTER_COUNT,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  chapterNumberForTribulation,
} from './cadence';
import type {
  DictationGameChapter,
  DictationGameChapterScriptureId,
  DictationGameFinalScriptureId,
  DictationGameNgoId,
} from './data';
import { dictationGameVolumeIdPrefix } from './manifest';

export const DICTATION_GAME_NGO_MAX_LENGTH = 110;
export const DICTATION_GAME_SCRIPTURE_TITLE_MAX_LENGTH = 60;
/** A chapter/final page is a short story: 4–6 paragraphs, 700–2,400 chars. */
export const DICTATION_GAME_SCRIPTURE_TEXT_MIN_LENGTH = 700;
export const DICTATION_GAME_SCRIPTURE_TEXT_MAX_LENGTH = 2400;
export const DICTATION_GAME_SCRIPTURE_MIN_PARAGRAPHS = 4;
export const DICTATION_GAME_SCRIPTURE_MAX_PARAGRAPHS = 6;
/** The tâm pháp line: short enough for the share PNG body. */
export const DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH = 140;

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
  id: DictationGameChapterScriptureId;
  /** 1-based chapter number, matching the boss that drops it. */
  chapter: number;
  title: string;
  /** The story; paragraphs are separated by a blank line. */
  text: string;
  /** One-line tâm pháp closing the story; also the share PNG body. */
  moral: string;
};

export type DictationGameFinalScripture = {
  id: DictationGameFinalScriptureId;
  title: string;
  /** The story; paragraphs are separated by a blank line. */
  text: string;
  /** One-line tâm pháp closing the story; also the share PNG body. */
  moral: string;
};

/** A resolved page; `volume` is the number of the volume that holds it. */
export type DictationGameScripturePage =
  | ({
      kind: 'chapter';
      volume: number;
      chapterName: string;
    } & DictationGameChapterScripture)
  | ({ kind: 'final'; volume: number } & DictationGameFinalScripture);

/**
 * One volume's reward content, as the validator reads it (a
 * `DictationGameVolume` satisfies it). `number` picks the id prefix;
 * `chapters` lets the validator check every page against its volume's journey
 * data.
 */
export type DictationGameContent = {
  number: number;
  chapters: readonly DictationGameChapter[];
  ngos: readonly DictationGameNgo[];
  scriptures: readonly DictationGameChapterScripture[];
  final: DictationGameFinalScripture;
};

export type DictationGameFinalStatus = {
  /** Number of the volume these chapters belong to. */
  volume: number;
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
 * The 81 Quyển 1 ngộ lines in unlock order. Chapter boundaries are exactly
 * every nine entries; `DICTATION_GAME_NGOS` derives each line's id,
 * tribulation and chapter from its position.
 */
const NGO_TEXTS = [
  // Chặng 1 — Thạch Hầu Xuất Thế · Ma mới công sở: thử việc, làm quen, nhóm chat công ty
  'Thử việc nhận 85% lương. Bần tăng làm đúng 85% công việc, sếp bảo em tính toán quá.',
  'Gọi nhầm tên một anh suốt hai tuần, anh không sửa. Giờ cả phòng gọi anh bằng tên đó.',
  'Tới sớm nhất phòng để ghi điểm. Được giao giữ chìa khóa, từ nay tới muộn là cả phòng đứng ngoài.',
  'Mật khẩu wifi công ty phải hỏi ba người mới có. Chuyện riêng của từng người thì chưa hỏi đã có đủ.',
  '“Em mới vào nên chưa rõ ạ” dùng được hai tháng. Có anh vào bảy năm rồi vẫn còn dùng tốt.',
  'Bần tăng thay bình nước giùm một lần cho lễ phép. Từ hôm đó, hết nước là lỗi của bần tăng.',
  'Phỏng vấn hỏi điểm yếu, bần tăng đáp: quá cầu toàn. Làm một tuần, công ty tìm thêm được mấy cái nữa.',
  'Sếp bảo công ty là một gia đình. Đúng thật: về sớm là bị hỏi, xin tiền là cả nhà im lặng.',
  'Ký hợp đồng chính thức, cả phòng vỗ tay. Vỗ to nhất là người sắp bàn giao việc.',
  // Chặng 2 — Ngũ Hành Sơn · Để mai tính, động lực thoái hóa, sáng thứ Hai
  'Việc hôm nay chớ để ngày mai. Ngày mai còn phải làm việc của hôm qua, lấy đâu ra chỗ.',
  'Lười là không muốn làm. Bần tăng rất muốn làm, muốn từ tuần trước tới giờ.',
  'Thứ Hai dài bằng bốn ngày cộng lại. Thứ Bảy thì vừa ngủ trưa dậy đã thấy tối Chủ nhật.',
  'Tự đặt hạn sớm hai ngày cho chắc. Khổ nỗi người đặt là bần tăng, nên bần tăng biết hạn đó giả.',
  'Lập danh sách việc cần làm, dòng đầu ghi “lập danh sách”. Gạch được một dòng, nghỉ.',
  'Dậy sớm hơn một tiếng để có thêm thời gian. Có thêm đúng một tiếng ngồi buồn ngủ.',
  'Tải ứng dụng chống xao nhãng. Mười lăm phút nó gửi thông báo một lần, nhắc bần tăng tập trung.',
  'Bàn làm việc sạch nhất là vào ngày phải nộp báo cáo. Hôm đó bần tăng lau tới cả gầm bàn.',
  'Đặt bảy cái báo thức cách nhau năm phút. Cái nào cũng tưởng sáu cái kia sẽ lo.',
  // Chặng 3 — Cao Trang · Ra mắt, xem mắt, bao giờ cưới
  'Mẹ dặn tìm người hiền. Dẫn người hiền về, mẹ nói nhỏ: “Hiền quá, sau này ai cãi giùm con?”',
  'Ai cũng hỏi bao giờ cưới. Không ai hỏi cưới với ai, dù câu đó khó hơn nhiều.',
  'Bà mai khen cô này kín tiếng. Cà phê hai tiếng, kín thật, về tới nhà vẫn chưa biết giọng cô ra sao.',
  'Ra mắt nhà bạn gái, bần tăng giành rửa bát. Bác gái cản đúng một câu, rồi đưa thêm cái nồi.',
  'Hai mươi tuổi, tiêu chuẩn chọn người yêu có mười điều. Giờ còn hai: có thật, và chịu trả lời tin nhắn.',
  'Bàn độc thân ở đám cưới luôn được lên món sau cùng. Nhà hàng biết bàn này không ai phải về sớm.',
  'Hẹn hò qua mạng, hồ sơ ghi “thích du lịch”. Gặp rồi mới rõ: thích thôi, còn đi thì chưa.',
  'Bạn thân cưới, bần tăng khóc. Cả bàn cảm động. Thật ra vừa nhớ đây là đám thứ tư trong tháng.',
  'Đi ăn cưới mừng năm trăm, ăn hết ba trăm. Hai trăm còn lại là phí nghe hỏi bao giờ cưới.',
  // Chặng 4 — Lưu Sa Hà · Nhóm chat, đã xem không trả lời, mạng xã hội
  'Tắt thông báo nhóm gia đình một năm. Mở lại thì hai đứa em họ đã cưới, một đứa có con.',
  'Đang soạn tin thì thấy bên kia cũng đang soạn. Hai bên cùng dừng, nhường nhau, tới giờ chưa ai gửi.',
  'Crush nhắn “haha”. Bần tăng đếm: hai chữ ha. Hôm qua còn ba. Tình cảm đang nguội.',
  'Lướt mạng năm phút, học được cách làm bánh, sửa ống nước và cãi nhau. Mới dùng tới cái thứ ba.',
  'Đăng ảnh lúc tám giờ tối cho nhiều người thấy. Nhiều người thấy thật, và không ai nói gì.',
  'Bạn đăng “cần yên tĩnh một mình”. Bốn mươi người vào hỏi thăm. Bạn trả lời đủ bốn mươi.',
  'Nhóm lớp im ba năm, bỗng có đứa gõ “Chào cả lớp”. Cả lớp nín thở: cưới hay vay tiền đây.',
  'Quyết tâm cai mạng một tuần. Đăng bài thông báo cho mọi người biết, rồi ngồi canh xem ai thả tim.',
  'Mẹ gửi tin nhắn thoại bốn phút. Nghe tới phút thứ tư mới ra nội dung: “Gọi lại cho mẹ.”',
  // Chặng 5 — Hỏa Diệm Sơn · Deadline, sếp, họp hành, tăng ca
  '“Gấp lắm em” là đã trễ từ hôm qua. “Rất gấp” là khách dặn từ tháng trước, giờ sếp mới nhớ.',
  'Họp một tiếng để tìm người nhận việc. Việc đó làm mất hai mươi phút.',
  'Ở lại muộn để gây ấn tượng với sếp. Sếp về từ ba giờ, chỉ có bác bảo vệ là ấn tượng.',
  'Góp ý ẩn danh, sếp đọc to trước cả phòng rồi nhìn bần tăng. Cả phòng có mình bần tăng viết đủ dấu câu.',
  'Sếp bảo em phải nghĩ khác đi. Bần tăng nghĩ khác. Sếp bảo khác kiểu giống anh cơ.',
  'Khách bảo “làm đơn giản thôi em”. Đơn giản là từ phức tạp nhất trong ngành này.',
  'Email mở đầu bằng “Như đã trao đổi” là để nhắc nhẹ: hôm họp anh có ngồi đó, và có gật đầu.',
  'Muốn biết mình có rảnh không thì hỏi sếp. Sếp luôn biết trước mình.',
  'Viết “em gửi lại ạ” là đang giận. Viết “như em đã gửi hôm trước” là giận lắm rồi.',
  // Chặng 6 — Ba Tiêu Động · Tết, họ hàng hỏi han, con nhà người ta
  'Con nhà người ta giỏi đủ thứ. Có điều chưa ai gặp, kể cả người ta.',
  'Quanh năm không ai nhớ bần tăng làm nghề gì. Tết về, nhà nào cũng có cái máy tính chờ sửa.',
  'Mua chậu quất bớt được ba chục, trả năm chục tiền chở. Vẫn vui cả ngày, vì đã trả giá thắng.',
  'Dì khen dạo này trông chững chạc. Bần tăng soi gương cả buổi, chắc dì nói cái bụng.',
  'Lì xì cho cháu, cháu đưa mẹ giữ giùm. Hồi nhỏ bần tăng cũng gửi mẹ giữ giùm, tới giờ mẹ vẫn giữ.',
  'Mùng Một nói toàn lời hay để hên cả năm. Mùng Hai thua lô tô, cả nhà nói năng bình thường trở lại.',
  'Con nhà người ta cũng sợ Tết. Vì con nhà người ta cũng có một con nhà người ta khác.',
  'Bánh chưng mùng Một ai cũng khen. Tới mùng Bảy, nhà nào cũng rất muốn tặng nhà bên.',
  'Về quê, mẹ bảo gầy. Lên phố, cái cân bảo mập. Bần tăng tin mẹ, cái cân có nuôi mình ngày nào đâu.',
  // Chặng 7 — Bạch Cốt Động · Giao tiếp giả trân, xã giao, sống ảo
  'Khen “dạo này trẻ ra”. Người được khen vui cả ngày, quên hỏi: vậy trước đó trông thế nào?',
  'Gặp người quen trong thang máy, hai bên cùng cắm mặt vào điện thoại. Máy bần tăng hết pin từ trưa.',
  'Bạn bảo hôm nào rảnh cứ qua nhà chơi. Hôm đó rảnh, bần tăng qua thật. Cả nhà hoảng.',
  'Sếp kể chuyện cười cũ, cả phòng cười. Bần tăng cười trễ nửa giây, bị gọi vào hỏi dạo này có tâm sự gì.',
  'Khen áo đẹp, người ta bảo đồ cũ. Khen đồ cũ bền, người ta bảo mới mua. Từ nay chỉ khen thời tiết.',
  'Món nóng bưng ra, cả bàn chụp ba mươi tấm. Trong ảnh khói bốc nghi ngút, ngoài đời nguội rồi.',
  'Bạn bảo cứ nói thật đi, không giận đâu. Bần tăng nói thật. Giờ bần tăng có thêm một người bạn cũ.',
  'Giành trả tiền là môn cần kỹ thuật: giành đủ mạnh cho người ta thấy, đủ chậm để mình thua.',
  'Chúc “thành công nha” là hết chuyện để nói. Chúc “giữ sức khỏe nha” là đang muốn về.',
  // Chặng 8 — Tiểu Lôi Âm · Thầy chữa lành, khóa học làm giàu
  'Thầy dạy sống không cần tiền. Học phí nhận cả tiền mặt lẫn chuyển khoản.',
  'Học xong khóa làm giàu, bần tăng biết chắc được một cách làm giàu: mở khóa làm giàu.',
  'Khóa “Dậy năm giờ sáng” tặng kèm khóa “Ngủ đủ tám tiếng”. Cả hai lớp đều học lúc mười giờ đêm.',
  'Thầy hỏi ai muốn tự do tài chính, cả phòng giơ tay. Thầy đếm số tay, nhân với học phí.',
  'Dán ảnh biệt thự lên tường để hút nó về. Hai năm sau, bần tăng rất thân với cái ảnh.',
  'Mua sách “Sống tối giản”, trọn bộ sáu cuốn, có hộp đựng riêng.',
  'Thầy bảo hãy lắng nghe cơ thể. Bần tăng lắng nghe. Cơ thể bảo: bún bò.',
  'Vào rừng tìm sự yên tĩnh. Yên tĩnh thật, nghe rõ từng tin nhắn công ty.',
  'Thầy nói trong mỗi người có một tỷ phú đang ngủ. Của bần tăng ngủ say quá, gọi mãi không dậy.',
  // Chặng 9 — Linh Sơn · Tuổi băm, sức khỏe, nghĩ nhiều, làm người lớn
  'Hồi nhỏ bị phạt mới phải đi ngủ sớm. Giờ được đi ngủ sớm là phần thưởng, mà không ai phát.',
  'Qua ba mươi tuổi, hắt hơi cũng phải chọn tư thế.',
  'Đêm nằm trên giường thì tỉnh như sáo. Sáng ra, vẫn cái giường đó, tự nhiên êm lạ thường.',
  'Đóng tiền phòng tập nguyên năm cho có động lực. Sau một năm, phòng tập khỏe hẳn ra.',
  'Hồi nhỏ được cho kẹo là vui. Giờ thấy nước rửa bát giảm giá, bần tăng vui y như vậy.',
  'Hồi nhỏ té thì khóc cho mẹ nghe. Giờ té là đứng dậy liền, nhìn quanh xem có ai thấy không.',
  'Bác sĩ dặn bớt căng thẳng. Bần tăng ghi vào lịch, tới hạn chưa bớt được, càng căng thẳng.',
  'Cất giấy tờ quan trọng vào chỗ thật an toàn. An toàn tới mức giờ bần tăng cũng tìm không ra.',
  'Đủ tám mươi mốt kiếp nạn rồi, bần tăng xin nghỉ bù. Trên đó bảo: để kiếp sau tính.',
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
      title: 'Kinh Thử Việc',
      text: [
        'Kiếp này bần tăng tu ở công ty. Ngày đầu đi làm, bần tăng mặc sơ mi trắng ủi hai lần, tới sớm bốn mươi phút. Bác bảo vệ nhìn từ đầu đến chân: “Phỏng vấn hả con?” Bần tăng khoe được nhận rồi. Bác hạ giọng: “Vậy hỏi giùm bác, tất niên có phần bảo vệ không nha.” Bần tăng hứa liền. Người mới có một điểm rất đáng quý: cái gì cũng dám hứa, vì chưa biết gì.',
        'Chín rưỡi, chị nhân sự dẫn đi chào từng bàn. Anh Bát ngồi cạnh cửa sổ, đang nhai bánh mì, dặn có gì cứ hỏi anh. Bần tăng hỏi ngay nhà vệ sinh ở đâu, anh bảo cái đó hỏi chị nhân sự. Anh Tĩnh ngồi góc trong, đeo tai nghe, gật đầu đúng một cái. Làm lâu mới biết, hôm đó anh Tĩnh đang rất cởi mở.',
        'Mười giờ, tên bần tăng hiện lên trong nhóm chat công ty. Chưa kịp gõ lời chào đã có ba tin nhắn riêng: in giùm chị bộ hồ sơ, đặt giùm anh phần cơm, em biết sửa máy in không. Bần tăng đáp dạ không. Buổi sáng thì không biết. Buổi chiều thì biết, vì bộ hồ sơ của chị kẹt trong đó.',
        'Hỗn Thế Ma Vương ngày xưa thấy động Thủy Liêm vắng chủ là dọn vào chiếm. May mà Ngộ Không về kịp, nhổ nắm lông thổi một cái, ra mấy trăm khỉ con đánh phụ. Công ty cũng có phép đó, có điều thổi ngược: mấy trăm việc thổi vào một người. Cuối ngày sếp hỏi cảm nhận, bần tăng thật thà: “Dạ việc cũng nhẹ ạ.” Mắt sếp sáng lên: “Vậy em nhận luôn phần của bạn vừa nghỉ nha.” Bần tăng nhìn xuống bàn mình. Hèn gì ở đó có sẵn một chậu cây đang héo.',
        'Hết hai tháng, bần tăng được ký hợp đồng. Anh Bát bắt tay, vẻ mặt chia buồn. Bản mô tả công việc vẫn năm dòng như cũ, chỉ có dòng “và các việc khác theo phân công” là phải in sang trang hai. Bần tăng in được ngay, máy in giờ sợ bần tăng lắm. Còn chậu cây, hai tháng không ai nhớ tưới, vậy mà vẫn héo đúng mức cũ, không hơn không kém. Cả phòng bảo nó hợp với chỗ này.',
      ].join('\n\n'),
      moral: 'Đừng bao giờ khen việc nhẹ. Việc nghe thấy, nó nặng lên liền.',
    },
    {
      id: 'chapter-2',
      chapter: 2,
      title: 'Kinh Để Mai',
      text: [
        'Tối Chủ nhật, bần tăng viết kế hoạch đổi đời: sáu giờ chạy bộ, bảy giờ đọc sách, tám giờ tới công ty, mặt mày rạng rỡ. Viết xong còn kẻ khung, tô ba màu, chụp đăng lên mạng. Mười hai người thả tim. Thấy đời đã đổi được kha khá, bần tăng yên tâm đi ngủ lúc hai giờ sáng.',
        'Sáu giờ, báo thức reo. Bần tăng dời chạy bộ sang mai vì trời lạnh. Hôm đó ngoài đường ba mươi hai độ, nhưng trong phòng đang bật máy lạnh, nên nói vậy cũng không sai. Bảy giờ hai mươi mới bật dậy, đánh răng một tay, tay kia đi tìm chiếc vớ còn lại. Tính ra cũng có vận động.',
        'Tới công ty, sếp nhắn: “Báo cáo quý tới đâu rồi em?” Bần tăng nhớ ra file đó tạo từ tháng trước, bên trong có một cái tiêu đề rất đẹp và chữ “Ý chính” kèm dấu hai chấm. Bần tăng trả lời: “Dạ em đang làm rồi ạ.” Trả lời xong mới mở file, để khỏi mang tiếng nói dối.',
        'Hắc Phong Quái ngày xưa thấy chùa cháy, vội chạy sang cứu. Tới nơi gặp tấm áo cà sa đẹp quá, nó ôm áo về nhà, quên luôn đám cháy. Ba giờ chiều, báo cáo đang cháy, bần tăng lên mạng tìm đúng một con số. Gặp một video dọn căn nhà mười năm chưa dọn. Rồi một video nấu phở trên núi. Rồi một video dạy cách chống trì hoãn, xem hai lần cho thấm. Lúc ngẩng lên, cả phòng đã về hết, chỉ còn anh Tĩnh đứng chờ tắt đèn. Con số thì vẫn chưa tìm ra.',
        'Tối đó bần tăng lại viết kế hoạch đổi đời, hẹn từ thứ Hai tuần sau, vì tuần này lỡ rồi. Lúc cất vào ngăn kéo mới thấy trong đó có sẵn bốn mươi sáu tờ y như vậy, tờ nào cũng tô ba màu. Gần một năm trời, đây là việc duy nhất bần tăng làm đều đặn, chưa trễ tuần nào.',
      ].join('\n\n'),
      moral:
        'Không có ai lười cả. Chỉ là có quá nhiều việc không quan trọng cần làm gấp.',
    },
    {
      id: 'chapter-3',
      chapter: 3,
      title: 'Kinh Bao Giờ Cưới',
      text: [
        'Mười giờ tối mẹ gọi, giọng nhẹ như gió: “Cuối tuần về nhà nha con, có cô bạn mẹ ghé chơi, tiện dẫn theo con gái.” Nghe chữ “tiện” là bần tăng biết chuyện này đã lên lịch từ lâu. Mẹ dặn thêm: nhớ cạo râu, mặc cái áo xanh mẹ ủi rồi, và cứ tự nhiên như bình thường.',
        'Trư Bát Giới ngày xưa làm rể Cao Lão Trang, cày ruộng một mình bằng cả đội, không than một câu, vậy mà vẫn bị chê ăn nhiều. Bần tăng rút kinh nghiệm, ngồi vào bàn chỉ gắp rau. Mẹ cô gái lo lắng hỏi: “Sao ăn ít vậy con, trong người có bệnh gì không?” Vậy là ăn nhiều hay ăn ít cũng bị chê, chỉ khác ở chỗ ăn nhiều thì no.',
        'Phần hỏi đáp diễn ra rất suôn sẻ, vì hai người trong cuộc không phải nói gì. Bác hỏi lương, mẹ trả lời giùm, có cộng thêm hai triệu. Mẹ hỏi con bé biết nấu ăn không, bác đáp nấu ngon lắm. Cô gái quay sang nhìn mẹ mình, ngạc nhiên thấy rõ. Nửa tiếng sau, hai bà mẹ đã cực kỳ hợp nhau, đang bàn tới chuyện ai trông cháu ngày nào.',
        'Rồi hai mẹ rủ nhau xuống bếp gọt trái cây, gọt rất lâu và rất im lặng. Cô gái nói nhỏ: “Em có người yêu rồi, mà mẹ em chưa biết.” Bần tăng đáp: “Anh thì chưa có, mà mẹ anh biết rõ.” Dưới bếp có tiếng rơi cái đĩa. Hai bên thống nhất sẽ báo lại là không hợp tuổi. Tối đó mẹ không nhắc gì tới cái đĩa, chỉ mở lịch ra coi, bảo hai tuổi này hợp nhất trong mười năm trở lại đây.',
        'Tháng sau có thiệp cưới. Cô dâu là cô gái hôm đó, chú rể là người mà giờ mẹ cô đã biết. Bần tăng được xếp vào bàn các bạn chưa vợ, ngay cạnh cái loa. Bác bàn bên nghiêng qua, cố hét cho to hơn nhạc: “Chừng nào tới lượt cháu?” Đúng lúc đĩa tôm xoay tới trước mặt. Bần tăng lễ phép gắp con to nhất: “Dạ, tới rồi đây ạ!”',
      ].join('\n\n'),
      moral: 'Duyên chưa tới thì đừng ép. Tôm tới thì gắp liền.',
    },
    {
      id: 'chapter-4',
      chapter: 4,
      title: 'Kinh Đã Xem',
      text: [
        'Nhóm chat gia đình có ba mươi hai người, bốn thế hệ và một tấm hoa sen. Năm giờ sáng nào bác Hai cũng gửi hoa sen, kèm lời chúc cả nhà ngày mới an lành. Thả tim trước tám giờ là đứa có hiếu. Sau tám giờ là đứa bận. Còn không thả thì tới đám giỗ cả họ xúm lại hỏi thăm sức khỏe, vì tưởng có chuyện.',
        'Bữa nọ bác gửi bài “Nước chanh muối chữa mười bảy bệnh”. Bần tăng soạn ba dòng góp ý, đọc lại thấy hỗn, xóa. Soạn lại cho nhẹ hơn, đọc lại thấy giống đồng ý, lại xóa. Đầu bên kia, bác Hai nhìn dòng chữ “đang soạn tin” suốt hai mươi phút, sốt ruột gọi thẳng: “Con đang chép lại công thức hả?” Bần tăng dạ. Hôm sau nhà bần tăng nhận được mười ký chanh.',
        'Sông Lưu Sa của Sa Tăng rộng tám trăm dặm, nước lạ tới mức thả cọng lông ngỗng xuống cũng chìm. Nhóm chat công ty dùng chung loại nước đó. Sáng nay sếp thả xuống một câu: “Ai làm báo cáo tuần?” Ngay sau đó anh Bát hỏi ai uống trà sữa. Ba mươi bảy tin “+1 máy” đổ xuống, câu của sếp chìm không kịp sủi bọt. Dưới đáy chỉ có mình anh Tĩnh nhìn thấy. Anh Tĩnh xưa nay cái gì cũng thấy, và xưa nay cũng không nói.',
        'Tối, crush nhắn: “Ăn gì chưa?” Bần tăng đang canh nồi mì, định bụng ăn xong sẽ trả lời cho tử tế. Mười phút sau có thêm chữ “Ok”. Năm phút nữa, thêm một dấu chấm, đứng một mình. Bần tăng bỏ nồi mì chạy ra gọi điện, xin lỗi liền bảy phút. Crush bảo có giận gì đâu, dấu chấm là lỡ tay. Quay vào bếp, mì đã nở thành bánh canh.',
        'Đêm đó bần tăng nằm nghĩ mãi về dấu chấm, cầm máy tới gần sáng. Đúng năm giờ, hoa sen hiện lên, bần tăng thả tim trong một giây. Bác Hai xúc động nhắn cả nhóm: “Có đứa dậy sớm nhất nhà nè, mấy đứa kia học tập đi.” Ba mươi người thả tim. Bần tăng khiêm tốn không trả lời, đi ngủ.',
      ].join('\n\n'),
      moral:
        'Đã xem mà không trả lời thì bị giận. Rút kinh nghiệm, lần sau đừng xem.',
    },
    {
      id: 'chapter-5',
      chapter: 5,
      title: 'Kinh Deadline',
      text: [
        'Bốn giờ năm mươi chiều thứ Sáu, bần tăng đã cất sạc, đeo balo một bên vai, mũi giày hướng ra cửa. Điện thoại rung. Sếp nhắn đúng ba chữ: “Em rảnh không?” Bần tăng quay sang cầu cứu anh Bát. Cái ghế của anh còn đang xoay, người thì đã xuống tới hầm xe.',
        'Việc nhỏ xíu: khách muốn màu xanh tươi hơn một chút. “Không gấp đâu em, thứ Hai cũng được.” Ba phút sau: “Hay tối Chủ nhật cho anh xem trước nha.” Thêm một phút: “Mà em đang ngồi đó thì làm luôn đi.” Bần tăng xin đính chính là mình đang đứng. Sếp bảo vậy em ngồi xuống.',
        'Lửa Hỏa Diệm Sơn ngày xưa, quạt một cái thì bốc cao, quạt ba cái thì cháy xém lông chân, tại cầm trúng cây quạt giả. Sửa bài cho khách cũng y như vậy. Đổi màu xanh, khách thấy chữ bị nhỏ. Phóng to chữ, khách thấy cái hình bị chật. Dời cái hình, khách hỏi sao màu xanh nhìn lạ vậy em.',
        'Bảy giờ tối gửi “final”. Tám rưỡi, “final_sua”. Mười giờ, “final_sua_lan3_CHOT”. Nửa đêm là “final_that_su_lan_cuoi_em_xin”. Cả phòng còn mỗi anh Tĩnh. Anh không nói gì, mở ngăn kéo, đẩy sang một gói mì. Trên gói mì ghi sẵn tên bần tăng, đề ngày tuần trước. Anh Tĩnh biết trước thứ Sáu này thể nào cũng tới.',
        'Sáng thứ Hai khách gọi, giọng rất vui: bên anh họp rồi, vẫn thấy bản đầu tiên là đẹp nhất. Sếp quay sang hỏi: “Em còn giữ bản đầu không?” Bần tăng còn. Nó tên là “nhap_xau_dung_gui”. Bần tăng đổi tên nó thành “final”, gửi đi, và được cả hai bên khen là dạo này tiến bộ rõ rệt.',
      ].join('\n\n'),
      moral:
        'Không có bản cuối cùng. Chỉ có bản mà mọi người đã quá mệt để sửa tiếp.',
    },
    {
      id: 'chapter-6',
      chapter: 6,
      title: 'Kinh Họ Hàng',
      text: [
        'Hai mươi tám Tết, bần tăng về quê với một balo quần áo và ba câu trả lời luyện sẵn trên xe. Hỏi lương thì “dạ đủ sống”. Hỏi bồ thì “dạ đang tìm hiểu”. Hỏi gì khác thì “dạ sang năm ạ”. Cô ngồi ghế bên nghe bần tăng lẩm nhẩm suốt ba tiếng, lúc xuống xe còn chúc: “Phỏng vấn tốt nha con.”',
        'Thiết Phiến Công Chúa có cây quạt Ba Tiêu, phẩy một cái là người ta bay mấy vạn dặm. Dì Ba ngồi ngay cửa, tay cũng cầm quạt, đang quạt than nướng bánh tráng. Dì phẩy câu đầu: “Lương nhiêu rồi?” Bần tăng đứng vững: “Dạ đủ sống.” Dì phẩy câu nữa: “Đủ sống tới ngày mấy?” Bần tăng bay ra tới chuồng gà.',
        'Vào mâm, cả họ so nhau theo khu vực. Bàn trên so xe, bàn giữa so con, bàn dưới so xem ai bị hỏi nhiều hơn. Chị họ dẫn đầu với mười một lần “bao giờ cưới”. Đứa em mới đi làm được bảy lần “lương nhiêu”. Bần tăng đang đứng thứ ba thì bác Năm nhìn sang: “Sao dạo này đen vậy con?” Câu này hiếm, tính gấp đôi. Bần tăng vọt lên hạng nhì.',
        'Tới màn lì xì, bần tăng cho thằng cháu năm trăm. Nó mở ra đếm ngay tại chỗ, rồi ngước lên hỏi rất thật lòng: “Cho con nhiều vậy, chú còn đủ sống không chú?” Cả nhà im phăng phắc. Dì Ba ngừng quạt, nhìn thằng bé, ánh mắt của người vừa tìm được truyền nhân.',
        'Chiều mùng Bốn, dì tiễn ra tận cổng, nhét vào balo hai đòn bánh tét, hũ dưa hành với nửa con gà, tranh thủ hỏi thêm mấy câu cho đủ dùng cả năm. Xe mới qua khỏi cây cầu đầu làng, điện thoại đã báo tin nhắn của dì. Bần tăng thuộc bài, trả lời liền: “Dạ sang năm ạ.” Gửi xong mới đọc lại câu hỏi. Dì hỏi: “Lên xe chưa con?”',
      ].join('\n\n'),
      moral:
        'Câu hỏi của họ hàng giống bánh tét: không ăn thì bị ép, ăn rồi thì được gói thêm mang về.',
    },
    {
      id: 'chapter-7',
      chapter: 7,
      title: 'Kinh Giả Trân',
      text: [
        'Thứ Bảy, bần tăng đi đám cưới bạn cấp ba. Vừa bước vào sảnh, một chị lao tới ôm chầm: “Trời ơi lâu quá! Nhớ ghê luôn á!” Bần tăng ôm lại, bảo nhớ lắm luôn, trong đầu lục danh bạ từ mẫu giáo tới đại học, không ra ai. Chị hỏi còn làm chỗ cũ không. Bần tăng đáp: “Cũng cũng.” Chị gật gù ra vẻ hiểu. Rõ ràng chị cũng không biết chỗ cũ là chỗ nào.',
        'Bạch Cốt Tinh ngày xưa biến ba lần, khi là cô gái, khi là bà lão, khi là lão già chống gậy, lần nào hỏi thăm cũng ngọt. Sảnh cưới này có cả trăm người biết phép đó. Đang than mệt với nhau trong góc, thấy ống kính quay tới là rạng rỡ. Ống kính đi qua, than tiếp đúng chỗ đang dở.',
        'Vào bàn, một anh nâng ly: “Thằng này hồi xưa quậy nhất lớp nè!” Cả bàn cười ồ, thi nhau kể ba chuyện quậy của bần tăng. Bần tăng hồi xưa làm lớp phó lao động, cả đời quậy đúng ly cà phê. Vậy mà nghe một hồi, thấy tuổi thơ mình cũng vui thật. Bần tăng góp thêm chuyện thứ tư, bịa từ đầu tới cuối. Hai người vỗ đùi bảo nhớ rõ.',
        'Tới lúc chụp hình chung, bần tăng đứng sát chú rể, cười hết cỡ. Chụp xong mới ngước lên nhìn tấm bảng sau lưng. Tên cô dâu lạ. Tên chú rể cũng lạ. Đám cưới bạn bần tăng ở sảnh bên cạnh. Phong bì đã bỏ, súp đã ăn, tuổi thơ cũng vừa có thêm một bộ mới. Cả bàn tiễn bần tăng ra tận cửa, dặn đi dặn lại là nhớ giữ liên lạc.',
        'Bần tăng chạy sang sảnh bên. Vừa tới cửa, một chị khác lao tới ôm chầm: “Trời ơi lâu quá! Nhớ ghê luôn á!” Lần này thì đúng đám. Bần tăng nhìn thật kỹ. Vẫn không nhớ ra là ai.',
      ].join('\n\n'),
      moral:
        'Quên tên nhau không sao. Miễn hai bên cùng quên thì vẫn tính là thân.',
    },
    {
      id: 'chapter-8',
      chapter: 8,
      title: 'Kinh Chữa Lành',
      text: [
        'Xong cái quý căng nhất năm, bần tăng xin nghỉ ba ngày đi chữa lành. Chuẩn bị rất kỹ: lưu bốn mươi quán cà phê nhìn ra đồi thông, mua áo len màu be, đăng một câu “Tạm biệt ồn ào, mình đi tìm lại chính mình”. Năm mươi người thả tim. Sếp bình luận: “Tìm được thì thứ Hai dẫn về họp luôn nha em.”',
        'Đồi thông đông như hội chợ. Muốn chụp một tấm “một mình giữa thiên nhiên” thì phải lấy số, bần tăng số năm mươi hai. Tới lượt, bần tăng đứng đúng vạch sơn, nhìn xa xăm về phía nhà xe, chụp ba tấm rồi nhường chỗ cho người sau, cũng áo len màu be. Quán gửi nhầm ảnh của người đó. Bần tăng đăng luôn, hai hôm sau mới biết không phải mình.',
        'Tiểu Lôi Âm ngày xưa dựng lên y hệt Lôi Âm thật, chỉ khác chữ “Tiểu” viết nhỏ, mà người đang mệt thì ít ai đọc chữ nhỏ. Tối đó bần tăng vào dự buổi “khai mở năng lượng miễn phí”. Thầy nói giọng rất trầm: “Con không nghèo. Con đang chặn dòng tiền của chính con.” Cả phòng khóc. Khóc xong mới thấy góc tờ rơi có hàng chữ bé xíu: miễn phí phần chặn, phần khai thông ba triệu chín. Dòng tiền của bần tăng thông ngay tại chỗ, chảy một mạch về phía thầy.',
        'Ngày cuối trời mưa, hết chỗ để đi. Bần tăng nằm trong phòng ngủ mười tiếng, dậy đi xuống chợ ăn bát bánh căn, ngồi nghe bà bán hàng mắng con mèo. Không ai dạy hít vào thở ra, tự nhiên thấy khỏe hẳn. Bần tăng định chụp lại khoảnh khắc đó thì máy hết pin. Thế là khỏe thêm chút nữa.',
        'Về nhà cộng sổ, cả chuyến dùng được đúng hai thứ: bát bánh căn và giấc ngủ, mà ở nhà thì có sẵn cái giường. Sáng thứ Hai, bần tăng bật lại thông báo nhóm công ty. Bốn trăm tin. Vết thương mở ra đúng chỗ cũ. Sếp hỏi thăm: “Sao, tìm được chính mình chưa em?” Bần tăng đáp: “Dạ rồi. Nó xin nghỉ thêm hai ngày.”',
      ].join('\n\n'),
      moral:
        'Đi tìm chính mình thì nhớ xin nghỉ dư vài hôm, lỡ gặp rồi mà nó không chịu về.',
    },
    {
      id: 'chapter-9',
      chapter: 9,
      title: 'Kinh Làm Người Lớn',
      text: [
        'Sáng sinh nhật ba mươi, bần tăng trở mình, nghe lưng kêu một tiếng “rắc”. Không ngã, không khiêng gì, chỉ trở mình. Bần tăng nằm im chờ xem còn tiếng nào nữa không. Còn. Hồi nhỏ cứ mong lớn cho mau để được ăn kem mà không ai cấm. Giờ không ai cấm thật, chỉ có cái răng cấm là cấm.',
        'Cả ngày hôm đó bần tăng làm toàn việc người lớn: đóng tiền điện, đi khám răng, cất hóa đơn vào ngăn kéo để không bao giờ mở ra nữa. Chiều, thợ sửa máy giặt tới, đứng ngoài cửa hỏi vọng vào: “Nhà có người lớn không em?” Bần tăng quay vào trong tìm một lượt. Không có ai.',
        'Lục Nhĩ Mi Hầu ngày xưa giống Ngộ Không tới từng sợi lông, hai bên dắt nhau đi khắp trời đất mà không ai phân biệt nổi. Hai giờ sáng, trên giường bần tăng cũng có hai bần tăng như vậy. Một người đòi ngủ. Người kia có tới sáu cái tai, nghe được cả chuyện đã qua: “Còn nhớ hôm mình gọi cô giáo bằng mẹ không?” Người đòi ngủ ngồi bật dậy. Từ lúc đó thì hết phân biệt nổi, cả hai cùng đỏ mặt.',
        'Sáng hôm sau mẹ gọi, bảo hôm qua bận quá quên mất sinh nhật con. Bần tăng than một hơi: đau lưng, mất ngủ, ba mươi tuổi chưa có gì trong tay. Mẹ nghe hết rồi nói: “Hồi mẹ ba mươi, nhà chưa có tủ lạnh, mà con cũng chưa có.” Bần tăng hỏi hồi đó mẹ có lo không. Mẹ bảo lo chứ, có điều sáu giờ phải ra chợ, nên lo tới năm rưỡi là nghỉ.',
        'Tối đó bần tăng nhắn anh Bát với anh Tĩnh: “Đi ăn lẩu không?” Anh Bát trả lời sau ba giây: “+1 máy, anh đang đứng ở quán rồi.” Nửa tiếng sau, anh Tĩnh gửi đúng một chữ: “Đi.” Lúc đó anh đã ngồi đối diện bần tăng, ăn xong hai bát. Về nhà, bần tăng ngủ một mạch. Hai giờ sáng, não vẫn mở họp như thường lệ. Có điều lần này không ai tới dự.',
      ].join('\n\n'),
      moral:
        'Trưởng thành là đau lưng không cần lý do, và rủ nhau đi ăn lẩu cũng không cần lý do.',
    },
  ];

export const DICTATION_GAME_FINAL_SCRIPTURE: DictationGameFinalScripture = {
  id: 'final',
  title: 'Chân Kinh Tổng Kết',
  text: [
    'Đi hết tám mươi mốt kiếp nạn, bần tăng tới được Linh Sơn, cùng hai đồng nghiệp, một chiếc xe máy và một đại đồ đệ ngày nào cũng ngồi nghe chép. Không thấy mây ngũ sắc. Chỉ thấy bãi giữ xe, quầy tiếp nhận và cái máy bốc số. Bần tăng bốc trúng số tám mươi hai. Màn hình đang gọi số bốn. Anh Bát liền đi hỏi gần đây có gì ăn.',
    'Tới lượt, bần tăng nhận một chồng kinh bọc vải vàng, dày như hồ sơ quyết toán. Ra tới cổng, sốt ruột quá, bần tăng mở trang đầu. Trắng. Trang hai cũng trắng. Lật hết cả chồng, không có lấy một chữ. Anh Bát tái mặt: “Hay lúc nãy mình quên bấm lưu?” Anh Tĩnh cầm một tờ soi ra nắng, ngắm rất lâu, rồi nói câu dài nhất đời mình: “Giống báo cáo tuần của anh Bát.”',
    'Bần tăng quay vào hỏi cho ra lẽ. Cô ở quầy giải thích, đây là bản quý nhất, từ trước tới giờ chưa bị ai góp ý. Muốn đổi sang bản có chữ thì cũng được, bốc số lại từ đầu. Cả nhóm cùng quay sang nhìn cái máy bốc số. Nhìn xong, ai cũng thấy bản trắng này thật ra rất đẹp.',
    'Đường về, bần tăng ngồi giở lại từng trang. Trang nào cũng trắng, vậy mà nhìn vào lại thấy đủ thứ: chậu cây héo, bốn mươi bảy tờ kế hoạch tô ba màu, con tôm to nhất bàn, tấm hoa sen lúc năm giờ sáng, dì Ba cầm quạt, tấm hình cười hết cỡ bên một chú rể lạ hoắc. Đại đồ đệ thấy sư phụ ngồi cười một mình với xấp giấy trắng, lịch sự không hỏi.',
    'Sáng thứ Hai, bần tăng đi làm lại, đặt chồng kinh lên bàn sếp, báo cáo chuyến công tác tám mươi mốt kiếp nạn. Sếp lật từ đầu tới cuối, gật gù: “Được đó em, rất gọn. Có điều sửa lại giùm anh trang ba.” Bần tăng nhìn trang ba. Trắng tinh. Bần tăng đáp: “Dạ, em đang sửa rồi ạ.”',
  ].join('\n\n'),
  moral:
    'Kinh trắng tinh mà sếp vẫn tìm ra chỗ cần sửa. Vậy mới gọi là chân kinh.',
};

/** Split a page's story into its trimmed, non-empty paragraphs. */
export function dictationGameScriptureParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

/**
 * Structural/content guard for one volume's pages
 * (`validateDictationGameVolumes` runs it for every shipped volume). Pure so
 * tests can pass a broken copy and assert every rule. Expected ids carry the
 * volume prefix. Returns an empty list when clean.
 */
export function validateDictationGameContent(
  content: DictationGameContent,
): string[] {
  const issues: string[] = [];
  const expectedNgoCount = DICTATION_GAME_JOURNEY_TRIBULATIONS;
  const expectedChapterCount = DICTATION_GAME_CHAPTER_COUNT;
  const prefix = dictationGameVolumeIdPrefix(content.number);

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
    const expectedId = `${prefix}ngo-${tribulation}`;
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
    const expectedId = `${prefix}chapter-${chapterNumber}`;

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
    if (content.chapters[index] === undefined) {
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
    issues.push(
      ...validateScriptureStory(`chapter-${chapterNumber}`, scripture),
    );
  });

  const expectedFinalId = `${prefix}final`;
  if (content.final.id !== expectedFinalId) {
    issues.push(
      `final page must have id ${expectedFinalId}, got ${content.final.id}`,
    );
  }
  if (content.final.title.trim().length === 0) {
    issues.push('final page has no title');
  }
  issues.push(...validateScriptureStory('final page', content.final));

  const blob = [
    ...content.ngos.map((ngo) => ngo.text),
    ...content.scriptures.flatMap((scripture) => [
      scripture.title,
      scripture.text,
      scripture.moral,
    ]),
    content.final.title,
    content.final.text,
    content.final.moral,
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

/** Story shape shared by chapter and final pages: length, paragraphs, moral. */
function validateScriptureStory(
  label: string,
  page: { text: string; moral: string },
): string[] {
  const issues: string[] = [];
  if (page.text.trim().length === 0) {
    issues.push(`${label} has no text`);
    return issues;
  }
  if (page.text.trim() !== page.text) {
    issues.push(`${label} text must be trimmed`);
  }
  if (page.text.length < DICTATION_GAME_SCRIPTURE_TEXT_MIN_LENGTH) {
    issues.push(
      `${label} must be at least ${DICTATION_GAME_SCRIPTURE_TEXT_MIN_LENGTH} characters`,
    );
  }
  if (page.text.length > DICTATION_GAME_SCRIPTURE_TEXT_MAX_LENGTH) {
    issues.push(
      `${label} must be at most ${DICTATION_GAME_SCRIPTURE_TEXT_MAX_LENGTH} characters`,
    );
  }
  const paragraphs = dictationGameScriptureParagraphs(page.text).length;
  if (
    paragraphs < DICTATION_GAME_SCRIPTURE_MIN_PARAGRAPHS ||
    paragraphs > DICTATION_GAME_SCRIPTURE_MAX_PARAGRAPHS
  ) {
    issues.push(
      `${label} must have ${DICTATION_GAME_SCRIPTURE_MIN_PARAGRAPHS}–${DICTATION_GAME_SCRIPTURE_MAX_PARAGRAPHS} paragraphs, got ${paragraphs}`,
    );
  }
  if (page.moral.trim().length === 0) {
    issues.push(`${label} has no moral`);
  }
  if (page.moral.length > DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH) {
    issues.push(
      `${label} moral must be at most ${DICTATION_GAME_SCRIPTURE_MORAL_MAX_LENGTH} characters`,
    );
  }
  return issues;
}
