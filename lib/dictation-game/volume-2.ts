/**
 * Quyển 2 "Hậu Thỉnh Kinh" (v1.34, issues #139/#141).
 *
 * The same "bần tăng" narrator after Quyển 1: he turned thirty single with a
 * crush; here he becomes a team lead, marries that crush, raises cu Bo, signs
 * a mortgage, watches his parents go online, meets AI at work, sees anh Bát
 * retire early, goes to a class reunion and turns forty. The recurring cast
 * (anh Bát, anh Tĩnh, sếp, mẹ, dì Ba) carries over; places and yêu quái come
 * from the public-domain novel, picked so the original episode fits the
 * theme. All four companions are present from tribulation 0.
 *
 * Tone and rules follow Quyển 1 (content.ts): everyday satire with a warm
 * landing, natural Vietnamese, no copyrighted IP, no real people or brands,
 * no mockery of Buddhism, no jabs at anyone's looks, no medical advice.
 *
 * Ids carry the `q2-` volume prefix. The stored-id types still model Quyển 1
 * only (widening them and the storage schema is #142), so the prefixed ids are
 * cast at the three points below. This volume is defined and validated but
 * not in `DICTATION_GAME_VOLUMES` yet (#142 ships it).
 *
 * Pure data: no Chrome, React or storage.
 */

import { chapterNumberForTribulation } from './cadence';
import type {
  DictationGameChapterScripture,
  DictationGameChapterScriptureId,
  DictationGameFinalScripture,
  DictationGameNgo,
} from './content';
import type {
  DictationGameBoss,
  DictationGameChapter,
  DictationGameCompanion,
  DictationGameNgoId,
} from './data';
import type { DictationGameVolume } from './volume';

const CHAPTERS = [
  {
    id: 'q2-chapter-1',
    number: 1,
    name: 'Bình Đỉnh Sơn',
    theme: 'Lên làm sếp: giao việc, nhắn “Em rảnh không?”, nhân viên Gen Z',
    bossId: 'boss-kim-giac-ngan-giac',
    companionId: null,
  },
  {
    id: 'q2-chapter-2',
    number: 2,
    name: 'Tỳ Bà Động',
    theme: 'Sau khi cưới: bên nội bên ngoại, bao giờ có tin vui, sổ tiền mừng',
    bossId: 'boss-bo-cap-tinh',
    companionId: null,
  },
  {
    id: 'q2-chapter-3',
    number: 3,
    name: 'Hỏa Vân Động',
    theme: 'Làm cha mẹ: con hỏi tại sao, nhóm chat phụ huynh, quỹ lớp',
    bossId: 'boss-hong-hai-nhi',
    companionId: null,
  },
  {
    id: 'q2-chapter-4',
    number: 4,
    name: 'Kim Đâu Động',
    theme: 'Mua nhà, nợ ngân hàng, lãi thả nổi, trả góp',
    bossId: 'boss-thanh-nguu-tinh',
    companionId: null,
  },
  {
    id: 'q2-chapter-5',
    number: 5,
    name: 'Bàn Tơ Động',
    theme: 'Bố mẹ lên mạng: tin giả, gọi video, ảnh chào buổi sáng',
    bossId: 'boss-nhen-tinh',
    companionId: null,
  },
  {
    id: 'q2-chapter-6',
    number: 6,
    name: 'Ô Kê Quốc',
    theme: 'AI vào công ty: chưng cất bản thân, làm nhanh gấp đôi, ai thật ai giả',
    bossId: 'boss-thanh-su',
    companionId: null,
  },
  {
    id: 'q2-chapter-7',
    number: 7,
    name: 'Thiên Trúc Quốc',
    theme: 'Nghỉ việc, hưu non, thất nghiệp chữa lành, chuyển nghề làm nội dung',
    bossId: 'boss-ngoc-tho',
    companionId: null,
  },
  {
    id: 'q2-chapter-8',
    number: 8,
    name: 'Ba Nguyệt Động',
    theme: 'Họp lớp 10 năm: khoe, so, mâm xoay',
    bossId: 'boss-hoang-bao-quai',
    companionId: null,
  },
  {
    id: 'q2-chapter-9',
    number: 9,
    name: 'Thông Thiên Hà',
    theme: 'Tuổi 40: khám tổng quát, kẹp giữa bố mẹ và con, bớt vội',
    bossId: 'boss-rua-trang',
    companionId: null,
  },
] as const satisfies readonly DictationGameChapter[];

const BOSSES = [
  {
    id: 'boss-kim-giac-ngan-giac',
    chapter: 1,
    name: 'Kim Giác & Ngân Giác',
    title: 'Hai Sếp Hồ Lô',
    taunt: 'Ta gọi tên, ngươi có dám dạ không? Dạ rồi thì vào hồ lô, làm nốt cái báo cáo này.',
  },
  {
    id: 'boss-bo-cap-tinh',
    chapter: 2,
    name: 'Bò Cạp Tinh',
    title: 'Nữ Chúa Bên Nội Bên Ngoại',
    taunt: 'Cưới xong tưởng yên à? Tết này ăn bên nội hay bên ngoại, chọn đi. Chọn bên nào cũng bị chích.',
  },
  {
    id: 'boss-hong-hai-nhi',
    chapter: 3,
    name: 'Hồng Hài Nhi',
    title: 'Tiểu Vương Tại Sao',
    taunt: 'Tại sao trời xanh? Tại sao phải ngủ? Tại sao bố không trả lời? Tại sao…',
  },
  {
    id: 'boss-thanh-nguu-tinh',
    chapter: 4,
    name: 'Thanh Ngưu Tinh',
    title: 'Chủ Nợ Kim Cương Trác',
    taunt: 'Binh khí gì ta cũng hút được, lương cũng vậy. Hẹn ngươi mùng năm hằng tháng, hai mươi lăm năm.',
  },
  {
    id: 'boss-nhen-tinh',
    chapter: 5,
    name: 'Nhện Tinh',
    title: 'Bà Hoàng Chia Sẻ',
    taunt: 'Chia sẻ ngay kẻo mất phước! Tin này thật trăm phần trăm, ta đọc trên mạng mà.',
  },
  {
    id: 'boss-thanh-su',
    chapter: 6,
    name: 'Thanh Sư',
    title: 'Đức Vua Chưng Cất',
    taunt: 'Ta ngồi ghế của ngươi ba năm rồi. Họp vẫn chạy, báo cáo vẫn nộp, chẳng ai nhận ra.',
  },
  {
    id: 'boss-ngoc-tho',
    chapter: 7,
    name: 'Ngọc Thố',
    title: 'Thỏ Hưu Non',
    taunt: 'Giã thuốc nghìn năm chán rồi. Ta nghỉ hưu non, xuống trần chữa lành, tiện mở kênh bán hàng.',
  },
  {
    id: 'boss-hoang-bao-quai',
    chapter: 8,
    name: 'Hoàng Bào Quái',
    title: 'Ông Hoàng Họp Lớp',
    taunt: 'Mười năm mới gặp! Giờ đi xe gì, ở quận mấy? Ngồi xuống đi, để ta xoay mâm cho.',
  },
  {
    id: 'boss-rua-trang',
    chapter: 9,
    name: 'Rùa Trắng',
    title: 'Cụ Rùa Hỏi Tuổi',
    taunt: 'Ta sống cả nghìn năm vẫn chưa biết bao giờ thành người. Ngươi mới bốn mươi, vội gì?',
  },
] as const satisfies readonly DictationGameBoss[];

