/**
 * Tây Du Ký ngộ lines and scripture pages (v1.32, issue #122; story pass).
 *
 * Vietnamese content for the two reward tiers:
 *
 * - one deterministic ngộ line per tribulation, nine per chapter, keyed
 *   `ngo-1`…`ngo-81` and themed around that chapter's everyday story
 *   (office, relatives, communication, growing up);
 * - nine chapter scriptures (`chapter-1`…`chapter-9`) opened only when the
 *   chapter boss falls, plus one final page (`final`) that opens at 81 whether
 *   or not the final boss survives. Each page is a short story — paragraphs
 *   separated by a blank line — narrated by "bần tăng" with a recurring cast
 *   (anh Bát, anh Tĩnh, sếp, mẹ, dì Ba), closed by a one-line `moral` (tâm
 *   pháp) that the share PNG uses because the whole story does not fit.
 *
 * Tone: funny, satirical everyday philosophy in natural, familiar Vietnamese;
 * borrowing current social-media catchphrases ("+1 máy", "thua đời 1:0",
 * "deadline dí", "giả trân", "chữa lành"…) is welcome. Every page is a joke
 * with a warm landing, never advice or a scold. No copyrighted IP, no real
 * people or brands, no mockery of Buddhism or scripture.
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

export type DictationGameChapterScriptureId = `chapter-${number}`;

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
  id: 'final';
  title: string;
  /** The story; paragraphs are separated by a blank line. */
  text: string;
  /** One-line tâm pháp closing the story; also the share PNG body. */
  moral: string;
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
  // Chặng 1 — Thạch Hầu Xuất Thế · Ma mới công sở: thử việc, làm quen, nhóm chat công ty
  'Thử việc lương 85%, nhưng sếp dặn nhiệt huyết phải 100%. Phần 15% còn lại chắc là học phí.',
  'Ngày đầu đi làm, được giới thiệu với mười bảy người. Về nhà chỉ nhớ đúng một người: chị đặt cơm trưa.',
  'Đi làm sớm nhất phòng để ghi điểm. Ghi điểm xong được giao luôn chìa khóa mở cửa. Thua đời 1:0.',
  'Vào nhóm chat công ty, chưa kịp chào đã có tin nhắn: “Em mới hả? Tiện em làm giúp chị cái này.”',
  'Câu thần chú của người mới: “Dạ em mới vào nên chưa rõ ạ.” Hạn dùng hai tháng, như mã giảm giá.',
  'Hỏi phòng mình ai ăn trưa chung, cả phòng đáp “+1 máy”. Thế là bần tăng thành người đi gọi cơm.',
  'Mô tả công việc có năm đầu việc. Dòng cuối “và các việc khác theo phân công” mới là việc chính.',
  'Sếp bảo công ty mình là một gia đình. Đến kỳ xét lương mới hiểu: người nhà thì ai tính toán với nhau.',
  'Hết thử việc, ký hợp đồng chính thức. Từ nay không còn là người mới, nên lỗi gì cũng là lỗi cũ.',
  // Chặng 2 — Ngũ Hành Sơn · Để mai tính, động lực thoái hóa, sáng thứ Hai
  'Việc hôm nay chớ để ngày mai. Để ngày kia, vì ngày mai còn bận làm việc của hôm qua.',
  'Động lực thoái hóa không phải lười. Đó là cơ thể đang bật chế độ tiết kiệm pin từ sáng thứ Hai.',
  'Sáng thứ Hai chỉ ước được tua về tối Chủ nhật, lúc mình vẫn còn tin là mai sẽ dậy sớm.',
  'Bần tăng không trì hoãn. Bần tăng chỉ đợi đúng lúc, mà đúng lúc thì hay đến sau hạn nộp.',
  'Hứa thay đổi bản thân từ thứ Hai. Đã qua hai trăm cái thứ Hai, kế hoạch vẫn còn mới tinh.',
  '“Năm phút nữa thôi” là đơn vị thời gian dài nhất vũ trụ, chỉ sau “để chị check rồi báo em nha”.',
  'Định dọn phòng, nhưng phải xem người ta dọn thế nào trước. Bốn tiếng sau, phòng người ta sạch bong.',
  'Khó quá thì để mai. Mai khó quá thì để thứ Hai. Thứ Hai khó quá thì đổi tên thành kế hoạch năm sau.',
  'Báo thức reo bảy lần, bần tăng tắt bảy lần. Lần nào cũng thật lòng hứa đây là lần cuối.',
  // Chặng 3 — Cao Trang · Ra mắt, xem mắt, bao giờ cưới
  'Mẹ bảo không cần giàu, chỉ cần hiền. Ra mắt xong mẹ hỏi thêm: hiền vậy chứ nhà có mấy căn?',
  'Họ hàng hỏi bao giờ cưới. Bần tăng đáp: khi nào cô chú hết hỏi. Cả nhà cười, rồi hỏi tiếp.',
  'Bà mai khen “thằng bé hiền lắm, không rượu chè”. Gặp rồi mới biết, nó cũng không nói câu nào.',
  'Ra mắt nhà người yêu, xung phong rửa bát cho có điểm. Từ đó mỗi lần qua chơi, bát đều đợi sẵn.',
  '“Kén vừa thôi con.” Bần tăng không kén, chỉ cần người ta cũng thích mình, mà phần đó khó nhất.',
  'Đám cưới bạn thân, bần tăng ngồi bàn “các bạn chưa vợ”. Bàn này ăn nhanh nhất, về cũng sớm nhất.',
  'Hai mươi tuổi bị hỏi có bồ chưa. Ba mươi tuổi bị hỏi có ai chưa. Bốn mươi tuổi thì được tha.',
  'Tiền mừng cưới là khoản cho vay không lãi. Người vay quên luôn là bần tăng chưa cưới.',
  'Đi ăn cưới, bác bàn bên hỏi bao giờ tới lượt. Bần tăng gật đầu: tới lượt cháu gắp tôm rồi ạ.',
  // Chặng 4 — Lưu Sa Hà · Nhóm chat, đã xem không trả lời, mạng xã hội
  'Nhóm chat gia đình có hai loại tin: bài thuốc nam và ảnh hoa sen chào buổi sáng. Không thả tim là bất hiếu.',
  'Seen không rep không phải vô tâm. Bần tăng đang soạn câu trả lời trong đầu, ba ngày rồi chưa xong.',
  'Nhắn “ok” là bình thường. “Oke” là vui. “Ừ” là có chuyện. Một dấu chấm thì gọi điện xin lỗi ngay.',
  'Lướt mạng năm phút cho đỡ mệt. Hai tiếng sau vẫn mệt, thêm mỏi cổ, và biết làm bánh dù không có lò.',
  'Đăng ảnh ba tiếng chưa ai thả tim. Bần tăng xóa đi, coi như bài đó chưa từng tồn tại.',
  'Bạn kể đi du lịch tiết kiệm lắm. Ảnh check-in toàn khách sạn năm sao. Dữ liệu không khớp server gốc.',
  'Nhóm lớp im lặng ba năm, bỗng sôi nổi trở lại khi có người gửi thiệp cưới, kèm số tài khoản.',
  'Máy báo dùng màn hình chín tiếng mỗi ngày. Bần tăng không tin, nên lướt thêm để kiểm tra.',
  'Nhận tin nhắn thì vui. Nhận cuộc gọi bất ngờ thì giật mình như bị gọi tên lên bảng.',
  // Chặng 5 — Hỏa Diệm Sơn · Deadline, sếp, họp hành, tăng ca
  'Deadline không đáng sợ. Đáng sợ là câu “Em ơi, cái này gấp nhé” gửi lúc năm giờ chiều thứ Sáu.',
  'Họp để bàn cách họp ít đi. Họp hai tiếng, chốt lại: tuần sau họp tiếp.',
  'Trả lương thì ít mà suốt ngày đòi OT. Bần tăng không than, chỉ lặng lẽ OT thêm cái mặt buồn.',
  'Sếp nói cứ góp ý thoải mái. Bần tăng góp ý thật. Từ đó họp hành ai cũng thoải mái, trừ bần tăng.',
  'Việc có ba trạng thái: chưa làm, đang làm, và “em đang làm rồi ạ”, nghĩa là vẫn chưa làm.',
  '“Đại đại đi, gửi luôn” là câu nói lúc bốn giờ năm chín. Sáng hôm sau file tên là “final sửa lần ba”.',
  'Deadline dí thì não chạy nhanh gấp đôi. Nên bần tăng đợi deadline dí rồi mới làm, gọi là tối ưu.',
  'Tin nhắn “Em rảnh không?” của sếp chưa bao giờ hỏi chuyện rảnh. Rảnh hay không thì cũng có việc.',
  'Quên gửi file, sáng ra cả phòng nhìn. Bần tăng đứng dậy: “Kính thưa hội đồng xét xử…”',
  // Chặng 6 — Ba Tiêu Động · Tết, họ hàng hỏi han, con nhà người ta
  'Con nhà người ta du học, mua nhà, cưới vợ. Bần tăng cũng có thành tích: năm nay không ốm lần nào.',
  'Tết về quê, câu một là lương bao nhiêu. Câu hai là sao ít vậy. Câu ba là ăn thêm miếng thịt đi con.',
  'Bần tăng đang trong quá trình tích lũy tài sản. Tích đến mùng Một thì thành phong bao lì xì.',
  'Dì hỏi dạo này làm gì. Kể dài thì dì không hiểu, kể ngắn thì dì lo. Bần tăng đáp: dạ làm người lớn.',
  'Lì xì cháu năm trăm, mẹ cháu lì xì lại hai trăm. Cả họ khen nhà mình có qua có lại.',
  'Năm nào bác cũng dặn “sang năm cố lên”. Bần tăng cố cả năm, sang năm bác dặn lại y chang.',
  'Tết là dịp cả họ ngồi so: bàn trên so xe, bàn giữa so con, bàn dưới so ai bị hỏi nhiều hơn.',
  'Kiêng quét nhà ba ngày Tết để giữ lộc. Lộc chưa thấy đâu, rác thì giữ được rất nhiều.',
  'Về quê được khen “dạo này trông phúc hậu”. Lên phố, cái cân nói rõ hơn: phúc hậu thêm bốn ký.',
  // Chặng 7 — Bạch Cốt Động · Giao tiếp giả trân, xã giao, sống ảo
  '“Bữa nào cà phê nha” là lời tạm biệt lịch sự nhất. Cái bữa nào đó chưa bao giờ có ngày.',
  'Gặp người quen trong thang máy, hai bên cùng giả vờ xem điện thoại. Hiểu nhau không cần nói.',
  '“Để em check lại rồi báo anh” nghĩa là đừng chờ. “Em sẽ cân nhắc” nghĩa là đã cân xong: không.',
  'Kể chuyện cười giữa bàn tiệc, không ai cười. Bần tăng quyết định hướng nội hết phần đời còn lại.',
  'Tưởng thân rồi nên đùa. Người ta đáp “thân chưa mà giỡn”. Từ đó bần tăng chỉ đùa với cái gương.',
  'Ảnh đăng mạng: góc đẹp, ánh sáng đẹp, ly cà phê đẹp. Ngoài khung hình là bãi xe và nắng ba tám độ.',
  'Bị hỏi “dạo này ổn không?”, bần tăng đáp “ổn”. Cả hai đều biết đó là đáp án mẫu, không phải sự thật.',
  'Đi ăn chung, ai cũng giành trả tiền rất to. Đến lúc tính tiền thật, ai cũng đang bận nghe điện thoại.',
  'Ngoài miệng bảo “sao cũng được”. Trong lòng đã có đáp án, ai đoán sai thì chịu trận cả tối.',
  // Chặng 8 — Tiểu Lôi Âm · Thầy chữa lành, khóa học làm giàu
  'Đi chữa lành ba ngày. Về mở sao kê, vết thương mới còn to hơn vết thương cũ.',
  'Thầy bảo nghèo là do tư duy. Bần tăng đóng tiền đổi tư duy. Giờ vẫn nghèo, nhưng nghèo có chứng chỉ.',
  'Khóa học “Dậy lúc năm giờ để thành công” bắt đầu lúc tám giờ tối. Buổi đầu bần tăng ngủ quên.',
  'Thầy dạy cách kiếm tiền thụ động. Làm theo xong, tiền rất thụ động: nằm im trong túi thầy.',
  'Mỗi sáng nói với gương “mình xứng đáng được giàu”. Gương không cãi, nhưng tài khoản chưa nghe thấy.',
  'Sách dạy buông bỏ để thanh thản. Bần tăng buông bỏ luôn việc đọc nốt cuốn sách. Thanh thản thật.',
  'Thầy bảo đầu tư vào bản thân là khoản lời nhất. Bần tăng đầu tư ba khóa học. Người lời nhất là thầy.',
  'Người ta chữa lành bằng núi rừng. Bần tăng chữa lành bằng cách tắt thông báo nhóm công ty.',
  '“Bạn không cần cố nữa, bạn đủ tốt rồi.” Đọc xong, bần tăng nghỉ cố luôn. Sếp không đồng ý.',
  // Chặng 9 — Linh Sơn · Tuổi băm, sức khỏe, nghĩ nhiều, làm người lớn
  'Hồi nhỏ mong lớn để được tự do. Lớn rồi mới biết tự do là tự đóng tiền điện, tiền nước, tiền nhà.',
  'Ba mươi tuổi, đau lưng không cần lý do. Chỉ cần trở mình, hoặc nghĩ đến chuyện trở mình.',
  'Hai giờ sáng là giờ não họp tổng kết: câu nói hớ năm lớp bảy, tin nhắn gửi nhầm năm ngoái.',
  'Mua máy chạy bộ để khỏe. Giờ máy khỏe nhất nhà, ngày nào cũng gánh một chồng quần áo.',
  'Hên lắm mới xui được vậy: quên áo mưa đúng hôm mưa to, mang áo mưa đúng hôm nắng gắt.',
  'Bị chen hàng vẫn cười, bị giao việc vẫn dạ. Ai cũng bảo thiếu cái áo cà sa là thành Phật.',
  'Uống nước ấm, ngủ sớm, bớt nghĩ. Ba lời khuyên ai cũng thuộc, nhất là lúc hai giờ sáng.',
  'Qua tám mươi mốt kiếp nạn mới biết: kiếp nạn thứ tám mươi hai là sáng thứ Hai tuần sau.',
  'Đời không cần thắng mỗi ngày. Hôm nào thua đời 1:0 thì về ăn bát mì, mai đá tiếp hiệp hai.',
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
        'Ngày đầu đi làm, bần tăng mặc sơ mi trắng ủi phẳng, đến sớm hơn giờ hẹn bốn mươi phút. Bác bảo vệ nhìn từ đầu đến chân rồi hỏi: “Đi phỏng vấn hả con? Chín giờ nhân sự mới lên.” Bần tăng gật đầu, ngồi chờ ở sảnh như chờ khám bệnh.',
        'Chín rưỡi, chị nhân sự dẫn bần tăng đi một vòng, giới thiệu với mười bảy người. Anh Bát ngồi gần cửa sổ, miệng đang nhai bánh mì, vẫy tay: “Chào em, có gì cứ hỏi anh.” Anh Tĩnh ngồi góc trong, đeo tai nghe, gật đầu đúng một cái rồi không ngẩng lên thêm lần nào.',
        'Mười giờ, bần tăng được thêm vào nhóm chat công ty. Chưa kịp gửi câu “Em chào cả nhà ạ” kèm sticker cúi chào, đã có ba tin nhắn riêng: “Em mới hả? Tiện in giúp chị bộ hồ sơ.” “Em ơi, đặt cơm trưa cho phòng mình nhé.” “Em biết sửa máy in không?” Bần tăng không biết sửa máy in. Đến chiều thì biết.',
        'Cuối ngày, sếp gọi vào phòng hỏi cảm nhận. Bần tăng thật thà: “Dạ mọi người dễ thương, việc cũng nhẹ ạ.” Sếp cười rất hiền: “Tốt quá. Vậy từ mai em nhận thêm phần của bạn vừa nghỉ nhé.” Lúc đó bần tăng mới hiểu vì sao trên bàn mình có sẵn một chậu cây đang héo.',
        'Hai tháng thử việc trôi qua: lương tám mươi lăm phần trăm, nhiệt huyết một trăm hai mươi phần trăm. Ngày ký hợp đồng, anh Bát vỗ vai: “Chúc mừng, từ nay hết được nói ‘em mới vào’ rồi nha.” Bần tăng đọc lại mô tả công việc. Năm đầu việc vẫn còn đó, chỉ có dòng “và các việc khác theo phân công” là đã dài hơn cả năm dòng trên cộng lại.',
      ].join('\n\n'),
      moral:
        'Người mới không cần biết hết mọi việc. Chỉ cần nhớ: đừng bao giờ nói “việc nhẹ” trước mặt sếp.',
    },
    {
      id: 'chapter-2',
      chapter: 2,
      title: 'Kinh Để Mai',
      text: [
        'Tối Chủ nhật, bần tăng ngồi viết kế hoạch đổi đời: sáu giờ dậy chạy bộ, bảy giờ đọc sách, tám giờ đi làm với tinh thần như vừa sạc đầy pin. Bần tăng chụp tờ kế hoạch đăng lên mạng, kèm dòng “Phiên bản mới bắt đầu từ thứ Hai”. Mười hai người thả tim. Bần tăng thấy mình đã tiến bộ được một nửa.',
        'Sáu giờ sáng thứ Hai, báo thức reo. Bần tăng tắt. Sáu giờ năm phút, nó reo tiếp, bần tăng tắt tiếp, lần này kèm một lời hứa rất thật lòng. Bảy giờ hai mươi, bần tăng bật dậy như bị gọi tên, đánh răng bằng một tay, tay kia đi tìm vớ. Chạy bộ được dời sang mai vì “hôm nay trời hơi lạnh”. Hôm đó trời ba mươi hai độ.',
        'Vừa tới công ty, sếp nhắn: “Báo cáo quý em làm tới đâu rồi?” Bần tăng mở file “baocao_final”, ngày tạo là tháng trước, bên trong có đúng một dòng tiêu đề và một dòng “Ý chính:”. Bần tăng trả lời: “Dạ em đang làm rồi ạ.” Về mặt kỹ thuật thì không sai, vì file vẫn đang mở.',
        'Ba giờ chiều, động lực thoái hóa đến đúng giờ như xe buýt. Bần tăng cho mình nghỉ năm phút. Năm phút đó gồm một video dạy cách chống trì hoãn, một video người ta dọn căn nhà mười năm chưa dọn, và một video nấu phở ở nơi không có điện. Lúc ngẩng lên, cả phòng đã về, chỉ còn anh Tĩnh đang tắt đèn.',
        'Tối thứ Hai, bần tăng lại ngồi viết kế hoạch đổi đời, lần này bắt đầu từ thứ Hai tuần sau, vì tuần này lỡ rồi. Đếm thử thì đây là tờ thứ bốn mươi bảy. Tờ nào cũng đẹp, chữ nào cũng đầy quyết tâm. Thứ duy nhất chưa bao giờ bắt đầu, chính là cái thứ Hai.',
      ].join('\n\n'),
      moral:
        'Ngày mai là chỗ đẹp nhất để cất việc. Tiếc là sáng nào nó cũng đổi tên thành hôm nay.',
    },
    {
      id: 'chapter-3',
      chapter: 3,
      title: 'Kinh Bao Giờ Cưới',
      text: [
        'Mẹ gọi lúc mười giờ tối, giọng nhẹ như gió thoảng: “Ăn cơm chưa con? Cuối tuần về nhà nhé, có cô bạn của mẹ ghé chơi, dẫn theo con gái.” Bần tăng hiểu ngay. Ở nhà bần tăng, “ghé chơi” nghĩa là xem mắt, còn “dẫn theo con gái” nghĩa là mẹ đã coi ngày sẵn rồi.',
        'Chủ nhật, bần tăng mặc chiếc áo mẹ ủi từ tối hôm trước. Cô gái ngồi đối diện, cười lịch sự. Hai bà mẹ ngồi hai bên như trọng tài, thay nhau hỏi: “Con làm ở đâu? Lương ổn không? Nhà mấy anh chị em?” Hai người trẻ gần như không phải nói gì, vì các mẹ đã trả lời giúp hết, có câu còn trả lời hơi quá.',
        'Lúc hai mẹ xuống bếp, cô gái nhìn bần tăng, thở dài rất khẽ: “Anh cũng bị dẫn đi hả?” Bần tăng gật đầu. Cô nói tiếp: “Em có người yêu rồi, mà mẹ em chưa biết.” Bần tăng đáp: “Anh thì chưa có, mà mẹ anh biết rõ.” Hai người bật cười, như vừa gặp đồng đội trong một trận đấu không ai muốn chơi.',
        'Tối đó mẹ hỏi: “Sao, được không con?” Bần tăng nói người ta dễ thương nhưng chắc không hợp. Mẹ im một lúc, rồi nói câu ai cũng từng nghe: “Kén vừa thôi con, gần ba mươi rồi chứ ít gì.” Bần tăng muốn giải thích rằng chuyện thích nhau đâu có xếp lịch được như họp phòng, nhưng mẹ đã chuyển sang kể con bé nhà bác Tư cưới năm ngoái, giờ sắp sinh đứa thứ hai.',
        'Tháng sau, bần tăng nhận được thiệp cưới. Cô dâu chính là cô gái hôm xem mắt, chú rể là người yêu mà mẹ cô “chưa biết”. Bần tăng đi ăn cưới, ngồi bàn các bạn chưa vợ. Một bác bàn bên nghiêng qua hỏi: “Bao giờ tới lượt cháu?” Bần tăng lễ phép gắp con tôm to nhất: “Dạ, tới lượt cháu rồi đây ạ.”',
      ].join('\n\n'),
      moral: 'Duyên chưa tới thì đừng ép. Tôm tới thì gắp liền.',
    },
    {
      id: 'chapter-4',
      chapter: 4,
      title: 'Kinh Đã Xem',
      text: [
        'Nhóm chat gia đình của bần tăng có ba mươi hai thành viên, bốn thế hệ và một luật bất thành văn: sáng nào cũng phải có ảnh hoa sen kèm dòng “Chúc cả nhà ngày mới an lành”. Người gửi là bác Hai, lúc năm giờ sáng. Ai thả tim trước tám giờ là con cháu hiếu thảo. Ai không thả sẽ được nhắc tên ở đám giỗ.',
        'Hôm đó bác gửi một bài dài: “Uống nước chanh muối mỗi sáng chữa mười bảy bệnh, bác sĩ không muốn bạn biết.” Bần tăng định góp ý nhẹ nhàng. Soạn ba dòng, đọc lại thấy giống dạy đời, xóa. Soạn lại, vẫn thấy giống, lại xóa. Cuối cùng bần tăng thả một trái tim, tắt máy, cảm giác vừa né được một trận chiến cấp gia tộc.',
        'Cùng lúc đó, nhóm chat công ty báo bốn mươi tin mới. Kéo lên đầu, tin thứ ba là sếp hỏi: “Ai làm báo cáo tuần?” Sau đó là ba mươi bảy tin “+1 máy” cho một chuyện hoàn toàn khác: đặt trà sữa. Bần tăng quyết định không trả lời, để tạo cảm giác mình đang rất bận.',
        'Tối, crush nhắn: “Ăn gì chưa?” Bần tăng đang dở tay nấu mì nên chưa rep. Mười phút sau có thêm: “Ok.” Rồi thêm một tin chỉ có một dấu chấm. Bần tăng đã sống đủ lâu để hiểu: “ok” là bình thường, “oke” là vui, “ừ” là có chuyện, còn một dấu chấm thì phải gọi điện ngay, mì để sau.',
        'Nửa đêm, điện thoại báo thời gian dùng màn hình trung bình chín tiếng mỗi ngày. Bần tăng thấy vô lý, mình đâu có rảnh vậy. Để kiểm tra, bần tăng lướt thêm một chút, đến hai giờ sáng thì kết luận: chắc máy đếm sai. Sáng hôm sau bác Hai gửi hoa sen. Bần tăng thả tim lúc năm giờ một phút, lần đầu tiên trong đời là người đầu tiên.',
      ].join('\n\n'),
      moral:
        'Đọc hết thì mệt, trả lời hết còn mệt hơn. Thả một trái tim là cách tu hành nhẹ nhàng nhất.',
    },
    {
      id: 'chapter-5',
      chapter: 5,
      title: 'Kinh Deadline',
      text: [
        'Bốn giờ năm mươi chiều thứ Sáu, bần tăng đã tắt màn hình phụ, cất sạc, đeo balo lên một vai. Đúng lúc đó điện thoại rung. Tin nhắn của sếp chỉ có ba chữ: “Em rảnh không?” Ở công sở, đây không phải câu hỏi. Đây là thông báo, chỉ là được viết dưới dạng câu hỏi cho lịch sự.',
        '“Khách đổi ý, cần sửa lại bản trình bày. Không gấp đâu em, sáng thứ Hai có là được.” Bần tăng thở phào. Ba phút sau: “À tốt nhất tối Chủ nhật gửi anh xem trước nhé.” Thêm một tin nữa: “Nếu được thì tối nay gửi anh bản nháp.” Bần tăng nhận ra “không gấp” đổi giá còn nhanh hơn giá vàng.',
        'Bảy giờ tối, phòng chỉ còn bần tăng, anh Tĩnh và tiếng máy lạnh. Anh Bát đã kịp về từ năm giờ kém năm, để lại tin nhắn: “Cố lên em, anh tin em.” Anh Tĩnh không nói gì, chỉ lặng lẽ đẩy sang một gói mì. Bần tăng hiểu, đó là cách người trầm tính nói “chúng ta chung một kiếp nạn”.',
        'Mười giờ đêm, bản trình bày xong, đặt tên “final”. Sửa thêm chút, thành “final_2”. Sếp góp ý, thành “final_sua”. Khách góp ý tiếp, thành “final_sua_lan3_CHOT”. Nửa đêm, file được gửi đi với tên “final_that_su_lan_cuoi_em_xin”. Deadline dí đúng là làm não chạy nhanh hơn, chủ yếu là chạy vào khâu đặt tên file.',
        'Sáng thứ Hai, bần tăng đến sớm, mắt thâm như vừa đi qua Hỏa Diệm Sơn. Sếp nhìn màn hình một lúc rồi nói: “Khách quyết định dùng lại bản đầu tiên em ạ.” Bần tăng gật đầu, bình thản như người vừa ngộ ra chân lý. Trả lương thì ít mà suốt ngày đòi OT, bần tăng không than. Bần tăng chỉ lặng lẽ đổi tên file đầu tiên thành “final”.',
      ].join('\n\n'),
      moral:
        'Không có bản cuối cùng. Chỉ có bản mà mọi người đã quá mệt để sửa tiếp.',
    },
    {
      id: 'chapter-6',
      chapter: 6,
      title: 'Kinh Họ Hàng',
      text: [
        'Hai mươi tám Tết, bần tăng về quê với một balo quần áo, một túi quà và ba câu trả lời đã luyện sẵn trên xe. Câu một: “Dạ lương cũng đủ sống ạ.” Câu hai: “Dạ cháu đang tìm hiểu ạ.” Câu ba: “Dạ sang năm cháu cố ạ.” Bần tăng tin với ba câu này, mình sẽ đi qua mùa Tết mà không mất giọt máu nào.',
        'Mùng Một, nhà nội đông như hội chợ. Dì Ba ngồi ngay cửa như một trạm thu phí. Chưa kịp chúc Tết, dì đã hỏi: “Lương tháng giờ được bao nhiêu rồi?” Bần tăng dùng câu một. Dì gật gù: “Đủ sống là bao nhiêu? Thằng Tuấn con bác Năm mới mua xe đó.” Bần tăng nhận ra bộ câu trả lời của mình chỉ thiết kế cho người hỏi một lần, không phải cho dì Ba.',
        'Mâm cỗ dọn ra. Bàn trên so xe, so nhà. Bàn giữa so con học trường nào. Bàn của đám anh chị em họ thì so xem ai bị hỏi nhiều hơn. Chị họ bị hỏi bao giờ cưới mười một lần, thắng tuyệt đối. Đứa em mới đi làm bị hỏi lương bảy lần. Bần tăng về nhì, nhờ có thêm câu đặc biệt: “Sao dạo này đen thế?”',
        'Tới màn lì xì, bần tăng lì xì đứa cháu năm trăm nghìn. Mẹ đứa cháu lì xì lại hai trăm, kèm câu: “Lấy hên thôi con.” Cả họ khen nhà mình có qua có lại. Bần tăng mở ví, thấy cả năm tích lũy tài sản đã kết thúc trước giờ ăn trưa mùng Một. Thua đời 1:0, nhưng vẫn phải cười cho đẹp ảnh.',
        'Chiều mùng Bốn, bần tăng chào cả nhà lên phố. Dì Ba tiễn ra tận cổng, dúi vào tay một đòn bánh tét và hũ dưa hành: “Lên đó ăn uống đàng hoàng, đừng thức khuya.” Rồi dì nói nhỏ: “Năm sau nhớ dẫn ai về cho dì coi mặt nha.” Trên xe, bần tăng ăn một khoanh bánh tét, chợt hiểu: dì hỏi nhiều vậy, có khi chỉ vì cả năm dì được gặp mình đúng mấy ngày.',
      ].join('\n\n'),
      moral:
        'Câu hỏi của họ hàng giống bánh tét Tết: hơi khó nuốt, nhưng gói bên trong toàn là thương.',
    },
    {
      id: 'chapter-7',
      chapter: 7,
      title: 'Kinh Giả Trân',
      text: [
        'Thứ Bảy, bần tăng đi đám cưới bạn cấp ba. Vừa bước vào sảnh, một người lao tới ôm chầm: “Trời ơi lâu quá không gặp! Dạo này sao rồi? Nhớ ghê luôn á!” Bần tăng ôm lại, cười tươi, nói “nhớ lắm luôn”, trong đầu thì đang lục hết danh bạ từ mẫu giáo đến đại học mà vẫn không ra tên.',
        'Người đó hỏi tiếp: “Còn làm chỗ cũ không?” Bần tăng đáp: “Cũng cũng.” Câu này rất an toàn, vì đúng với cả người đang làm lẫn người đã nghỉ, và không ai dám hỏi thêm. Hai bên nói chuyện thêm mười phút, toàn những câu như “nhìn khác quá ha”, “vẫn vậy mà”, “bữa nào cà phê nha”. Không ai gọi tên ai.',
        'Vào bàn, chị đồng nghiệp cũ khen áo bần tăng đẹp, hỏi mua ở đâu. Bần tăng chưa kịp mở miệng, chị đã quay sang khen áo người bên cạnh, hỏi đúng câu đó. Bần tăng ngộ ra, câu “mua ở đâu vậy” không cần trả lời, giống câu “khỏe không” trong thang máy. Nó chỉ có nghĩa là: tôi có thấy bạn.',
        'Tới lúc chụp ảnh với cô dâu chú rể, ai cũng thành nhiếp ảnh gia. “Nghiêng mặt qua trái chút.” “Đứng chỗ có đèn kìa.” “Chụp lại đi, tui nhắm mắt.” Bảy tấm sau, ảnh được đăng lên với dòng “Hạnh phúc của bạn là hạnh phúc của tụi mình”. Trong ảnh ai cũng rạng rỡ. Ngoài ảnh, ba người đang nhắn riêng cho nhau: “Ủa ông đứng giữa là ai vậy?”',
        'Lúc về, người lạ ban đầu lại vẫy tay: “Bữa nào cà phê nha, nhắn tui đó!” Bần tăng gật đầu: “Chắc chắn luôn!” Cả hai đều biết bữa đó sẽ không bao giờ có ngày. Về đến nhà, bần tăng lục danh bạ thêm lần nữa, vẫn không ra tên. Còn người kia, chắc cũng đang lục danh bạ y như vậy.',
      ].join('\n\n'),
      moral:
        'Giả trân một chút cho nhau dễ chịu thì gọi là xã giao. Giả trân cả đời thì gọi là mệt.',
    },
    {
      id: 'chapter-8',
      chapter: 8,
      title: 'Kinh Chữa Lành',
      text: [
        'Sau quý làm việc căng nhất năm, bần tăng quyết định đi chữa lành. Bần tăng xem hai trăm video “một mình đi Đà Lạt”, lưu bốn mươi quán cà phê view đồi thông, mua thêm chiếc áo len màu be cho hợp ánh sáng. Trước khi đi, bần tăng đăng: “Tạm biệt ồn ào, mình đi tìm lại chính mình.” Năm mươi người thả tim, ba người hỏi đi với ai.',
        'Tới nơi, quán cà phê đồi thông đông như chợ Tết. Muốn có tấm ảnh “một mình giữa thiên nhiên”, bần tăng xếp hàng hai mươi phút, đứng đúng vạch sơn dưới sàn, được nhân viên chụp giúp ba tấm rồi mời người kế tiếp. Bần tăng nhìn đồi thông, đồi thông nhìn hai chục người tạo dáng y hệt nhau. Không ai tìm lại được chính mình, nhưng ai cũng có ảnh.',
        'Tối đó có buổi “thiền chữa lành năng lượng”. Thầy nói giọng rất trầm: “Con không nghèo. Con chỉ đang chặn dòng tiền bằng tư duy thiếu thốn.” Cả phòng gật gù. Cuối buổi, thầy giới thiệu khóa nâng cao “Mở khóa dòng tiền”, giá ưu đãi chỉ trong hôm nay. Bần tăng nhận ra có một dòng tiền đang được mở khóa thật, chỉ là nó chảy về phía thầy.',
        'Ngày thứ ba trời mưa. Bần tăng không đi đâu cả, nằm trong phòng, tắt thông báo nhóm công ty, ngủ một giấc tròn mười tiếng không mơ thấy sếp. Chiều xuống chợ ăn bát bánh căn nóng, ngồi nghe bà bán hàng kể con gái bà làm trong Sài Gòn, Tết này không về. Bần tăng thấy nhẹ người lạ kỳ, mà không cần ai hướng dẫn hít vào thở ra.',
        'Về đến nhà, bần tăng mở sao kê. Vé xe, phòng, cà phê, áo len, cộng thêm khóa học suýt đăng ký, đủ để ăn mì thêm vài tháng. Bần tăng ngộ ra: thứ chữa lành mình là giấc ngủ dài, bát bánh căn và cái điện thoại tắt thông báo. Ba thứ đó ở nhà cũng có, chỉ là trước giờ bần tăng chưa bao giờ cho phép mình dùng.',
      ].join('\n\n'),
      moral:
        'Không cần đi thật xa để chữa lành. Tắt thông báo, ngủ sớm: miễn phí, không cần check-in.',
    },
    {
      id: 'chapter-9',
      chapter: 9,
      title: 'Kinh Làm Người Lớn',
      text: [
        'Sáng sinh nhật ba mươi, bần tăng trở mình và nghe một tiếng “rắc” từ lưng. Không ngã, không khiêng vác gì, chỉ là trở mình. Bần tăng nằm im, cảm nhận rõ cơ thể đang gửi thông báo: “Chúc mừng bạn đã mở khóa cấp độ mới. Từ nay đau lưng không cần lý do.”',
        'Hồi nhỏ, bần tăng mong lớn thật nhanh để được tự do: tự đi chơi, tự thức khuya, tự ăn kem không ai cấm. Giờ lớn rồi, tự do thật: tự đóng tiền nhà, tự đóng tiền điện, tự đi khám răng, tự gọi thợ sửa máy giặt. Kem thì vẫn được ăn, nhưng ăn xong phải tự lo vụ đau họng.',
        'Đêm đó, đúng hai giờ sáng, não tự mở cuộc họp tổng kết. Nội dung gồm: câu nói hớ năm lớp bảy, tin nhắn gửi nhầm năm ngoái, việc ngày mai chưa làm, và câu hỏi lớn “mình đang làm gì với đời mình”. Bần tăng cố ngủ, não bảo cuộc họp chưa kết thúc. Trong tấm gương tối, Lục Nhĩ Mi Hầu của riêng bần tăng cũng đang ngồi nghĩ y hệt, chỉ là nghĩ nhanh hơn.',
        'Sáng hôm sau, mẹ gọi chúc mừng sinh nhật. Bần tăng than đau lưng, mất ngủ, ba mươi tuổi mà chưa có gì trong tay. Mẹ cười: “Ba mươi mà tưởng già hả? Hồi mẹ ba mươi, con mới biết bò, nhà còn chưa có tủ lạnh.” Rồi mẹ dặn: uống nước ấm, ngủ sớm, bớt nghĩ. Ba lời khuyên ai cũng thuộc, nhưng nghe giọng mẹ nói thì tự nhiên thấy làm được.',
        'Tối đó bần tăng không lướt mạng. Bần tăng pha ly nước ấm, nhắn cho anh Bát và anh Tĩnh: “Cuối tuần đi ăn lẩu không?” Anh Bát trả lời sau ba giây: “+1 máy.” Anh Tĩnh, sau nửa tiếng, gửi đúng một chữ: “Đi.” Bần tăng tắt đèn, ngủ lúc mười một giờ, lần đầu tiên trong năm. Làm người lớn, hóa ra không phải là có hết mọi thứ, mà là biết thế nào là đủ để ngủ ngon.',
      ].join('\n\n'),
      moral:
        'Lớn rồi thì đau lưng là chuyện bình thường. Ngủ ngon mới là thành tựu.',
    },
  ];

