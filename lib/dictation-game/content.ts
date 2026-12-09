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

export const DICTATION_GAME_NGO_MAX_LENGTH = 110;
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
  'Ngày đầu đi làm, bần tăng được giới thiệu với mười bảy người. Đến chiều chỉ còn nhớ mật khẩu máy tính.',
  'Ai cũng nói bắt đầu từ con số không. Bần tăng bắt đầu đúng như vậy, chỉ là số không nằm ở cột lương.',
  'Ngày đầu, bần tăng đến sớm nhất phòng để gây ấn tượng. Ấn tượng đủ mạnh để được giao giữ chìa khóa cửa.',
  'Công ty cấp bần tăng một máy tính. Bần tăng cấp lại một người ngồi tám tiếng. Hợp đồng ghi là cùng có lợi.',
  'Bần tăng chưa có kinh nghiệm, nhưng đã có hộp thư công ty. Thế là đủ để nhận lỗi thay người có kinh nghiệm.',
  'Ngày đầu, bần tăng học ba việc: in giấy hai mặt, gọi cà phê ít đường, trả lời “em mới vào” khi hỏi tài liệu.',
  'Hành trình ngàn dặm bắt đầu từ một bước chân. Ngày đầu đi làm bắt đầu từ ba lần bấm quên mật khẩu.',
  'Bần tăng được dặn sự nghiệp là chặng đường dài. Ngày đầu, nó dài tám tiếng, cộng bốn mươi phút thang máy.',
  'Hết ngày đầu, bần tăng được phát thẻ ra vào. Từ nay muốn vào thì tự do, muốn về thì phải chờ đúng giờ.',
  // Chặng 2 — Ngũ Hành Sơn · Bẫy "để mai", vùng an toàn
  'Bần tăng không trì hoãn. Bần tăng chỉ để việc hôm nay nghỉ ngơi, vì nó mới làm việc có một ngày.',
  'Thí chủ gọi vùng an toàn là nơi không có giông bão. Bần tăng gọi là nơi có điều hòa, ổ cắm, hạn chót còn xa.',
  'Tối nay để mai. Mai để mốt. Mốt để tuần sau. Bần tăng gọi đó là dây chuyền sản xuất, việc thì chất đầy kho.',
  'Không phải lười. Đó là chờ cảm hứng. Cảm hứng vừa nhắn tin, bảo đang kẹt xe ở ngã tư.',
  'Chén bát bần tăng để qua đêm cho có thời gian suy nghĩ. Sáng ra chúng vẫn nằm đó, không biết hối cải.',
  'Đống quần áo trên ghế không phải chưa gấp. Đó là tủ dự phòng, mở ra thấy thứ mình cần, trừ thứ đang tìm.',
  'Định tập thể dục, nhưng giày còn mới, trời còn mát, bần tăng cần nghỉ để lấy sức cho quyết định tập thể dục.',
  'Bần tăng thích ngày mai nhất. Nó chưa đến, nên chưa phải làm gì. Vừa đến, đổi tên thành hôm nay và đòi việc.',
  'Bần tăng mở tài liệu, đọc đến dòng hai, rồi đóng lại để não kịp hấp thụ. Ba tháng sau, não vẫn đang hấp thụ.',
  // Chặng 3 — Cao Trang · Ham vui, tiêu trước trả sau
  'Trả góp không lãi là quà của cửa hàng. Trả mười hai tháng, niềm vui hết hạn sau ba ngày, đúng lúc bóc hộp.',
  'Ngày xưa mua đồ phải mở ví, đếm tiền, còn biết mình nghèo. Giờ chỉ một chạm, nghèo xong vẫn thấy tiện.',
  'Bần tăng lập quỹ tự thưởng. Cuối tháng, quỹ này lớn hơn quỹ tiết kiệm, nên thưởng thêm vì đã lập quỹ.',
  'Mua trước trả sau là mượn tiền tương lai. Tương lai chưa đòi, nhưng nó có sổ, bần tăng không nhớ đã vay gì.',
  'Thí chủ thấy món giảm nửa giá, mua hai để tiết kiệm gấp đôi. Bần tăng cũng vậy, về mới biết tiêu gấp đôi.',
  'Trà sữa không giải quyết hạn chót. Nó chia hạn chót thành từng ngụm, bần tăng gọi đó là chia nhỏ công việc.',
  'Bần tăng đi chợ với danh sách ba món. Về nhà có bảy món, và tờ danh sách thì bỏ quên ở quầy tính tiền.',
  'Rau tăng giá, chuyển sang thịt. Thịt cũng tăng, chuyển sang ăn ngoài. Đắt hơn, nhưng không phải rửa rau.',
  'Bần tăng chi cho ăn uống. Kế toán ghi chi phí. Bần tăng ghi đầu tư quan hệ, nhưng quan hệ không chia cổ tức.',
  // Chặng 4 — Lưu Sa Hà · Chuông báo, so sánh, mạng xã hội
  'Điện thoại tắt thông báo để bần tăng tập trung. Nhưng vẫn mở mỗi năm phút để xem có thông báo nào không.',
  'Lướt mạng để thư giãn. Hai tiếng sau, mắt mỏi hơn, đầu nặng hơn, nhưng tay vẫn tự động vuốt tiếp.',
  'Trên mạng, ai cũng đang ở một nơi rất đẹp. Bần tăng đang ở nhà, ăn mì, và xem họ ở nơi rất đẹp đó.',
  'Bỏ qua được cuộc gọi nhỡ, không bỏ qua được chấm đỏ. Cuộc gọi là chuyện thiên hạ, chấm đỏ là của bần tăng.',
  'Thí chủ so mình với người khác như so phim với đoạn giới thiệu. Ngắn hơn, đẹp hơn, không phải trả tiền điện.',
  'Bần tăng vuốt màn hình vài ngàn lần mỗi ngày. Cũng là vận động, nhưng ngón tay khỏe lên còn lưng thì không.',
  'Hàng xóm đăng ảnh biển. Bần tăng đăng ảnh nằm trên ghế, chụp góc rộng, ai cũng hỏi bần tăng nghỉ ở đâu.',
  'Nhóm họ hàng một trăm hai mươi tin chưa đọc. Đọc hết, học được bốn cách chữa lưng, ba cách toàn “nghe nói”.',
  'Mỗi thông báo đều quan trọng. Bần tăng để tất cả lại, đợi lúc rảnh, mà lúc rảnh thì không bao giờ đến.',
  // Chặng 5 — Hỏa Diệm Sơn · Hạn chót, sếp, áp lực
  'Hạn chót không tự đến. Nó được hẹn từ tuần trước, còn bần tăng thì ghi vào lịch rồi quên mở lịch.',
  'Sếp bảo cứ thoải mái chia sẻ. Bần tăng chia sẻ xong, sếp chia sẻ lại một tiếng, bần tăng hết thoải mái.',
  'Bần tăng không sợ áp lực. Bần tăng chỉ sợ áp lực đến đúng lúc bần tăng vừa mở một bộ phim.',
  'Họp lúc bốn giờ năm mươi lăm, chốt trước năm giờ. Ai cũng hiểu là quản lý thời gian, chỉ đồng hồ không hiểu.',
  'Sếp hỏi bần tăng làm gì, trả lời thật mất mười phút. An toàn nhất là hỏi lại sếp cần gì, rồi làm y câu đó.',
  'Hai loại hạn chót: loại bần tăng biết từ đầu, loại sếp nhắc phút cuối. Cả hai trễ, chỉ khác ai biết trước.',
  'Một ngày tám tiếng, bần tăng mở hộp thư bốn mươi lần. Mỗi tiếng nghỉ năm lần, đúng chuẩn chăm sóc sức khỏe.',
  'Có ba cách nộp việc: đúng hạn, sớm hơn hạn, và sau hạn kèm câu chuyện đủ hay để hạn chót phải xin lỗi.',
  'Sếp bảo bần tăng phải nhìn xa hơn. Bần tăng nhìn xa đến mức thấy cuộc họp này vẫn chưa kết thúc.',
  // Chặng 6 — Ba Tiêu Động · Đồ đa năng, mua thêm cho gọn
  'Mua nồi chiên không dầu để ăn lành hơn. Trước chiên bằng chảo, giờ chiên bằng nồi, còn lượng dầu giữ nguyên.',
  'Thí chủ mua hộp để nhà gọn hơn. Hộp về, cần thêm kệ đựng các cái hộp. Kệ về, cần thêm một góc tường trống.',
  'Nhà nhỏ, nên mua máy hút bụi cầm tay cho gọn. Nhà nhỏ hơn sau khi có thêm máy, cục sạc và ba cái đầu hút.',
  'Món đồ nào cũng có chế độ tự động. Chỉ cần một người ngồi canh xem nó tự động đúng chưa, người đó là bần tăng.',
  'Bần tăng mua kệ để mọi thứ có chỗ của nó. Giờ mọi thứ đều có chỗ, chỉ có bần tăng là không nhớ chỗ nào.',
  'Lắp xong cái máy, dư ba con ốc. Máy vẫn chạy, nên bần tăng cất ba con ốc vào ngăn kéo, coi như bảo hiểm.',
  'Mỗi món tiện lợi giúp bần tăng làm việc nhanh gấp đôi. Thời gian tiết kiệm, dành để tìm món tiện lợi khác.',
  'Mua kẹp mười hai chức năng. Kẹp giấy, túi, dây sạc; chức năng thứ mười hai là làm bần tăng thấy gọn gàng.',
  'Thí chủ bảo đồ đa năng phải bền. Bần tăng mua bản đẹp hơn, giá gấp đôi, cất trong hộp cho khỏi xước.',
  // Chặng 7 — Bạch Cốt Động · Thành công giả, làm màu
  'Mất hai tiếng chụp ảnh thành công, cả buổi chiều chọn góc. Công việc không thành công, nhưng bức ảnh thì có.',
  'Trên mạng, ai cũng bắt đầu từ con số không. Bần tăng cũng thế, chỉ khác là vẫn đang ở đó.',
  'Sách chưa mở đăng kèm chú thích rất sâu sắc. Hai ngàn lượt xem, không ai hỏi đọc đến đâu, chỉ hỏi mua ở đâu.',
  'Thành công thật không cần ai chứng kiến. Bần tăng tin vậy, nhưng vẫn đăng, để phòng trường hợp.',
  'Hồ sơ ghi cần người có đam mê. Bần tăng có đam mê nghỉ trưa, và bần tăng sẵn sàng theo đuổi nó đến cùng.',
  'Ra quán đẹp để làm việc. Ngồi ba tiếng, chụp bốn mươi tấm, viết hai dòng, một dòng là chú thích ảnh.',
  'Đổi điện thoại để ảnh đẹp hơn. Ảnh đẹp hơn thật, đến mức bần tăng không nhận ra mình trong đó.',
  'Đám cưới sân khấu, pháo hoa, mười tám món. Bần tăng đến muộn, ăn một bát, về đăng ảnh như thể có mặt từ đầu.',
  'Người làm thật thì ít nói. Người làm màu phát sóng trực tiếp. Bần tăng ngồi giữa, vừa ít nói vừa không làm.',
  // Chặng 8 — Tiểu Lôi Âm · Thầy bán khóa học, làm giàu
  'Thầy bảo kiếm mười tỷ nhờ bán khóa học. Bần tăng chưa bán được khóa nào, nhưng học cách thầy kiếm mười tỷ.',
  'Thời gian là tài sản lớn nhất, thầy bảo. Mất bốn mươi tiếng học quản lý thời gian, vừa tiêu hết tài sản.',
  'Nghèo là do tư duy, thầy bảo thế. Bần tăng đổi tư duy bằng cách mua khóa học, giờ nghèo nhưng có tư duy mới.',
  'Học phí cao để lọc người thật sự nghiêm túc. Bần tăng nghiêm túc nhưng chưa đủ tiền, nên vẫn ở ngoài bộ lọc.',
  'Khóa học giúp ngàn người đổi đời. Bần tăng chưa đổi đời, nhưng đổi ảnh đại diện sang ảnh chung với thầy.',
  'Bí quyết làm giàu nằm ở chỗ không nói hết bí quyết. Bần tăng hiểu rồi, nên bần tăng cũng không nói tiếp.',
  'Tư duy triệu phú quan trọng hơn tiền, thầy bảo vậy. Bần tăng có tư duy đó, và đang chờ nó tự đổi ra tiền.',
  'Ra khỏi vùng an toàn, thầy bảo vậy. Bần tăng mở ví ra, vùng an toàn của bần tăng tự rời đi trước.',
  'Bần tăng đăng ký khóa học làm giàu. Học xong, nghèo hơn nhưng tự tin hơn, tự tin đó giúp đăng ký khóa tiếp.',
  // Chặng 9 — Linh Sơn · Sức khỏe, tuổi tác, chính mình
  'Sức khỏe là thứ bần tăng coi trọng nhất. Coi trọng đến mức thức hai giờ sáng để tìm hiểu cách ngủ đủ giấc.',
  'Ai cũng biết ngồi lâu có hại. Bần tăng biết đến mức mỗi tiếng đứng dậy đi một vòng, rồi ngồi xuống chỗ cũ.',
  'Gói tập mười hai tháng là cách tự cam kết. Đến tháng thứ ba vẫn chưa đi, nhưng đã cam kết với phòng tập.',
  'Phòng tập mở năm giờ sáng, đóng mười giờ đêm. Bần tăng chỉ rảnh khoảng giữa, khi phòng tập nghỉ trưa.',
  'Càng lớn, bần tăng càng hiểu mình. Biết rõ mình thích gì, ghét gì, và sẽ trì hoãn việc gì đến phút cuối.',
  'Cơ thể yêu cầu bần tăng ngủ đủ tám tiếng, miễn phí. Bần tăng trả lại bằng bốn tiếng, và cơ thể ghi nợ.',
  'Bần tăng leo bốn tầng cầu thang, thấy tim đập nhanh, nên ngồi nghỉ và uống một ly trà sữa cho lại sức.',
  'Bác sĩ bảo bần tăng giảm cân. Bần tăng bảo để mai. Bác sĩ ghi vào sổ, và hẹn tái khám đúng ngày mai.',
  'Bần tăng không quan tâm tuổi tác. Nhưng đầu gối thì quan tâm, và nó lên tiếng mỗi khi leo cầu thang.',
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
      text: 'Ngày đầu tiên, bần tăng được yêu cầu giới thiệu một điểm mạnh và một điểm yếu. Bần tăng nói điểm mạnh là chịu khó, điểm yếu là chịu khó quá nên việc gì cũng nhận. Sếp gật gù, rồi giao cho bần tăng ba việc ngoài mô tả công việc.',
    },
    {
      id: 'chapter-2',
      chapter: 2,
      title: 'Kinh Để Mai',
      text: 'Thí chủ hỏi bần tăng bao giờ bắt đầu. Bần tăng trả lời: để mai. Câu trả lời đó bần tăng đã chuẩn bị từ năm ngoái, và đến giờ vẫn đúng hạn.',
    },
    {
      id: 'chapter-3',
      chapter: 3,
      title: 'Kinh Ham Vui',
      text: 'Thí chủ mua đồ vì “biết đâu sau này cần”. Bần tăng có cả một tủ như vậy. Ngày cần thật, bần tăng mở tủ, thấy món mình cần đã hết bảo hành từ lâu.',
    },
    {
      id: 'chapter-4',
      chapter: 4,
      title: 'Kinh Chuông Báo',
      text: 'Chuông reo, thí chủ tưởng có người cần mình. Bần tăng mở ra, thấy nhóm họ hàng đang chuyển tiếp một bài thuốc nam, và hỏi bần tăng đã uống chưa.',
    },
    {
      id: 'chapter-5',
      chapter: 5,
      title: 'Kinh Hạn Chót',
      text: 'Hạn chót là thứ duy nhất đến đúng giờ trong ngày của bần tăng. Nó đến lúc chín giờ sáng; bần tăng đến lúc chín giờ mười lăm, tay vẫn cầm ly cà phê.',
    },
    {
      id: 'chapter-6',
      chapter: 6,
      title: 'Kinh Đồ Đa Năng',
      text: 'Thí chủ mua một món đồ đa năng để đỡ phải mua nhiều món. Về nhà, món đó cần thêm ba phụ kiện, một ổ cắm và một người biết dùng. Người biết dùng thì đang đi công tác.',
    },
    {
      id: 'chapter-7',
      chapter: 7,
      title: 'Kinh Làm Màu',
      text: 'Thí chủ đăng ảnh cà phê và cuốn sách chưa mở, gọi đó là bình yên. Hai ngàn người thả tim cũng gọi đó là bình yên. Chỉ có bồi bàn gọi đó là bàn số bảy, chưa trả tiền.',
    },
    {
      id: 'chapter-8',
      chapter: 8,
      title: 'Kinh Thầy Bán Khóa Học',
      text: 'Thầy bảo bí quyết làm giàu là dám nghĩ lớn. Bần tăng nghĩ lớn đến mức mua gói học phí cao nhất. Thầy giàu trước, bần tăng học được bài học đầu tiên.',
    },
    {
      id: 'chapter-9',
      chapter: 9,
      title: 'Kinh Về Đích',
      text: 'Đi hết tám mươi mốt kiếp nạn, bần tăng vẫn chưa thành Phật. Bần tăng chỉ học được một điều: đau lưng thì đổi tư thế, hết việc thì đi ngủ. Chừng đó đủ để gọi là về đích.',
    },
  ];

export const DICTATION_GAME_FINAL_SCRIPTURE: DictationGameFinalScripture = {
  id: 'final',
  title: 'Chân Kinh Tổng Kết',
  text: 'Chân kinh không đưa bần tăng tới Tây Trúc. Nó chỉ đưa bần tăng về đúng chỗ cũ, nhưng lần này bần tăng biết mình để chìa khóa ở đâu.',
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