const COMPANIONS = [
  {
    id: 'companion-duong-tang',
    name: 'Đường Tăng',
    title: 'Sếp Cũ Thành Bạn',
    joinsAfterChapter: 0,
    beat: 'Đường Tăng đi cùng từ đầu, giờ hay nhắn: “Giờ hiểu anh chưa?”',
  },
  {
    id: 'companion-bach-long-ma',
    name: 'Bạch Long Mã',
    title: 'Chiến Mã Chở Cả Nhà',
    joinsAfterChapter: 0,
    beat: 'Bạch Long Mã theo từ ván trước, giờ chở thêm cả vợ con.',
  },
  {
    id: 'companion-tru-bat-giai',
    name: 'Trư Bát Giới',
    title: 'Đồng Nghiệp Ham Vui',
    joinsAfterChapter: 0,
    beat: 'Trư Bát Giới có mặt từ đầu, vẫn là người hỏi “trưa nay ăn gì?” sớm nhất.',
  },
  {
    id: 'companion-sa-tang',
    name: 'Sa Tăng',
    title: 'Đồng Nghiệp Trầm Tính',
    joinsAfterChapter: 0,
    beat: 'Sa Tăng có mặt từ đầu, vẫn ít nói, vẫn gánh hành lý cho cả đoàn.',
  },
] as const satisfies readonly DictationGameCompanion[];

/**
 * The 81 Quyển 2 ngộ lines in unlock order, nine per chapter; ids,
 * tribulations and chapters derive from the position.
 */