export const DICTATION_GAME_FINAL_SCRIPTURE: DictationGameFinalScripture = {
  id: 'final',
  title: 'Chân Kinh Tổng Kết',
  text: [
    'Đi hết tám mươi mốt kiếp nạn, bần tăng cùng ba đồ đệ, à nhầm, hai đồng nghiệp và một chiếc xe máy, đến được Linh Sơn. Không có mây ngũ sắc, không có nhạc trời. Chỉ có một quầy tiếp nhận, một máy bốc số và tấm bảng “Vui lòng chờ đến lượt”. Bần tăng thấy quen lắm, y như đi làm giấy tờ ở phường.',
    'Tới lượt, bần tăng nhận một chồng kinh bọc vải vàng, dày như hồ sơ quyết toán cuối năm. Ra tới cổng, không nhịn được, bần tăng mở trang đầu. Trang trắng. Trang thứ hai cũng trắng. Lật hết cả chồng, không có lấy một chữ. Anh Bát hoảng hốt: “Chắc chắn có ai đó đang hại mình!” Anh Tĩnh thì bình tĩnh: “Giống file báo cáo của tụi mình lúc bốn giờ năm mươi chín.”',
    'Bần tăng định quay vào khiếu nại, nhưng đứng ở cổng một lúc thì chợt hiểu. Ngày đầu thử việc, bốn mươi bảy tờ kế hoạch thứ Hai, buổi xem mắt, nhóm chat hoa sen, file “final” lần thứ ba, mâm cỗ Tết, đám cưới toàn người lạ, chuyến đi chữa lành, tiếng “rắc” ở lưng. Kinh đã được viết hết rồi, chỉ là không viết trên giấy, mà viết trên từng kiếp nạn đã đi qua.',
    'Bần tăng gói chồng kinh trắng lại, mang về. Sáng thứ Hai, bần tăng vẫn đi làm, vẫn nhận tin “em rảnh không”, vẫn bị dì Ba nhắn hỏi có bồ chưa. Đời không khác đi chút nào. Chỉ có bần tăng khác: cười sớm hơn một chút, nổi nóng chậm hơn một chút, và biết rằng kiếp nạn thứ tám mươi hai sẽ tới, y như sáng thứ Hai sẽ tới.',
  ].join('\n\n'),
  moral:
    'Chân kinh không có chữ, vì chữ đã nằm hết trên đường đi. Đời thì vẫn vậy, chỉ là mình bớt quạu hơn.',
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

/** Split a page's story into its trimmed, non-empty paragraphs. */
export function dictationGameScriptureParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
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
    issues.push(
      ...validateScriptureStory(`chapter-${chapterNumber}`, scripture),
    );
  });

  if (content.final.id !== 'final') {
    issues.push(`final page must have id final, got ${content.final.id}`);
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