const NGO_TEXTS = [
  // Chặng 1 — Bình Đỉnh Sơn · Lên làm sếp
  'Lên trưởng nhóm, lương tăng chút xíu, việc tăng gấp đôi. Tăng nhiều nhất là số người nhắn “anh ơi”.',
  'Ngày đầu làm sếp, bần tăng nhắn “Em rảnh không?”. Gửi xong mới giật mình: mình đã thành người mình từng sợ.',
  'Hồi làm nhân viên, ghét nhất là họp. Lên làm sếp mới biết người gọi họp còn ghét nó hơn.',
  'Giao việc cho em mới, em đáp “Ok anh”. Bần tăng đọc mười lần vẫn không biết là ok thật hay ok cho qua.',
  'Góp ý nhẹ, em Gen Z hỏi lại: “Lần này là nhắc nhở nhỏ nhẹ hả anh?”. Bần tăng thấy như mình vừa bị nhắc.',
  'Làm sếp là biết tin xấu sớm hơn mọi người một tuần, và phải cười thêm một tuần cho cả nhóm khỏi lo.',
  'Tự làm thì mười phút. Giao việc, giải thích, sửa lại, giải thích lần hai thì hai ngày. Vẫn phải giao.',
  'Ngày xưa sếp nói “anh tin em”, bần tăng tưởng là động viên. Giờ mới biết đó là câu sếp nói khi hết cách.',
  'Sếp cũ nhắn: “Giờ hiểu anh chưa?”. Bần tăng thả tim. Có những lời xin lỗi, chỉ cần một trái tim là đủ.',
  // Chặng 2 — Tỳ Bà Động · Sau khi cưới
  'Trước cưới bị hỏi bao giờ cưới. Cưới xong đúng ba ngày, câu hỏi đã đổi: bao giờ có tin vui?',
  'Tết đầu sau cưới, câu khó nhất không phải lương bao nhiêu, mà là: mùng Một về bên nội hay bên ngoại?',
  'Đêm tân hôn, hai vợ chồng thức tới hai giờ sáng: mở phong bì, ghi sổ tiền mừng, dò xem ai mừng bao nhiêu.',
  'Cưới xong phải đổi cách gọi “cô chú” thành “bố mẹ”. Tập cả tháng, lần nào gọi cũng run như đang trả bài.',
  'Mẹ vợ gọi hỏi thăm con rể. Câu nào cũng về con gái: “Nó ăn chưa? Nó khỏe không? Con có ăn hiếp nó không?”',
  'Mẹ dặn vợ chồng phải biết nhường nhau. Hai vợ chồng nhường nhau cái việc rửa bát suốt ba năm.',
  'Trước cưới nhắn nhau tới khuya. Sau cưới cả ngày nhắn đúng một câu: “Về mua giùm em bó rau.”',
  'Hai vợ chồng lập quỹ chung để tiết kiệm. Ba tháng sau, quỹ có một cuốn sổ và rất nhiều lời hứa.',
  'Cãi nhau xong ai xin lỗi trước? Người đói trước. Ở nhà bần tăng, người đó luôn là bần tăng.',
  // Chặng 3 — Hỏa Vân Động · Làm cha mẹ
  'Con hỏi “Tại sao trời xanh?”. Giải thích xong, con hỏi tiếp “Tại sao?”. Tới câu thứ bảy, bần tăng bảo hỏi mẹ.',
  'Có con rồi mới biết: ngủ một mạch tới sáng là thứ xa xỉ hơn cả khách sạn năm sao.',
  'Đón con trễ năm phút, con không để ý. Đón sớm năm phút, con mếu vì đang chơi dở với bạn.',
  'Nhóm phụ huynh bình chọn màu áo đồng phục. Ba ngày, bốn mươi tin nhắn, kết quả: vẫn màu năm ngoái.',
  'Họp phụ huynh, bần tăng ngồi bàn cuối như hồi đi học. Cô gọi tên con, bần tăng vẫn giật mình đứng dậy.',
  'Hỏi con hôm nay học gì, con bảo không nhớ. Hỏi bạn nào ngồi cạnh khóc, con kể đủ cả ba đời nhà bạn.',
  'Ngày xưa mẹ bảo “sau này có con rồi biết”. Giờ có con, bần tăng biết thật. Và đã gọi điện xin lỗi mẹ.',
  'Nhóm phụ huynh có hai kiểu người: người hỏi quỹ lớp chi gì, và người im lặng chờ người kia hỏi giùm.',
  'Trẻ con không phun lửa, nhưng phun được một câu làm cả nhà đỏ mặt, thường là ở đám giỗ, trước mặt dì Ba.',
  // Chặng 4 — Kim Đâu Động · Mua nhà, nợ ngân hàng
  'Mua nhà xong, nhà là của mình. Còn sổ hồng thì ngân hàng giữ giùm, hai mươi lăm năm.',
  'Ở nhà mình mà như ở thuê của ngân hàng. Khác cái là chủ nhà này không bao giờ quên ngày thu tiền.',
  'Lãi suất ưu đãi năm đầu đẹp như tình đầu. Sang năm hai thả nổi, nổi lên tận trời.',
  'Lương vừa về, ba phút sau tiền góp đã đi. Tài khoản chỉ kịp chào lương một tiếng rồi tiễn khách.',
  'Người ta hỏi mua nhà chưa. Bần tăng đáp mua rồi: mua được cái phòng khách, phần còn lại đang trả.',
  'Nhà mới có ba phòng ngủ, cả nhà vẫn ngủ chung một phòng: phòng duy nhất đã kịp lắp máy lạnh.',
  'Đi xem nhà mẫu, cái gì cũng đẹp. Về nhà thật mới biết: nhà mẫu không có hóa đơn tiền điện.',
  'Tối nào bần tăng cũng mở bảng tính, tính lại tiền góp, như thể tính thêm lần nữa thì nó sẽ bớt đi.',
  'Ngân hàng nhắn “Chúc mừng sinh nhật quý khách”. Tin duy nhất trong năm từ ngân hàng không kèm con số.',
  // Chặng 5 — Bàn Tơ Động · Bố mẹ lên mạng
  'Mẹ gọi video, màn hình chỉ thấy cái cằm và trần nhà. Mẹ hỏi “Thấy mẹ không con?”. Dạ, thấy rõ quạt trần.',
  'Dạy mẹ gửi ảnh mất một buổi chiều. Từ đó sáng nào mẹ cũng gửi bốn mươi tấm, tấm nào cũng là đĩa trái cây.',
  'Mẹ gửi tin rất gấp: “Chia sẻ ngay kẻo mất phước!”. Bần tăng kiểm tra, tin đó gấp từ sáu năm trước.',
  'Dạy mẹ cách nhận ra tin giả. Mẹ học rất nhanh, giờ con gửi gì mẹ cũng hỏi: “Nguồn đâu con?”',
  'Bố học được cách bình luận. Giờ bài nào của con cũng có một dòng “Bố đây.”, ký tên rõ ràng như viết thư.',
  'Bố không gõ chữ, chỉ gửi tin thoại. Tin nào cũng ba phút: hai phút rưỡi tiếng xe, nửa phút “Alo, nghe không?”.',
  'Mẹ chỉnh cỡ chữ to hết cỡ. Giờ mỗi màn hình điện thoại của mẹ chỉ vừa ba chữ, đọc như đọc bảng hiệu.',
  'Mẹ livestream bán dưa món, ba người xem: bần tăng, vợ và dì Ba. Dì Ba chốt đơn, rồi xin bớt giá.',
  'Ngày xưa mẹ bắt con tắt máy đi ngủ. Giờ con nhắc mẹ đi ngủ lúc mười một giờ, mẹ rep: “Ừ, năm phút nữa.”',
  // Chặng 6 — Ô Kê Quốc · AI vào công ty
  'Họp nào cũng có người hỏi: “Cái này cho AI làm được không?”. Người hỏi chưa bao giờ là người phải làm.',
  'Sếp bảo mỗi người chưng cất bản thân thành AI. Bần tăng chưng cả buổi, ra một con bot chỉ biết nói “dạ”.',
  'Nhờ AI viết email xin nghỉ phép. Nó viết hay quá, sếp duyệt liền, còn khen dạo này em viết có hồn.',
  'AI làm sai thì xin lỗi rất chân thành. Sửa xong lỗi cũ, nó lại xin lỗi rất chân thành cho lỗi mới.',
  'Bản tóm tắt cuộc họp do AI viết dài hơn cả cuộc họp. Thế là phải họp thêm để tóm tắt bản tóm tắt.',
  'Ba tháng nay bot của anh Tĩnh trả lời nhóm chat thay anh. Không ai nhận ra, vì cả hai chỉ nói “Ok”.',
  'AI viết báo cáo, vẽ biểu đồ, dịch mười thứ tiếng. Bị sếp hỏi lúc nửa đêm thì vẫn là bần tăng trả lời.',
  'Hồi xưa sợ bị máy thay thế. Giờ chỉ sợ máy học luôn cái tật để mai tính của mình.',
  'Hỏi AI cách bớt áp lực công việc. Nó trả lời rất hay, rồi xung phong giúp bần tăng nhận thêm ba việc.',
  // Chặng 7 — Thiên Trúc Quốc · Nghỉ việc, hưu non
  'Anh Bát tuyên bố nghỉ hưu non ở tuổi bốn lăm. Nghỉ thì có rồi, chỉ còn thiếu mỗi lương hưu.',
  'Thất nghiệp chữa lành tuần đầu rất vui. Tuần thứ tư nhìn số dư tài khoản, vết thương lại mở ra.',
  'Viết đơn nghỉ việc mất năm phút. Bấm gửi lá đơn đó mất năm tháng.',
  'Nghỉ việc ra làm nội dung, quay một video hai tiếng được mười một lượt xem. Mười lượt là mẹ.',
  'Ngày cuối ở công ty cũ, ai cũng bảo “giữ liên lạc nha”. Nhóm chat chia tay sôi nổi đúng một tuần.',
  'Năm nay bần tăng quyết chỉ lo đời mình. Được ba hôm thì vợ nhắn đóng tiền học. Thôi, lo đời cả nhà.',
  'Thỏ ngọc giã thuốc trên cung trăng cả nghìn năm mới xin nghỉ. Bần tăng giã báo cáo năm năm đã muốn nghỉ.',
  'Bỏ phố về quê trồng rau, tưởng nhàn. Rau mọc chậm hơn deadline, nhưng sâu tới còn nhanh hơn sếp.',
  'Nghỉ việc rồi mới biết, nhớ nhất không phải lương, mà là có người hỏi mình mỗi trưa: “Ăn gì đây?”',
  // Chặng 8 — Ba Nguyệt Động · Họp lớp 10 năm
  'Lớp cấp ba mười năm mới họp. Câu đầu tiên không phải “dạo này sao”, mà là “giờ ở quận mấy?”.',
  'Họp lớp có ba tiết mục: khoe con, khoe xe, và kể ngày xưa ai thích ai, dù người được kể đã có hai con.',
  'Họp lớp, cứ đưa đũa ra là mâm lại xoay. Mười năm gặp lại, bần tăng vẫn chưa gắp được miếng gà nào.',
  'Lớp trưởng năm xưa giờ vẫn là lớp trưởng: vẫn thu tiền, vẫn nhắc ai chưa đóng, vẫn được cả lớp né.',
  'Đăng lại ảnh lớp mười năm trước. Cả lớp vào bình luận, ai cũng chỉ chê đúng cái đầu tóc của chính mình.',
  'Hết chuyện ngày xưa là tới khoảng lặng. Chuyện bây giờ thì ai cũng giấu, nên ngồi nhìn mâm xoay.',
  'Bạn ngày xưa hay chép bài bần tăng, giờ làm giám đốc, vẫn nhớ ơn, bao cả bàn. Về kể không ai tin.',
  'Lúc chia tay ai cũng hẹn năm sau họp tiếp. Cả lớp đều hiểu “năm sau” ở đây là mười năm.',
  'Họp lớp mời cô chủ nhiệm. Cô vẫn nhớ đứa nào hay nói chuyện riêng. Cả bàn lập tức ngồi thẳng lưng.',
  // Chặng 9 — Thông Thiên Hà · Tuổi 40
  'Khám tổng quát, chỉ số nào cũng ghi “theo dõi thêm”. Bần tăng theo dõi kỹ tới mức mất ngủ.',
  'Bốn mươi tuổi: trên đưa bố mẹ đi khám, dưới đưa con đi học, ở giữa là cái lưng không ai đưa đi đâu.',
  'Hai mươi tuổi muốn đổi thế giới. Ba mươi muốn đổi việc. Bốn mươi chỉ muốn đổi cái gối cho đỡ mỏi cổ.',
  'Bốn mươi tuổi bắt đầu nói “hồi đó” nhiều hơn “sắp tới”. Bần tăng đang tập nói lại cho cân.',
  'Bốn mươi tuổi, đi ăn cưới đã được xếp ngồi bàn họ hàng. Giờ tới lượt mình hỏi người ta bao giờ cưới.',
  'Bốn mươi tuổi, đi tiệc về sớm không ai trách. Mọi người còn khen: “Biết giữ sức đó.”',
  'Con hỏi bố bốn mươi tuổi có già không. Bần tăng bảo không. Con gật gù: “Vậy sao bố đứng dậy kêu ối?”',
  'Mẹ bảo bốn mươi mới là bắt đầu. Mẹ cũng bảo y vậy hồi bần tăng ba mươi, chắc sẽ bảo lại hồi năm mươi.',
  'Đi đường bốn mươi năm mới ngộ: không cần tới đích sớm. Có người đi cùng, có bữa cơm chờ, là đủ.',
] as const;

const NGOS: readonly DictationGameNgo[] = NGO_TEXTS.map((text, index) => {
  const tribulation = index + 1;
  return {
    // Cast until #142 widens the stored-id types to volume-prefixed ids.
    id: `q2-ngo-${tribulation}` as DictationGameNgoId,
    tribulation,
    chapter: chapterNumberForTribulation(tribulation),
    text,
  };
});

/** Cast until #142 widens the stored-id types to volume-prefixed ids. */
function q2ChapterId(chapter: number): DictationGameChapterScriptureId {
  return `q2-chapter-${chapter}` as DictationGameChapterScriptureId;
}

const SCRIPTURES: readonly DictationGameChapterScripture[] = [
  {
    id: q2ChapterId(1),
    chapter: 1,
    title: 'Kinh Làm Sếp',
    text: [
      'Một năm sau sinh nhật ba mươi, sếp gọi bần tăng vào phòng, đóng cửa, rót ly nước rồi nói: “Từ tháng sau em lên trưởng nhóm nhé.” Lương tăng một chút, kèm theo một cái ghế có tay vịn và một nhóm năm người, trong đó có cả anh Bát lẫn anh Tĩnh. Anh Bát vỗ vai: “Giờ em là sếp anh rồi, trưa nay sếp bao nha.” Bữa trưa đầu tiên của chức trưởng nhóm tốn gần nửa phần lương vừa tăng.',
      'Thành viên mới nhất là em Vy, vừa ra trường, nhắn tin không bao giờ có chủ ngữ. Bần tăng giao việc, em đáp “Ok anh”. Bần tăng đọc lại mười lần vẫn không biết đó là ok thật hay ok cho qua. Hôm sau bần tăng góp ý nhẹ, em mở to mắt: “Lần này là nhắc nhở nhỏ nhẹ hả anh?” Cả nhóm cười. Bần tăng cũng cười, trong lòng thấy như chính mình vừa bị nhắc.',
      'Bốn giờ năm mươi chiều thứ Sáu, khách gửi yêu cầu gấp. Bần tăng mở nhóm chat, gõ “Em rảnh không?”, rồi ngón tay dừng lại trên nút gửi. Em Vy đang đeo balo, anh Bát đã đứng ở thang máy, anh Tĩnh vừa tắt màn hình. Y hệt bần tăng mấy năm trước. Trong truyện, Kim Giác với Ngân Giác chỉ cần gọi tên, ai dạ một tiếng là bị hút vào hồ lô. Bần tăng xóa tin nhắn, tự mở file.',
      'Mười giờ đêm thì xong. Bần tăng ngộ ra: làm sếp không phải là được giao việc cho người khác, mà là biết việc nào không nên giao lúc năm giờ chiều thứ Sáu. Là biết tin xấu sớm hơn mọi người một tuần, rồi cười thêm một tuần cho cả nhóm khỏi lo. Đang tắt đèn thì điện thoại rung. Sếp cũ, giờ đã lên giám đốc, nhắn: “Còn ở công ty hả? Giờ hiểu anh chưa?”',
      'Sáng thứ Hai, trên bàn bần tăng có một ly cà phê sữa đá kèm mảnh giấy, chữ của anh Tĩnh: “Lần sau cứ nhắn.” Anh Bát để thêm nửa ổ bánh mì, ghi chú: “Anh ăn một nửa rồi, phần em nửa.” Em Vy gửi file sớm một ngày, kèm sticker cúi chào. Bần tăng trả lời sếp cũ bằng một trái tim. Có những câu xin lỗi, sau năm năm, chỉ cần một trái tim là đủ.',
    ].join('\n\n'),
    moral:
      'Làm sếp không phải là được nhắn “Em rảnh không?”. Làm sếp là biết lúc nào không nên nhắn.',
  },
  {
    id: q2ChapterId(2),
    chapter: 2,
    title: 'Kinh Bên Nội Bên Ngoại',
    text: [
      'Crush năm nào giờ là vợ bần tăng. Cưới xong, bần tăng tưởng mình đã qua kiếp nạn lớn nhất đời: từ nay không còn ai hỏi bao giờ cưới. Đêm tân hôn, hai vợ chồng thức tới hai giờ sáng, ngồi giữa một đống phong bì, ghi sổ tiền mừng, dò xem ai mừng bao nhiêu để sau này đi lại cho đúng. Vợ gấp sổ lại, thở dài: “Sổ này là sổ nợ đó anh, trả dần trong mười năm.”',
      'Ba ngày sau, dì Ba gọi. Dì không hỏi bao giờ cưới nữa. Dì hỏi: “Bao giờ có tin vui?” Bần tăng đáp: “Dạ tin vui là tụi con vừa trả xong tiền nhà hàng tiệc cưới ạ.” Dì cười rất to, ghi nhận, rồi quay sang gọi cho vợ bần tăng hỏi lại đúng câu đó, phòng khi chồng trả lời chưa đủ ý.',
      'Gần Tết, câu hỏi khó nhất xuất hiện. Mẹ bần tăng hỏi: “Mùng Một hai đứa về bên nội chứ?” Mẹ vợ hỏi: “Mùng Một hai đứa về bên ngoại nhé?” Cả hai bên đều hỏi rất nhẹ nhàng, nhẹ như cái đuôi con bò cạp. Hai vợ chồng ngồi lập bảng: năm chẵn sáng nội, năm lẻ sáng ngoại, chiều mùng Một đổi bên, quà mua gấp đôi.',
      'Đêm Ba Mươi, hai vợ chồng cãi nhau vì cái bảng đó, không phải vì bảng sai mà vì cả hai đã quá mệt. Cãi xong, theo luật nhà bần tăng, người đói trước sẽ xin lỗi trước. Bần tăng đói trước. Bần tăng nấu hai gói mì, thả thêm hai quả trứng, coi như lời xin lỗi có kèm phụ lục. Vợ ăn xong, nói nhỏ: “Thật ra em cũng sợ mẹ anh không thương em.”',
      'Sáng mùng Một, hai vợ chồng về nội. Mẹ bần tăng gắp cho con dâu miếng thịt to nhất, rồi dặn bần tăng ăn xong phải rửa bát. Chiều sang ngoại, mẹ vợ gắp cho con rể miếng giò to nhất, rồi dặn con gái đừng bắt chồng rửa bát. Tối về, hai đứa nằm cười: hóa ra hai bên chẳng ai giành ai, chỉ mong con mình sang bên kia cũng được thương y như vậy. Bần tăng mở sổ tiền mừng, ghi thêm một dòng: “Tết đầu: hòa.”',
    ].join('\n\n'),
    moral:
      'Bên nội hay bên ngoại không quan trọng bằng chuyện về tới nơi, hai người vẫn còn nắm tay nhau.',
  },
  {
    id: q2ChapterId(3),
    chapter: 3,
    title: 'Kinh Tại Sao',
    text: [
      'Cu Bo nhà bần tăng bốn tuổi, nặng mười sáu ký, mang năng lượng của nguyên một ngọn núi lửa. Sáu giờ sáng, bé đánh thức cả nhà bằng câu hỏi đầu tiên trong ngày: “Bố ơi, tại sao trời sáng?” Bần tăng giải thích về mặt trời. Bé hỏi: “Tại sao có mặt trời?” Tới câu thứ bảy, bần tăng bảo: “Con đi hỏi mẹ đi.” Mẹ đang giả vờ ngủ, rất giỏi.',
      'Tám giờ, nhóm chat phụ huynh lớp Mầm đã có ba trăm tin. Cô nhắn nhắc mai mang áo mưa. Bốn mươi phụ huynh trả lời “Dạ”. Một phụ huynh hỏi lại: “Cô ơi mai có cần mang áo mưa không ạ?” Ba mươi chín người còn lại im lặng, mỗi người ôm một nỗi niềm. Sau đó là màn bình chọn màu áo đồng phục: ba ngày, bốn mươi tin nhắn, kết quả vẫn là màu năm ngoái.',
      'Tối thứ Bảy, cả nhà đi đám giỗ bên nội. Dì Ba hỏi cu Bo: “Con thương ai nhất?” Bé nghĩ một lúc rồi nói to trước cả họ: “Con thương bố, vì nói chuyện với dì Ba xong là bố hay thở dài.” Cả nhà im lặng ba giây. Trẻ con không phun lửa, nhưng phun được một câu làm cả nhà đỏ mặt. Rồi dì Ba cười to nhất: “Dì nói chuyện với bố con xong, dì cũng thở dài y vậy.”',
      'Đêm đó, bé không chịu ngủ, hỏi tiếp: “Bố ơi, tại sao bố phải đi làm?” Bần tăng định nói để kiếm tiền, nhưng biết câu sau sẽ là tại sao cần tiền. Bần tăng nói: “Để mua sữa cho con.” Bé nằm im một lúc, rồi hỏi rất nhỏ: “Vậy con uống ít sữa lại thì bố được ở nhà nhiều hơn hả?”',
      'Bần tăng không trả lời được câu đó. Sáng hôm sau, bần tăng gọi cho mẹ, không có việc gì, chỉ hỏi mẹ ăn sáng chưa. Ngày xưa mẹ hay bảo “sau này có con rồi biết”. Giờ bần tăng biết thật: biết vì sao bố mẹ hay thở dài, và vì sao ngày xưa mình hỏi bao nhiêu câu tại sao cũng không ai đuổi. Cuối tuần đó, bần tăng xin nghỉ một buổi chiều, đưa cu Bo ra công viên, trả lời đủ ba mươi hai câu tại sao, không bảo “hỏi mẹ” lần nào.',
    ].join('\n\n'),
    moral:
      'Con hỏi “tại sao” cả ngày không phải để làm khó bố mẹ. Con chỉ đang tìm cớ nói chuyện với mình thêm chút nữa.',
  },
  {
    id: q2ChapterId(4),
    chapter: 4,
    title: 'Kinh Trả Góp',
    text: [
      'Năm cu Bo lên năm tuổi, hai vợ chồng quyết định mua nhà. Đi xem nhà mẫu, cái gì cũng đẹp: bếp sáng, ban công có cây, cửa sổ nhìn ra sông. Anh tư vấn nói: “Lãi suất ưu đãi năm đầu, anh chị cứ yên tâm.” Bần tăng ký. Chữ ký run run như hồi ký hợp đồng thử việc, chỉ khác là lần này hợp đồng kéo dài hai mươi lăm năm.',
      'Nhận nhà xong, bần tăng mới hiểu cái Kim Cương Trác trong truyện. Thanh Ngưu Tinh giơ cái vòng lên là binh khí của ai cũng bị hút sạch. Khoản trả góp cũng vậy: mùng năm lương về, ba phút sau tiền góp đã đi. Tài khoản chỉ kịp chào lương một tiếng rồi tiễn khách. Cả năm, ngân hàng chỉ gửi đúng một tin không kèm con số: “Chúc mừng sinh nhật quý khách.”',
      'Sang năm thứ hai, lãi thả nổi. Bần tăng có thói quen mới: tối nào cũng mở bảng tính, tính lại tiền góp, như thể tính thêm lần nữa thì nó sẽ bớt đi. Vợ bảo: “Anh tính lần thứ ba trăm rồi đó.” Anh Bát nghe chuyện, an ủi: “Ở nhà mình mà như ở thuê của ngân hàng thôi, có gì đâu.” Rồi anh rủ đi ăn lẩu. Bần tăng từ chối, lần đầu tiên trong mười năm.',
      'Một tối, cu Bo ngồi vẽ tranh. Bé vẽ một ngôi nhà, ba người đứng trước cửa, một con mèo dù nhà không nuôi mèo, và một ông rất to đứng ở góc, đội mũ. Bần tăng hỏi ông đó là ai. Bé đáp: “Ông ngân hàng. Bố nói nhà mình là của ông ngân hàng mà.” Bần tăng cười không nổi, và từ hôm đó thôi than chuyện tiền trước mặt con.',
      'Cuối tuần, cả nhà trải chiếu ăn cơm ngoài ban công. Bếp vẫn sáng, cây vẫn xanh, cửa sổ vẫn nhìn ra sông, dù sông ở xa hơn trong ảnh quảng cáo một chút. Cu Bo chạy vòng vòng phòng khách, hét: “Nhà mình to quá!” Nhà thật ra không to. Nhưng bần tăng nhận ra, Kim Cương Trác hút được tiền lương chứ không hút được tiếng cười trong nhà. Phần đó vẫn là của mình, khỏi trả góp.',
    ].join('\n\n'),
    moral:
      'Nhà thì trả góp hai mươi lăm năm. Tiếng cười trong nhà thì có ngay, không tính lãi.',
  },
  {
    id: q2ChapterId(5),
    chapter: 5,
    title: 'Kinh Nguồn Đâu',
    text: [
      'Gần bảy mươi tuổi, mẹ bần tăng chính thức lên mạng. Bần tăng dạy mẹ cách gửi ảnh mất một buổi chiều. Từ đó, sáng nào mẹ cũng gửi vào nhóm chat gia đình bốn mươi tấm ảnh, tấm nào cũng là đĩa trái cây hoặc chậu lan, kèm dòng “Chúc các con ngày mới bình an”. Bác Hai, người giữ ngôi gửi hoa sen lúc năm giờ sáng nhiều năm nay, lần đầu tiên có đối thủ.',
      'Lần đầu mẹ gọi video, màn hình chỉ hiện cái cằm và trần nhà. Mẹ hỏi: “Thấy mẹ không con?” Bần tăng đáp thấy rõ cái quạt trần ạ. Mẹ xoay máy, giờ thấy rõ con mèo. Hai mẹ con nói chuyện hai mươi phút, trong đó mười lăm phút là hướng dẫn cách cầm máy. Bố ngồi cạnh, không nói gì, chỉ thỉnh thoảng ghé đầu vào khung hình cho con thấy bố vẫn ở đó.',
      'Rồi mạng bắt đầu giăng tơ. Mẹ gửi tin “Chia sẻ ngay kẻo mất phước!”, rồi ảnh một con cá to bằng chiếc xe tải. Bần tăng kiểm tra: tin gấp nhất đã có từ sáu năm trước, còn con cá là do máy vẽ. Bần tăng giải thích. Mẹ buồn, không phải vì tin giả, mà vì lỡ gửi cho cả họ rồi. Dì Ba còn chia sẻ tiếp, kèm dòng “Thật không vậy chị?”.',
      'Bần tăng quyết định dạy mẹ cách nhận ra tin giả: xem nguồn, xem ngày, xem có phải ảnh máy làm không. Mẹ học nhanh hơn bần tăng tưởng. Tuần sau, bần tăng gửi vào nhóm ảnh cu Bo được giấy khen. Mẹ trả lời ngay: “Nguồn đâu con? Ảnh này máy làm hả?” Bần tăng phải gửi thêm video cu Bo cầm giấy khen, mẹ mới chịu thả tim.',
      'Giờ mẹ có kênh riêng, livestream bán dưa món mẹ tự muối. Buổi đầu có ba người xem: bần tăng, vợ bần tăng và dì Ba. Dì Ba chốt đơn hai hũ, rồi xin bớt giá. Mẹ không bớt. Bố cầm máy quay, thỉnh thoảng bình luận “Bố đây.”, ký tên rõ ràng như viết thư. Bần tăng xem hết buổi. Ngày xưa bố mẹ cấm con lên mạng; giờ con ngồi xem bố mẹ trên mạng, thấy vui lạ.',
    ].join('\n\n'),
    moral:
      'Mạng giăng tơ khắp nơi. Cách thoát không phải là cấm bố mẹ lên mạng, mà là ngồi cạnh nhau, cùng hỏi: “Nguồn đâu?”',
  },
  {
    id: q2ChapterId(6),
    chapter: 6,
    title: 'Kinh Chưng Cất',
    text: [
      'Đầu năm, công ty thông báo đưa AI vào mọi phòng ban. Giám đốc, tức sếp cũ của bần tăng, gửi email cho toàn công ty: “AI sẽ giúp anh chị làm nhanh gấp đôi.” Đúng là nhanh gấp đôi thật, nên việc giao cũng gấp đôi. Người vui nhất là anh Bát: anh nhờ AI đặt cơm trưa, AI chọn đúng món anh ăn bốn năm liền, anh cảm động như vừa được ai đó thấu hiểu.',
      'Tháng Ba, phòng nhân sự yêu cầu mỗi người “chưng cất bản thân”: ghi lại cách mình làm việc để máy học theo. Bần tăng ngồi cả buổi, nạp vào đó email, ghi chú và tin nhắn của năm năm. Con bot ra lò. Bần tăng thử hỏi: “Báo cáo xong chưa?” Bot đáp: “Dạ em đang làm rồi ạ.” Bần tăng im lặng. Máy học rất giỏi, học luôn cả cái tật của mình.',
      'Tuần sau, cả phòng phát hiện ba tháng nay bot của anh Tĩnh đã trả lời nhóm chat thay anh. Không ai nhận ra, vì cả hai đều chỉ nói “Ok”. Cả phòng cười, rồi bỗng thấy hơi buồn. Như con Thanh Sư ở Ô Kê Quốc giả làm vua ba năm, triều đình vẫn họp, vẫn chạy, chẳng ai hỏi vua thật đi đâu. Bần tăng tự hỏi nếu mai mình nghỉ, bot ngồi thay thì có ai biết không.',
      'Rồi tới cái đêm khách hàng gửi lời phàn nàn lúc mười một giờ. Bot của bần tăng trả lời rất lễ phép, rất đúng quy trình, và khách giận hơn. Anh Tĩnh, anh Tĩnh thật, gọi cho bần tăng: “Để anh gọi khách.” Anh nói chuyện mười phút, giọng chậm rãi đúng kiểu người trầm tính. Khách nguôi giận, cảm ơn, còn xin tên anh để lần sau gọi thẳng.',
      'Sáng hôm sau, cả nhóm ngồi ăn sáng. AI viết được báo cáo, vẽ được biểu đồ, dịch được mười thứ tiếng. Nhưng gọi cho khách lúc nửa đêm, lặng lẽ đẩy sang cho đồng nghiệp một gói mì, nhớ rằng em Vy không ăn hành, thì vẫn là người. Anh Bát vừa nhai bánh vừa kết luận: “Máy chưng cất được mình, chứ có ăn sáng thay mình được đâu.” Bần tăng thấy đó là câu sâu sắc nhất anh từng nói.',
    ].join('\n\n'),
    moral:
      'Máy học được cách mình làm việc. Còn cách mình thương nhau thì chưa ai chưng cất được.',
  },
  {
    id: q2ChapterId(7),
    chapter: 7,
    title: 'Kinh Hưu Non',
    text: [
      'Bốn mươi lăm tuổi, anh Bát nộp đơn nghỉ việc, tuyên bố nghỉ hưu non. Anh nói đã tính kỹ: tiền để dành đủ sống hai năm, sẽ về quê nuôi gà, trồng rau, mở kênh chia sẻ cuộc sống chậm. Bữa chia tay, cả phòng đi ăn lẩu, anh ăn nhiều nhất và khóc ít nhất. Thỏ ngọc bỏ việc giã thuốc trên cung trăng xuống trần chơi, chắc cũng hớn hở như vậy.',
      'Tháng đầu, kênh của anh Bát ngày nào cũng có video mới: sáng ra vườn, trưa nấu cơm, chiều ngắm hoàng hôn. Video nào cũng có nhạc nhẹ và dòng chữ “Sống chậm lại một chút”. Mỗi video được khoảng mười một lượt xem. Mười lượt là mẹ anh. Lượt còn lại là bần tăng, xem lén trong lúc họp.',
      'Tháng thứ ba, bần tăng về thăm. Anh Bát dậy từ năm giờ cho gà ăn, tưới rau, quay video, dựng video, trả lời bình luận, tối lại livestream bán trứng gà. Rau mọc chậm hơn deadline, nhưng sâu tới còn nhanh hơn sếp. Anh làm mười bốn tiếng mỗi ngày, gấp đôi hồi còn ở công ty, và anh gọi đó là “sống chậm”.',
      'Tối đó, hai anh em ngồi ngoài hiên. Anh Bát thú nhận: thứ anh nhớ nhất không phải lương, mà là cái bàn có tên mình và câu hỏi mỗi trưa “Trưa nay ăn gì?”. Ở quê không ai hỏi câu đó, vì ai cũng ăn ở nhà. Bần tăng không nói gì, chỉ mở nhóm chat phòng cũ, nhắn: “Trưa mai anh Bát ăn gì?” Hai phút sau, anh Tĩnh trả lời: “Bún.” Em Vy gửi ba cái sticker.',
      'Anh Bát không quay lại công ty. Nhưng tháng sau, anh mở một quán cơm trưa nhỏ ở đầu ngõ, ngày bán năm mươi suất, sáng nào cũng gửi thực đơn vào nhóm chat phòng cũ. Cả phòng ở cách hai trăm cây số, chẳng ai ăn được, nhưng ai cũng trả lời. Nghỉ hưu non hóa ra không phải là thôi làm, mà là tìm được một việc khiến mình muốn hỏi người khác “ăn gì chưa”.',
    ].join('\n\n'),
    moral:
      'Nghỉ việc thì dễ, nghỉ thương đồng nghiệp mới khó. Đi đâu cũng nhớ hỏi nhau: trưa nay ăn gì?',
  },
  {
    id: q2ChapterId(8),
    chapter: 8,
    title: 'Kinh Họp Lớp',
    text: [
      'Lớp cấp ba của bần tăng mười năm mới họp một lần. Lớp trưởng năm xưa giờ vẫn là lớp trưởng: vẫn lập nhóm, vẫn thu tiền, vẫn nhắc tên người chưa đóng. Bần tăng chọn áo ba lần, cuối cùng mặc cái áo vợ chọn, vì vợ bảo: “Mặc áo này trông như đang ổn.” Hoàng Bào Quái trong truyện mười ba năm mới gặp lại người xưa; lớp bần tăng mười năm, cảm giác hồi hộp chắc cũng y vậy.',
      'Nhà hàng có bàn tròn, mâm xoay. Câu đầu tiên không phải “dạo này sao” mà là “giờ ở quận mấy?”. Tiếp theo là ba tiết mục quen thuộc: khoe con, khoe xe, và kể chuyện ngày xưa ai thích ai, trong khi người được kể đã có hai con và đang ngồi ngay đó, cười rất gượng.',
      'Mâm cứ xoay. Mỗi lần bần tăng đưa đũa về phía đĩa gà, bạn bên kia lại xoay mâm để rót nước cho ai đó. Tới lần thứ năm, bần tăng bỏ cuộc, quay sang ăn rau. Hùng, ngày xưa hay chép bài bần tăng, giờ làm giám đốc, nhìn thấy, gắp nguyên cái đùi gà bỏ vào bát bần tăng: “Trả nợ bài kiểm tra mười lăm phút năm lớp mười một.” Cuối buổi, Hùng còn bao cả bàn. Về kể không ai tin.',
      'Hết màn khoe là tới khoảng lặng. Chuyện ngày xưa kể hết rồi, còn chuyện bây giờ thì ai cũng giấu. Bạn khoe xe mới đang lo nợ, bạn khoe con học trường xịn cả tuần không gặp con, còn Hùng thì ba tháng nay ngủ không quá năm tiếng. Bần tăng kể chuyện nhà trả góp và cu Bo hỏi tại sao. Không ai hơn, không ai kém. Ai cũng có kiếp nạn riêng, chỉ là kể ra thì ngại, nên khoe cho nhanh.',
      'Lúc chia tay, ai cũng hẹn năm sau họp tiếp, và cả lớp đều hiểu “năm sau” ở đây là mười năm. Nhưng tối đó, nhóm chat lớp có thêm một tin: Hùng gửi tấm ảnh cả lớp năm cuối cấp, kèm dòng “Hồi đó tụi mình chưa có gì, mà cười nhiều ghê.” Ba mươi người thả tim. Không ai khoe gì thêm nữa.',
    ].join('\n\n'),
    moral:
      'Họp lớp không phải để so ai hơn ai. Họp lớp là để nhớ ra hồi chưa có gì, mình đã cười nhiều thế nào.',
  },
  {
    id: q2ChapterId(9),
    chapter: 9,
    title: 'Kinh Bốn Mươi',
    text: [
      'Sinh nhật bốn mươi, bần tăng nhận quà của công ty: một phiếu khám sức khỏe tổng quát. Bần tăng đi khám, đo đủ thứ, chờ ba ngày. Phiếu kết quả gửi về, chỉ số nào cũng có dòng “theo dõi thêm”. Bần tăng theo dõi rất kỹ, kỹ tới mức tối nào cũng mở ra đọc lại, rồi mất ngủ vì mải theo dõi.',
      'Bốn mươi tuổi, bần tăng đứng ở giữa. Sáng chở mẹ đi tái khám, trưa họp với giám đốc, chiều đón cu Bo, tối nghe vợ tính tiền học thêm. Người ta gọi đây là thế hệ bánh mì kẹp: trên có bố mẹ, dưới có con, ở giữa là mình, bị ép mỏng như miếng chả. Anh Bát đọc tới đó, nhắn đúng một câu: “Nghe đói ghê.”',
      'Tối đó, cu Bo hỏi: “Bố bốn mươi tuổi có già không?” Bần tăng bảo không. Bé gật gù: “Vậy sao bố đứng dậy phải kêu ối?” Bần tăng nhớ tới con Rùa Trắng ở sông Thông Thiên, sống cả nghìn năm vẫn hỏi bao giờ mình thành người. Bần tăng mới bốn mươi, cũng chưa biết bao giờ mình thành người lớn cho ra dáng, chỉ biết mình đã thành người hay kêu ối.',
      'Cuối tuần, cả nhà về quê ăn giỗ. Dì Ba giờ đã bảy mươi, không hỏi lương, không hỏi chuyện con cái nữa. Dì chỉ hỏi: “Dạo này ngủ được không con?” Bần tăng định nói “ổn”, rồi lại kể thật: tờ kết quả khám, khoản trả góp, những đêm nằm nghĩ. Dì nghe hết, rồi bảo: “Bốn mươi là còn trẻ, dì bốn mươi còn trèo cây hái ổi.” Mẹ ngồi cạnh thêm vào: “Bốn mươi mới là bắt đầu.” Hồi bần tăng ba mươi, mẹ cũng nói y vậy.',
      'Chiều đó, bần tăng dắt cu Bo ra bờ sông đầu làng. Bé hỏi tại sao sông chảy hoài mà không hết. Bần tăng nói vì sông không vội. Nói xong mới thấy câu đó là để nói cho chính mình. Hai bố con ngồi tới khi mẹ gọi về ăn cơm. Đi đường bốn mươi năm, bần tăng ngộ ra: không cần tới đích sớm. Có người đi cùng, có bữa cơm chờ, là đủ.',
    ].join('\n\n'),
    moral:
      'Bốn mươi chưa phải là đích. Sông còn dài, cứ đi chậm, miễn bên cạnh có người và ở nhà có bữa cơm chờ.',
  },
];

const FINAL: DictationGameFinalScripture = {
  // Cast until #142 widens the stored-id types to volume-prefixed ids.
  id: 'q2-final' as 'final',
  title: 'Chân Kinh Đủ Chỉ Tiêu',
  text: [
    'Cuối năm, chị nhân sự mở sổ kiếp nạn của bần tăng ra đếm. Tám mươi. Chị cau mày: “Chín chín tám mươi mốt mới tròn, còn thiếu một. Sổ thiếu chỉ tiêu là không vào được vòng xét đâu em.” Bần tăng nhớ trong truyện, đoàn thỉnh kinh về tới nơi rồi mới bị phát hiện đếm thiếu một kiếp, phải bổ sung thêm cho đủ. Hóa ra chạy chỉ tiêu cuối năm là truyền thống lâu đời lắm rồi.',
    'Kiếp thứ tám mươi mốt được bổ sung ngay chiều đó: cả phòng đi tất niên trên thuyền dọc sông. Người lái thuyền là bác bảo vệ năm xưa, giờ đã nghỉ hưu. Thuyền ra giữa sông, bác hỏi: “Năm ngoái bác nhờ con hỏi giùm, tất niên công ty có cho bác ghé không, con hỏi chưa?” Bần tăng quên mất. Bác chưa kịp buồn thì một con sóng tới, thuyền chao một cái, cả đoàn ướt sũng, chồng hồ sơ xét thăng chức rơi tõm xuống sông. Anh Tĩnh nhảy xuống vớt, nhanh như người từng sống dưới nước.',
    'Về công ty, cả phòng phơi hồ sơ ngoài ban công. Vài trang dính vào nhau, nhòe mất mấy dòng: “trễ hạn ba lần”, “quên gửi file”. Em Vy ngước nhìn trời: “Trời thương tụi mình.” Buổi xét thăng chức cuối năm diễn ra giống màn phong chức cuối truyện thỉnh kinh: giám đốc đọc tên từng người. Bần tăng lên trưởng phòng. Anh Tĩnh được khen gương mẫu, đáp đúng một chữ: “Dạ.” Anh Bát, giờ là chủ quán cơm, được mời lên lo tiệc tất niên, lo hết chuyện ăn uống kiêm dọn mâm, vui như được làm đúng nghề.',
    'Trước khi về, bần tăng gõ cửa phòng giám đốc, xin thêm một ghế ở bàn tất niên năm sau cho bác lái thuyền. Giám đốc duyệt ngay. Tối đó, cu Bo đưa bần tăng một tờ giấy khen tự vẽ bằng bút sáp: “Con phong bố làm bố giỏi nhất nhà.” Trong tám mươi mốt kiếp nạn, đó là cái chức duy nhất không cần đủ chỉ tiêu. Bần tăng dán nó lên tủ lạnh, cạnh tờ lịch trả góp, và thấy năm nay mình thắng đậm.',
  ].join('\n\n'),
  moral:
    'Sổ kiếp nạn thì đếm cho đủ chỉ tiêu. Còn những người đi cùng mình qua từng kiếp thì đếm sao cho hết.',
};

/** Quyển 2 "Hậu Thỉnh Kinh": defined and validated, shipped by #142. */
export const DICTATION_GAME_VOLUME_2: DictationGameVolume = {
  number: 2,
  name: 'Quyển 2 · Hậu Thỉnh Kinh',
  chapters: CHAPTERS,
  bosses: BOSSES,
  companions: COMPANIONS,
  ngos: NGOS,
  scriptures: SCRIPTURES,
  final: FINAL,
};
