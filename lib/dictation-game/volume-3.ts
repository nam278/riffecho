/**
 * Quyển 3 "Truyền Kinh" (v1.35, issues #148/#149).
 *
 * The same "bần tăng" narrator after Quyển 2: he turned forty as a trưởng
 * phòng with a wife, cu Bo and a mortgage; here he goes from forty-one to
 * sixty-two. He needs reading glasses, becomes the parent online, stands at
 * the exam gate, sends cu Bo off to university, survives a health seminar, a
 * middle-aged tour, cu Bo's wedding and his first grandchild, then retires.
 * The recurring cast (anh Bát, anh Tĩnh, sếp cũ, em Vy, mẹ, bố, dì Ba, bác
 * Hai) carries over and grows old warmly; nobody dies. New faces: Na, cu
 * Bo's wife, and bé Mít, the grandchild. Places and yêu quái come from the
 * public-domain novel, picked so the original episode fits the theme. Three
 * bosses are groups (Tam Tiên, Tê Giác Tinh, Mộc Tiên Tứ Lão); their titles
 * and taunts speak as one lead figure. All four companions are present from
 * tribulation 0.
 *
 * Tone and rules follow Quyển 1 (content.ts) and Quyển 2 (volume-2.ts):
 * deadpan everyday satire, natural Vietnamese, no copyrighted IP, no real
 * people or brands, no mockery of Buddhism, no jabs at anyone's looks, no
 * medical advice (chặng 5 jokes only at the sales pitch).
 *
 * Ids carry the `q3-` volume prefix (`q3-ngo-N`, `q3-chapter-N`, `q3-final`).
 * Shipped as the third entry of `DICTATION_GAME_VOLUMES`: the run after the
 * second Thỉnh Kinh plays it, and later runs replay it.
 *
 * Pure data: no Chrome, React or storage.
 */

import { chapterNumberForTribulation } from './cadence';
import type {
  DictationGameChapterScripture,
  DictationGameFinalScripture,
  DictationGameNgo,
} from './content';
import type {
  DictationGameBoss,
  DictationGameChapter,
  DictationGameCompanion,
} from './data';
import type { DictationGameVolume } from './volume';

const CHAPTERS = [
  {
    id: 'q3-chapter-1',
    number: 1,
    name: 'Hoàng Phong Lĩnh',
    theme: 'Dấu hiệu tuổi: mắt lão, chữ to, tóc bạc, con chê bố là đồ cổ',
    bossId: 'boss-hoang-phong-quai',
    companionId: null,
  },
  {
    id: 'q3-chapter-2',
    number: 2,
    name: 'Hoàng Hoa Quán',
    theme: 'Bố lên mạng: “Bố đây.”, ảnh chào buổi sáng, hỏi AI cách nói chuyện với con',
    bossId: 'boss-bach-nhan-ma-quan',
    companionId: null,
  },
  {
    id: 'q3-chapter-3',
    number: 3,
    name: 'Xa Trì Quốc',
    theme: 'Mùa thi: đứng cổng trường, đoán đề, đoán điểm chuẩn, chọn nguyện vọng',
    bossId: 'boss-tam-tien-xa-tri',
    companionId: null,
  },
  {
    id: 'q3-chapter-4',
    number: 4,
    name: 'Ẩn Vụ Sơn',
    theme: 'Con vào đại học: ở trọ xa, xin tiền, nhà vắng',
    bossId: 'boss-kim-tien-bao',
    companionId: null,
  },
  {
    id: 'q3-chapter-5',
    number: 5,
    name: 'Tỳ Khưu Quốc',
    theme: 'Khám sức khỏe, hội thảo tặng quà, “thần dược” giá cắt cổ',
    bossId: 'boss-bach-loc-tinh',
    companionId: null,
  },
  {
    id: 'q3-chapter-6',
    number: 6,
    name: 'Kim Bình Phủ',
    theme: 'Tour trung niên: xe bốn lăm chỗ, karaoke, khăn choàng, điểm mua sắm',
    bossId: 'boss-te-giac-tinh',
    companionId: null,
  },
  {
    id: 'q3-chapter-7',
    number: 7,
    name: 'Bích Ba Đàm',
    theme: 'Đám cưới con: hai họ, chín ý kiến, mã QR trên thiệp, sổ tiền mừng',
    bossId: 'boss-cuu-dau-trung',
    companionId: null,
  },
  {
    id: 'q3-chapter-8',
    number: 8,
    name: 'Sư Đà Lĩnh',
    theme: 'Trông cháu: cháu vòi, ông bà chiều, bố mẹ trẻ nuôi theo sách',
    bossId: 'boss-bach-tuong',
    companionId: null,
  },
  {
    id: 'q3-chapter-9',
    number: 9,
    name: 'Kinh Cức Lĩnh',
    theme: 'Về hưu: ngày đầu không ai giao việc, hội hưu trí, cờ, thơ, dân vũ',
    bossId: 'boss-moc-tien-tu-lao',
    companionId: null,
  },
] as const satisfies readonly DictationGameChapter[];

const BOSSES = [
  {
    id: 'boss-hoang-phong-quai',
    chapter: 1,
    name: 'Hoàng Phong Quái',
    title: 'Gió Vàng Kính Lão',
    taunt: 'Một cơn gió là ngươi nheo mắt. Chữ nhỏ thế này mà cũng phải giơ ra xa mới đọc à?',
  },
  {
    id: 'boss-bach-nhan-ma-quan',
    chapter: 2,
    name: 'Bách Nhãn Ma Quân',
    title: 'Ông Bố Trăm Mắt',
    taunt: 'Trăm con mắt của ta xem hết story của con. Xem xong còn chụp màn hình gửi mẹ nó.',
  },
  {
    id: 'boss-tam-tien-xa-tri',
    chapter: 3,
    name: 'Tam Tiên Xa Trì',
    title: 'Tam Tiên Đoán Đề',
    taunt: 'Thi với ta ba môn: đứng nắng cổng trường, đoán đề, đoán điểm chuẩn. Dám không?',
  },
  {
    id: 'boss-kim-tien-bao',
    chapter: 4,
    name: 'Kim Tiền Báo',
    title: 'Đại Vương Chuyển Khoản',
    taunt: 'Bố ơi con khỏe, con học tốt, con hết tiền. Ý cuối là ý chính, bố đọc nhanh giùm.',
  },
  {
    id: 'boss-bach-loc-tinh',
    chapter: 5,
    name: 'Bạch Lộc Tinh',
    title: 'Quốc Trượng Thần Dược',
    taunt: 'Một hộp sống trăm tuổi, mua hai tặng thêm nồi cơm. Chỉ hôm nay thôi nha!',
  },
  {
    id: 'boss-te-giac-tinh',
    chapter: 6,
    name: 'Tê Giác Tinh',
    title: 'Tam Tê Trưởng Đoàn',
    taunt: 'Lạnh không đi, nóng không đi, bụi cũng không đi. Riêng điểm mua sắm thì phải ghé!',
  },
  {
    id: 'boss-cuu-dau-trung',
    chapter: 7,
    name: 'Cửu Đầu Trùng',
    title: 'Phò Mã Chín Ý Kiến',
    taunt: 'Chín cái đầu, chín ý kiến: cưới đâu, mời ai, mấy món. Ngươi một đầu thì nghe đi!',
  },
  {
    id: 'boss-bach-tuong',
    chapter: 8,
    name: 'Bạch Tượng',
    title: 'Đại Vương Vòi Quà',
    taunt: 'Ông ơi con muốn cái kia! Vòi của ta dài lắm, cuốn được cả ví của ông.',
  },
  {
    id: 'boss-moc-tien-tu-lao',
    chapter: 9,
    name: 'Mộc Tiên Tứ Lão',
    title: 'Tứ Lão Rủ Rê',
    taunt: 'Về hưu rồi hả? Tối nay vào hội đọc thơ tới khuya, sáng mai ra công viên nhảy.',
  },
] as const satisfies readonly DictationGameBoss[];

const COMPANIONS = [
  {
    id: 'companion-duong-tang',
    name: 'Đường Tăng',
    title: 'Sư Phụ Lên Chức Ông',
    joinsAfterChapter: 0,
    beat: 'Sư phụ vẫn kể kinh; quyển này tới lượt sư phụ đeo kính lão, nhờ con chỉnh cỡ chữ, rồi lên chức ông.',
  },
  {
    id: 'companion-bach-long-ma',
    name: 'Bạch Long Mã',
    title: 'Chiến Mã Chở Cháu',
    joinsAfterChapter: 0,
    beat: 'Bạch Long Mã vẫn nổ máy ngon lành, giờ gắn thêm ghế ngồi cho cháu.',
  },
  {
    id: 'companion-tru-bat-giai',
    name: 'Trư Bát Giới',
    title: 'Chủ Quán Ham Vui',
    joinsAfterChapter: 0,
    beat: 'Trư Bát Giới vẫn mở quán cơm, sau quán vừa làm thêm một sân pickleball.',
  },
  {
    id: 'companion-sa-tang',
    name: 'Sa Tăng',
    title: 'Bạn Già Trầm Tính',
    joinsAfterChapter: 0,
    beat: 'Sa Tăng vẫn ít nói, vẫn xách đồ cho cả đoàn; giờ xách thêm túi bỉm của cháu.',
  },
] as const satisfies readonly DictationGameCompanion[];

/**
 * The 81 Quyển 3 ngộ lines in unlock order, nine per chapter; ids,
 * tribulations and chapters derive from the position.
 */
const NGO_TEXTS = [
  // Chặng 1 — Hoàng Phong Lĩnh · Dấu hiệu tuổi
  'Bốn mốt tuổi, đọc chữ phải đưa ra xa. Đưa mãi hết tay, đang tính nhờ người bên kia đường đọc giùm.',
  'Thực đơn chữ bé, đèn lại mờ. Bần tăng chỉ đại một dòng, hóa ra là số điện thoại của quán.',
  'Kính lão phải có hai cái: một cái để đọc, một cái để đi tìm cái kia.',
  'Sợi tóc bạc đầu tiên, vợ nhổ giùm. Tới sợi thứ năm mươi, vợ bảo thôi để vậy cho sang.',
  'Lớp trẻ viết tắt ba chữ, bần tăng đoán ba ngày. Đoán ra thì chữ đó hết mốt.',
  'Đi hát, bài nào bần tăng chọn cũng nằm trong mục nhạc xưa. Mấy bài đó bần tăng nghe từ hồi mới ra.',
  'Em Vy đọc to chữ trên màn hình cho bần tăng nghe. Đọc rất chậm, rất rõ, như dỗ ông nội.',
  'Vào phòng thì quên mình vào làm gì. Quay ra lại nhớ. Chắc cái cửa giữ trí nhớ của bần tăng.',
  'Cu Bo bảo bố là đồ cổ. Bần tăng mừng: đồ cổ thì không ai dám sai đi đổ rác. Vợ bảo có vợ dám.',
  // Chặng 2 — Hoàng Hoa Quán · Bố lên mạng
  'Học được chữ “aura” của con. Dùng đúng một lần, con bảo chữ đó từ nay hỏng rồi.',
  'Bình luận dưới ảnh con, con xóa ảnh. Bình luận lần hai, con xóa bố.',
  'Kết bạn với con trên mạng để hiểu con hơn. Giờ hiểu rồi: con có hai tài khoản.',
  'Con bảo chuyện vui này kể ra bố không hiểu đâu. Bần tăng năn nỉ con kể. Con nói đúng.',
  'Muốn con trả lời tin nhắn ngay, đừng hỏi thăm. Cứ nhắn: “Bố vừa đổi mật khẩu wifi.”',
  'Con đeo tai nghe, gọi mười câu không nghe. Bố mẹ thì thầm chuyện mua điện thoại, con nghe rõ từng chữ.',
  'Chuyên gia dạy: hãy ngồi cạnh con thật lâu. Bần tăng ngồi cạnh. Con hỏi: “Nhà hết ghế hả bố?”',
  'Thả tim mọi bài của con thì con bảo bố rình. Không thả thì con hỏi mẹ: “Bố giận con hả?”',
  'Con dạy bố dùng điện thoại, thở dài đúng kiểu bố từng dạy bà nội. Cái thở dài này là gia truyền.',
  // Chặng 3 — Xa Trì Quốc · Mùa thi
  'Con thi, cả nhà đi nhẹ nói khẽ. Người duy nhất mở nhạc to trong nhà là con.',
  'Mùa thi, nhóm phụ huynh không ai ngủ được. Con thì ngủ rất ngon, gọi ba lần chưa dậy.',
  'Kiêng chuối vì sợ trượt, kiêng trứng vì sợ điểm không. Cuối cùng con kiêng luôn nghe bố nói.',
  'Bần tăng giảng lại cho con bài toán lớp mười hai. Giảng xong, cả hai cùng không hiểu.',
  'Mua cho con tủ sách luyện thi ba triệu. Con đọc rất kỹ, tới hết lời nói đầu.',
  'Hỏi con làm bài sao, con đáp “cũng được”. Cả nhà họp khẩn, chủ đề: chữ “cũng”.',
  'Điểm chuẩn giống thời tiết. Ai cũng dự báo, và ai cũng ướt.',
  'Điền nguyện vọng: một cho ước mơ, hai cho chắc, ba cho mẹ, bốn cho dì Ba hết hỏi.',
  'Dặn con đừng áp lực. Dặn ngày ba lần, trước mỗi bữa ăn.',
  // Chặng 4 — Ẩn Vụ Sơn · Con vào đại học
  'Con đi học xa, nhà rộng hẳn ra. Rộng tới mức nghe được cái tủ lạnh nó thở.',
  'Con nhắn “Bố ơi”. Chỉ hai chữ mà bần tăng biết cần chuẩn bị bao nhiêu.',
  'Hỏi con có cần gì không, con bảo dạ không cần gì đâu. Kèm số tài khoản, cho bố tiện biết.',
  'Con khoe đã học được cách quản lý chi tiêu. Cụ thể là chi trước, quản lý sau.',
  'Bần tăng trả nợ hai nơi: ông ngân hàng mùng năm, cu Bo mùng sáu. Ông ngân hàng còn biết cảm ơn.',
  'Con tự giặt đồ được rồi, gửi ảnh về khoe. Áo trắng thành áo hồng, con bảo đang mốt.',
  'Nhớ con, bần tăng vào phòng nó ngồi. Ngồi một lúc thì hiểu sao nó hay đóng cửa: phòng này mát thật.',
  'Chín giờ tối gọi, con thì thào đang học nhóm. Phía sau có tiếng hô: “Tới lượt mày kìa!”',
  'Con về thăm nhà hai ngày: một ngày ngủ, một ngày ăn. Lúc đi xách theo nửa cái tủ lạnh.',
  // Chặng 5 — Tỳ Khưu Quốc · Khám sức khỏe, hội thảo tặng quà
  'Hội thảo sức khỏe miễn phí. Miễn phí cửa vào, cửa ra tính sau.',
  'Ba trăm người ngồi nghe bí quyết sống khỏe, từ bảy giờ sáng tới trưa, trong hội trường không cửa sổ.',
  'Người bán bảo thần dược này ngày xưa chỉ vua mới có. Bần tăng nhẩm lại, chưa thấy ông vua nào còn.',
  'Nhân chứng lên kể vừa khỏi mười bảy bệnh. Tuần sau gặp ở hội trường khác, bác khỏi thêm bốn bệnh.',
  'Mua hai hộp tặng nồi, mua ba tặng chăn. Thuốc thì chưa biết sao, chứ đồ nhà bếp ngày càng đủ.',
  'Vợ hỏi hộp này bao nhiêu. Bần tăng chia đôi giá rồi mới dám nói. Vợ vẫn phải ngồi xuống.',
  'Nhóm “Trung niên khỏe mạnh” mỗi ngày ba trăm tin. Đọc cho hết thì không còn thời gian để khỏe.',
  'Bác sĩ trẻ bằng tuổi con mình, dặn câu nào bần tăng cũng “dạ”. Về tới nhà, vợ hỏi bác sĩ dặn gì.',
  'Tối nào vợ cũng rủ đi bộ hai vòng. Vòng đầu cho khỏe, vòng sau vì vợ kể chưa hết chuyện.',
  // Chặng 6 — Kim Bình Phủ · Tour trung niên
  'Tour ba ngày hai đêm. Trừ giờ ngồi xe, chờ nhau và xếp hàng, còn đúng bốn mươi phút du lịch.',
  'Hẹn năm giờ sáng, sáu giờ xe chạy. Một tiếng đó dành để cả đoàn cùng giận người tới trễ.',
  'Đoàn ba mươi lăm người, ba mươi sáu ý kiến. Bác tài cũng có ý kiến.',
  'Micro trên xe chuyền tay không nghỉ. Hỏi nút tắt đâu, bác tài bảo hư từ tour trước rồi.',
  'Ngắm núi qua màn hình điện thoại của người đứng trước. Nhìn chung núi đẹp, hơi lệch khung.',
  'Lịch trình ghi “tham quan làng nghề”. Nghề ở đây là nghề bán hàng.',
  'Khăn mua trên núi, về mới thấy đầu ngõ cũng bán, rẻ hơn. Nhưng đầu ngõ thì không có núi.',
  'Nói “mua làm kỷ niệm” chín lần. Kỷ niệm nặng mười bốn ký, phải mua thêm cái va li.',
  'Về tới nhà, ai cũng nói: “Không đâu bằng nhà mình.” Đi ba trăm cây số để xác nhận.',
  // Chặng 7 — Bích Ba Đàm · Đám cưới con
  'Con muốn cưới nhỏ, ấm cúng, chỉ mời người thân. Kiểm lại thì nhà này có ba trăm người thân.',
  'Chọn ngày cưới: thầy chọn ngày tốt, nhà hàng chọn ngày trống. Nhà hàng cao tay ấn hơn.',
  'Hai họ họp bàn thực đơn cưới bốn tiếng. Đói quá, cả hai họ kéo nhau ra ngoài ăn phở.',
  'Thợ ảnh bảo bố chú rể cười tự nhiên lên. Bần tăng đang cười tự nhiên.',
  'Dì Ba được giao phát thiệp. Dì phát xong báo cáo: thiếu bốn chục tấm, nhà mình in ít quá.',
  'Phong bì có người ghi tên, có người ghi lời chúc, có người quên bỏ tiền. Người quên chúc dài nhất.',
  'Có người quét mã mừng cưới, loa báo “giao dịch thành công”. Cả bàn vỗ tay, tưởng vừa làm lễ xong.',
  'Tập phát biểu trước gương ba tuần. Cái gương khóc trước.',
  'Bắt tay ba trăm khách, nhớ tên được bốn mươi. Với số còn lại, bần tăng nói: “Nhớ ghê luôn á!”',
  // Chặng 8 — Sư Đà Lĩnh · Trông cháu
  'Lên chức ông không cần thi, không cần xét duyệt. Nhận chức xong là đi pha sữa.',
  'Cháu khóc, bần tăng dỗ, cháu khóc to hơn. Bần tăng mếu theo, cháu nín, nhìn đầy thương hại.',
  'Nuôi con thì sợ con hư. Trông cháu thì hư là việc của bố mẹ nó.',
  'Kể chuyện cho cháu ngủ, bần tăng ngủ trước. Cháu đắp chăn cho bần tăng rồi đi lục tủ.',
  'Con dâu hỏi hôm nay Mít có ngoan không. Hai ông cháu nhìn nhau, cùng thống nhất lời khai.',
  'Chơi trốn tìm, bần tăng trốn kỹ quá, cháu bỏ đi ăn bánh. Nửa tiếng sau bần tăng vẫn đang thắng.',
  'Cháu tập đi, bần tăng khom lưng theo sau. Hết buổi, cháu đứng thẳng được, bần tăng thì không.',
  'Dạy cháu gọi “ông”. Nó gọi cái quạt, con mèo và bác giao hàng là ông, trừ bần tăng.',
  'Cháu hỏi: “Tại sao ông có nếp nhăn?” Bần tăng đáp: “Con hỏi bà đi.” Trong phòng, bà lập tức ngáy.',
  // Chặng 9 — Kinh Cức Lĩnh · Về hưu
  'Về hưu ngày đầu, ăn mặc chỉnh tề, ra cửa đứng một lúc rồi đi vào. Tính là đã đi làm.',
  'Cả đời chờ tới thứ Bảy. Về hưu ngày nào cũng thứ Bảy, nên phải hỏi vợ hôm nay thứ mấy.',
  'Điện thoại im cả tuần. Có cuộc gọi tới, bần tăng mừng quá, nói chuyện với tổng đài nửa tiếng.',
  'Ở nhà cả ngày mới biết vợ điều hành cái nhà này chặt hơn mấy đời giám đốc cộng lại.',
  'Vào hội cờ, hội thơ, hội cây, hội bóng. Lịch kín quá, bần tăng phải xin nghỉ phép.',
  'Nhảy dân vũ, cả đội bước trái, bần tăng bước phải. Đứng từ phía bần tăng nhìn thì cả đội sai.',
  'Kế hoạch đổi đời từ thứ Hai, đã viết hơn nghìn tờ. Về hưu, thứ Hai cuối cùng cũng rảnh.',
  'Lương hưu không nhiều, được cái không phải họp. Tính theo đầu cuộc họp thì lời to.',
  'Đi hết ba quyển mới ngộ: không có kiếp nạn cuối cùng. Chỉ có kiếp nạn đã chốt, đang chờ góp ý.',
] as const;

const NGOS: readonly DictationGameNgo[] = NGO_TEXTS.map((text, index) => {
  const tribulation = index + 1;
  return {
    id: `q3-ngo-${tribulation}`,
    tribulation,
    chapter: chapterNumberForTribulation(tribulation),
    text,
  };
});

const SCRIPTURES: readonly DictationGameChapterScripture[] = [
  {
    id: 'q3-chapter-1',
    chapter: 1,
    title: 'Kinh Kính Lão',
    text: [
      'Bốn mươi mốt tuổi, một sáng thứ Hai, giám đốc nhắn cho bần tăng một tin. Bần tăng đọc không ra. Đưa máy ra xa, hơi rõ. Xa nữa, rõ hơn. Tới lúc chữ rõ hẳn thì cánh tay đã hết, phải nhờ cu Bo đứng cuối phòng giơ máy lên. Con đọc giùm luôn: “Em rảnh không.” Rồi kéo xuống: “Còn mười dòng nữa bố ơi, chắc là bố không rảnh đâu.”',
      'Đại đồ đệ của bần tăng lửa mắt kim tinh, vậy mà gặp Hoàng Phong Quái thổi cho một ngụm gió vàng cũng nước mắt giàn giụa, hết thấy đường. Bần tăng thì khỏi cần yêu quái ra tay. Chỉ cần một cái thực đơn in chữ nghiêng.',
      'Vợ dẫn đi cắt kính. Anh bán kính nói nhỏ như báo tin buồn: “Kính lão anh ạ.” Bần tăng hỏi có loại nào tên khác không. Anh bảo có loại “kính hỗ trợ nhìn gần cho người năng động”, đắt hơn hai trăm. Bần tăng lấy ngay loại đó. Đeo vào soi gương, thấy bố mình đang nhìn lại, vẻ mặt rất năng động.',
      'Kính mới giúp bần tăng thấy rõ nhiều thứ: nhà có bụi, vở cu Bo có điểm bốn, và hóa đơn điện không phải một triệu hai mà là hai triệu mốt. Cu Bo học lớp ba, lễ phép đề nghị bố tháo kính ra cho đỡ mỏi mắt. Vợ nghe tới hóa đơn cũng đề nghị y vậy.',
      'Bần tăng gọi về than chữ bây giờ in nhỏ quá. Mẹ bảo máy của mẹ chỉnh chữ to nhất, mỗi màn hình vừa đúng ba chữ, đọc tin của con phải kéo bảy lần, nên tin nào mẹ cũng thuộc. Bần tăng im lặng, vì tin của mẹ mình toàn đọc lướt. Tối đó bần tăng chỉnh chữ to bằng của mẹ, mở tin mới nhất ra đọc cho đàng hoàng. Ba chữ đầu: “Con ơi mẹ”. Kéo xuống: “gửi nhầm đó”.',
    ].join('\n\n'),
    moral:
      'Mắt mờ là trời thương: tới tuổi này, nhiều thứ nhìn rõ quá cũng mệt.',
  },
  {
    id: 'q3-chapter-2',
    chapter: 2,
    title: 'Kinh Bố Đây',
    text: [
      'Cu Bo mười bốn tuổi, có tài khoản riêng, có bạn riêng, có cả thứ gọi là “aura” mà bố hễ lại gần là tụt. Bần tăng lập tài khoản theo dõi con, thề chỉ xem thôi. Giữ lời được mười một phút. Tới tấm ảnh thứ hai, ngón tay tự gõ: “Bố đây.” Có dấu chấm đàng hoàng, y như ông nội nó ngày xưa.',
      'Bách Nhãn Ma Quân cởi áo ra là trăm con mắt sáng lóa dọc sườn, ai gặp cũng chạy. Bần tăng chỉ có hai con mắt với một cái kính lão, mà story của con không sót cái nào. Xem lúc sáu giờ sáng, xem xong lỡ tay thả mặt cười ra nước mắt vào ảnh con đang buồn. Ảnh biến mất. Con bảo lỗi mạng. Hôm đó mạng nhà bần tăng lỗi đúng chín lần.',
      'Cùng tuần đó, bác Hai tuyên bố nghỉ ca hoa sen năm giờ sáng, nhìn quanh tìm người kế vị. Bần tăng nhận ngôi, gửi tấm đầu tiên: hoa sen, chữ kim tuyến, chúc cả nhà ngày mới an lành. Cu Bo trả lời sau ba giây: “Bác Hai cầm nhầm máy bố hả?” Bần tăng đọc xong, thấy mình vừa già thêm một thế hệ.',
      'Bần tăng nhờ AI soạn cách nói chuyện với con tuổi dậy thì, in ra ba trang, gõ cửa phòng, đứng đọc to từng ý. Tới gạch đầu dòng thứ tư, “hãy để con thấy bố tự nhiên”, con nói: “Ừa.” Rồi cửa đóng lại, rất tự nhiên. Anh Tĩnh nghe kể, nhắn đúng ba chữ: “Im đi em.” Đó là lời khuyên dạy con ngắn nhất bần tăng từng nhận, và là lời duy nhất có tác dụng.',
      'Bần tăng im được một tháng. Không bình luận, không thả gì, xem cũng đợi tới tám giờ cho đỡ đáng ngờ. Một tối con nhắn riêng: “Bố bệnh hả?” Bần tăng đáp: “Bố đây.” Con gửi cho một đoạn tự đàn, kèm lệnh: “Đừng share nha bố.” Bần tăng giữ lời tuyệt đối, không share cho ai, chỉ cầm máy đi cho vợ, bà nội, anh Tĩnh và cô bán bánh mì xem.',
    ].join('\n\n'),
    moral:
      'Muốn con chịu nói chuyện thì đừng nói gì hết. Nó sẽ lo, rồi nó hỏi.',
  },
  {
    id: 'q3-chapter-3',
    chapter: 3,
    title: 'Kinh Đoán Đề',
    text: [
      'Năm cu Bo thi tốt nghiệp, bần tăng năm mươi mốt tuổi. Con ôn đề. Mẹ nó ôn thực đơn. Bần tăng ôn đường tới cổng trường, chạy thử ba lần, bấm giờ cả ba, dù trường cách nhà tám trăm mét và con đi con đường đó ba năm rồi.',
      'Nhóm phụ huynh có ba ông được tôn làm đại tiên. Ở Xa Trì Quốc ngày xưa cũng có ba vị đại tiên, cầu trúng một trận mưa mà được cả nước nghe lời hai mươi năm. Ông thứ nhất đoán đề Văn. Ông thứ hai đoán điểm chuẩn. Ông thứ ba đoán hai ông kia sai. Tới giờ, chỉ có ông thứ ba là chưa trật lần nào.',
      'Sáng thi, nắng ba mươi sáu độ, phụ huynh đứng kín cổng, không ai vào được mà cũng không ai chịu về. Đề Văn vừa ra, hai vị đại tiên cùng nhắn: “Thấy chưa, tôi nói rồi mà.” Hai ông nói hai bài khác nhau, đề ra bài thứ ba. Cả nhóm vẫn cảm ơn rối rít, xin luôn đề Toán.',
      'Con bước ra, hai mươi phụ huynh cùng quay lại nhìn như dò vé số. Bần tăng hỏi sao con. Con đáp: “Ổn.” Tối đó gia đình họp, chia ba phe: phe cho rằng ổn là tốt, phe cho rằng ổn là tiêu rồi, và phe bà nội, cho rằng cháu đói. Bà nội nấu bát bún. Ăn xong con nói nhiều hẳn ra. Phe bà nội thắng.',
      'Buổi cuối, con thấy bố ướt hết lưng áo, bèn bảo: “Bố về đi, nắng.” Bần tăng sững người: ba mươi ba năm trước mình cũng nói đúng câu đó với bố. Tối bần tăng gọi về quê, cảm ơn bố hồi đó đứng chờ con. Bố cười khà khà: “Chờ gì. Hôm đó xe bố hư.” Mẹ giành máy: “Hư ba ngày liền, ngày nào cũng hư đúng trước cổng trường.” Bên kia im lặng một lúc, rồi bố kêu dạo này tai bố nghe không rõ.',
    ].join('\n\n'),
    moral:
      'Thầy đoán trật ba năm vẫn đông khách. Lúc đang lo, nghe sai còn dễ chịu hơn không nghe gì.',
  },
  {
    id: 'q3-chapter-4',
    chapter: 4,
    title: 'Kinh Chuyển Khoản',
    text: [
      'Cu Bo đậu nguyện vọng hai. Cả nhà ăn mừng như nguyện vọng một, vì dì Ba có hỏi thì cũng chỉ cần đáp “dạ đậu rồi”. Năm mươi hai tuổi, bần tăng chở con ra bến xe bằng Bạch Long Mã. Con hứa tới nơi sẽ nhắn. Con nhắn thật, hai chữ: “Con tới.” Rồi mất hút ba tuần trong Ẩn Vụ Sơn, nơi quanh năm mù sương và cứ mẹ gọi là mất sóng.',
      'Tuần thứ tư, sương tan. “Bố ơi con khỏe, con học tốt, con hết tiền.” Kim Tiền Báo ngày xưa có kế hoa mai: ba tên yêu cùng giả làm đại vương, dụ mỗi người chạy một ngả. Cu Bo một mình diễn đủ ba vai. Cùng một tối, nó xin mẹ tiền nhà, xin bà nội tiền sách, xin bố tiền đồ dùng, lời lẽ mỗi nơi một kiểu, kiểu nào cũng xúc động.',
      'Kế chỉ vỡ khi bà nội khoe vào nhóm gia đình: “Bà vừa gửi cháu tiền mua sách.” Mẹ nó nhắn: “Con cũng vừa gửi.” Bần tăng nhắn: “Nguồn đâu?” Cu Bo vào nhóm, thấy đủ mặt ba nhà tài trợ. Màn hình báo con đang gõ, gõ rất lâu. Cuối cùng nó gửi một tấm ảnh hoa sen.',
      'Có hôm con gọi mà không xin gì. Nó hỏi canh chua nấu sao. Mẹ nó chỉ qua video, bần tăng cầm máy, quay trúng trần nhà suốt buổi. Con nếm một muỗng: “Không giống của mẹ.” Vợ quay mặt đi, bảo bụi bay vào mắt. Bần tăng đang tìm lời an ủi thì con nói tiếp: “Ngon hơn á mẹ.” Vợ quay lại ngay, mắt ráo hoảnh, hỏi con đã bỏ cái gì vào.',
      'Cuối tháng, bần tăng chuyển khoản cho con, nội dung ghi: “Tiền nhớ con.” Ba phút sau con trả lời: “Con cũng nhớ bố. Mà tiền nhớ này tiêu được không bố?” Bần tăng bảo được. Tháng sau, tới ngày đó chưa thấy gì, con nhắn trước: “Bố ơi, bố hết nhớ con rồi hả?”',
    ].join('\n\n'),
    moral:
      'Khoảng cách không ngăn được tình thương. Nó cũng không ngăn được chuyển khoản.',
  },
  {
    id: 'q3-chapter-5',
    chapter: 5,
    title: 'Kinh Thần Dược',
    text: [
      'Năm mươi tư tuổi, một người bạn cũ rủ bần tăng đi hội thảo sức khỏe, vào cửa tự do, có quà mang về. Người dẫn chương trình mở màn: “Xin chào các anh chị trẻ trung!” Ba trăm mái đầu hoa râm nhìn quanh, tìm xem là ai. Bần tăng cũng nhìn quanh, rồi quyết định là nói mình, và ngồi lại tới cuối.',
      'Bạch Lộc Tinh vốn là con hươu của ông Thọ, trốn xuống trần làm quốc trượng, chào vua bài thuốc trường sinh. Lý lịch vậy là quá đẹp, ở sát vách ông Thọ cơ mà. Hộp thần dược hôm đó cũng lý lịch đẹp: trăm loại lá quý, công thức gia truyền. Bần tăng hỏi lá gì, họ bảo bí mật. Bần tăng hỏi bao nhiêu tiền, họ trả lời nhanh lắm.',
      'Mua một hộp tặng một nồi cơm điện. Bần tăng ra về, tay trái thần dược, tay phải cái nồi, lòng thanh thản như vừa lời cái nồi. Vợ hỏi hộp gì vậy. Bần tăng bảo quà. Vợ rút trong hộp ra tờ hóa đơn, đọc, đi tìm kính, đọc lại, rồi đưa cho bần tăng đọc. Nửa tháng lương. Có những lúc bần tăng ước gì mình chưa cắt kính.',
      'Cu Bo tra tên thuốc trên mạng, ra đúng một kết quả: trang của người bán. Phần đánh giá được năm sao, cũng do người bán chấm. Con gọi về: “Bố cần con giải thích, hay bố tự hiểu?” Bần tăng vớt vát: “Nguồn đâu mà con nói vậy?” Con im lặng. Bần tăng cũng im lặng. Câu đó dùng ba đời, hôm nay mới thấy nó quay lại cắn chủ.',
      'Hộp thần dược nằm trong tủ, không ai dám uống, cũng không ai dám vứt, vì nửa tháng lương. Cái nồi thì ngày nào cũng nấu, cơm dẻo lạ lùng. Cuối tuần mẹ lên chơi, tám mươi lăm tuổi, ăn liền ba bát, hỏi nồi này mua ở đâu mà tốt vậy. Bần tăng đáp: “Nồi này quý lắm mẹ. Mua nó, người ta tặng kèm một hộp thuốc.”',
    ].join('\n\n'),
    moral:
      'Thần dược chữa đúng một bệnh: bệnh thừa tiền. Uống hộp đầu là khỏi.',
  },
  {
    id: 'q3-chapter-6',
    chapter: 6,
    title: 'Kinh Mời Đoàn Di Chuyển',
    text: [
      'Năm mươi sáu tuổi, hội đồng niên của vợ tổ chức tour đi xem hội hoa đăng. Xe bốn mươi lăm chỗ, ba mươi lăm người, bốn mươi hai va li, cho ba ngày hai đêm. Bần tăng đi với chức danh “chồng”, nhiệm vụ cụ thể là xách. Anh Tĩnh cũng đi, vì vợ anh học cùng lớp với vợ bần tăng, và vì hễ đi đường xa thì kiểu gì hành lý cũng về tay anh Tĩnh.',
      'Hàng ghế đầu có ba ông bạn già. Kim Bình Phủ ngày xưa có ba con tê giác: một con tránh lạnh, một con tránh nóng, một con tránh bụi, sống với nhau nghìn năm rất hòa thuận. Đó là vì ngày xưa chưa có máy lạnh trên xe. Ông sợ lạnh mặc ba áo, xin tắt. Ông sợ nóng xin mở hết cỡ. Ông sợ bụi xin đừng ai mở cửa sổ. Bác tài chỉnh hai mươi lăm độ, cả ba ông cùng không hài lòng, thế là xe yên.',
      'Mỗi điểm dừng ba mươi phút: năm phút xuống xe, mười lăm phút chụp chung, mười phút tìm ông sợ bụi, vì ông bịt kín quá không ai nhận ra. Cu Bo xem ảnh, hỏi: “Sao mẹ đứng có một kiểu mà chụp ba chục tấm vậy?” Vợ bảo đó là ba chục người khác nhau. Cu Bo phóng to từng tấm, rồi xin lỗi mẹ.',
      'Ngày cuối, hướng dẫn viên cầm cờ hô khản giọng: “Mời đoàn mình di chuyển lên núi!” Không ai di chuyển. Cả đoàn đang ở quầy đặc sản, nơi cô bán hàng vừa khen đoàn này trẻ hơn hẳn đoàn hôm qua. Bần tăng hỏi ra, đoàn hôm qua là câu lạc bộ hưu trí. Anh Tĩnh không mua gì, chỉ đứng cạnh cửa. Lúc xe chạy, trên tay anh có ba mươi bốn cái túi của ba mươi bốn người.',
      'Đêm hoa đăng, đèn trôi sáng cả khúc sông. Vợ kéo bần tăng tách đoàn, ra ghế đá ngồi riêng, bảo hai mươi mấy năm mới có lúc đi chơi mà không phải trông ai. Ngồi được đúng bốn phút thì loa gọi tên cả hai, báo đoàn có hai cháu đi lạc. Cuối bến, anh Tĩnh ôm ba mươi bốn cái túi, nhìn thẳng về phía ghế đá, rồi quay đi chỉ đường cho người ta tìm hướng ngược lại.',
    ].join('\n\n'),
    moral:
      'Đi tour là trả tiền để bị gọi dậy lúc năm giờ. Ở nhà vợ cũng gọi, mà miễn phí.',
  },
  {
    id: 'q3-chapter-7',
    chapter: 7,
    title: 'Kinh Hai Họ',
    text: [
      'Năm mươi tám tuổi, cu Bo dẫn Na về xin cưới. Na xung phong rửa bát. Bần tăng đứng cạnh, rất thông cảm: hồi ra mắt mình cũng xung phong đúng một lần, và tới giờ vẫn đang rửa. Hai đứa xin một đám cưới nhỏ, ba mươi khách, một bữa trưa. Bần tăng gật đầu liền. Trong cả câu chuyện này, đó là lần duy nhất có người gật đầu liền.',
      'Phò mã Cửu Đầu Trùng ở Bích Ba Đàm một thân chín đầu, đánh với nó phải canh đủ chín phía. Nhà bần tăng chỉ có một chú rể, nhưng ban cố vấn thì đủ chín đầu. Nhà gái muốn làm ở quê. Bà nội gần chín mươi muốn có xôi gấc. Dì Ba muốn mời thêm, “kẻo người ta trách”. Người ta là ai thì dì chưa nói, nhưng dì đã cộng vào sáu bàn.',
      'Na rụt rè xin in mã QR lên thiệp cho bạn ở xa. Các cụ giật mình: vậy khác gì đòi tiền trước. Họp hai tiếng, chốt in thật nhỏ, ở mặt sau. Các cụ đeo kính lão vào soi, soi xong thì bốn cụ quét luôn cho tiện. Vợ lục tủ, lôi ra cuốn sổ tiền mừng ngày xưa mà vợ gọi là sổ nợ, dò lại từng tên. Gần ba mươi năm, còn dài hơn nợ nhà, cuối cùng cũng tới ngày thu.',
      'Đám cưới nhỏ, ba mươi bàn. Anh Bát sáu mươi tư tuổi nhận nấu cỗ, món nào cũng nếm ba lần cho chắc, tới món thứ tám thì xin nằm nghỉ. Dì Ba nắm tay Na: “Bao giờ có tin vui hả con?” Cu Bo đỡ lời: “Dạ tin vui là tụi con vừa trả xong tiền cỗ ạ.” Dì lắc đầu: “Câu này bố con dùng rồi. Đổi câu khác.”',
      'Tới lượt bố chú rể phát biểu. Bần tăng có hai trang giấy, soạn ba tuần, tên file là “final_that_su_lan_cuoi”. Lên tới sân khấu mới biết bỏ quên kính. Chữ nhòe hết, bần tăng đành nói đại một câu: “Về nhà nhớ hỏi nhau ăn gì chưa.” Cả rạp vỗ tay, nhiều người lau mắt, khen ngắn mà thấm. Ở bàn đầu, anh Bát giơ cặp kính lên, gọi to: “Kính em nè, còn hai trang nữa đọc không?”',
    ].join('\n\n'),
    moral:
      'Đám cưới là ngày vui của hai người, do chín người quyết định, cho ba trăm người ăn.',
  },
  {
    id: 'q3-chapter-8',
    chapter: 8,
    title: 'Kinh Trông Cháu',
    text: [
      'Lên chức ông được hai năm, bần tăng nhận ca trực lớn đầu tiên: một chiều Chủ nhật, một mình với bé Mít. Bà nội đi tập dân vũ. Na dán lên tủ lạnh tờ nội quy, chữ rất đẹp: không màn hình, không đút, không kẹo. Bần tăng đi làm gần bốn mươi năm, chưa gặp nội quy nào có ba dòng mà khó vậy.',
      'Ba giờ, Mít không chịu ăn. Bần tăng đút một thìa, lý luận rằng một thìa thì chưa gọi là đút, gọi là giới thiệu món. Ba rưỡi, Mít khóc. Bần tăng mở hoạt hình trên máy tính bảng, nhưng úp màn hình xuống cho cháu nghe tiếng thôi, vậy đâu phải xem. Mít lật lên. Nội quy còn một dòng.',
      'Bốn giờ, Mít chỉ lên nóc tủ: “Ông ơi con muốn cái kia!” Voi trắng ở Sư Đà Lĩnh có cái vòi, cuốn trúng ai là người đó hết cựa. Mít không cần vòi, chỉ cần một ngón tay. Bần tăng nhắn vào nhóm “Các ông ơi”, hỏi cách giấu kẹo. Anh Tĩnh cũng vừa lên chức ông, đáp hai chữ: “Giấu cao.” Bần tăng nhìn lên nóc tủ. Cao lắm rồi, chính bần tăng phải bắc ghế mới lấy xuống được.',
      'Năm giờ, Mít ngủ gục trên ngực bần tăng, miệng còn thơm mùi dâu. Bần tăng nằm im một tiếng rưỡi, tê từ vai xuống chân. Cả đời đi họp, đây là buổi đầu tiên bần tăng mong nó kéo dài. Bần tăng nhắn bằng một ngón tay cho mẹ, chín mươi hai tuổi, thú nhận chuyện viên kẹo. Mẹ trả lời: “Có một viên hả? Hồi cu Bo mẹ cho cả gói.”',
      'Na về, nhìn tờ nội quy, nhìn vỏ kẹo, nhìn cái ghế còn nằm ngay dưới nóc tủ. Bần tăng khai trước: “Kẹo nó rơi xuống.” Na gật đầu rất hiền, lấy bút viết thêm dòng thứ tư: “Mỗi buổi được rơi một viên.” Mít chưa biết chữ nhưng đứng xem chăm chú lắm. Chủ nhật sau, bần tăng vừa tới đã thấy cháu kéo sẵn cái ghế ra dưới nóc tủ, ngồi chờ kẹo rơi.',
    ].join('\n\n'),
    moral:
      'Ông bà không làm hư cháu. Ông bà chỉ kiểm tra giùm xem nội quy có chỗ nào hở.',
  },
  {
    id: 'q3-chapter-9',
    chapter: 9,
    title: 'Kinh Về Hưu',
    text: [
      'Sáu mươi hai tuổi, bần tăng về hưu. Em Vy, giờ là giám đốc, đọc diễn văn xong thì bê ra món quà: chậu cây héo. Chậu này bần tăng nhận hôm thử việc, bàn giao cho em hồi lên trưởng nhóm, và gần bốn mươi năm nay nó héo không nghỉ ngày nào. Nó đã qua bốn đời giám đốc, hai lần sửa văn phòng, ba đợt tinh giản. Em Vy rơm rớm: “Em không dám bỏ. Nó thâm niên hơn em.”',
      'Anh Tĩnh nghỉ trước một năm, về dự, phát biểu: “Chúc mừng.” Anh Bát chạy hai trăm cây số mang lên nguyên nồi lẩu, vì chia tay không có lẩu thì chưa hợp lệ. Sáng hôm sau, sáu giờ bần tăng tự dậy, mặc sơ mi, ra tới cửa mới nhớ. Mười giờ, bần tăng đã uống ba ấm trà và tưới chậu cây hai lượt. Cái cây trông rất hoang mang, trước giờ có ai tưới nó đâu.',
      'Rồi điện thoại rung. Sếp cũ, nghỉ hưu đã lâu, nhắn: “Em rảnh không?” Theo phản xạ, bần tăng gõ: “Dạ em đang làm rồi ạ.” Gửi xong mới nhớ mình có làm gì đâu. Sếp nhắn tiếp: “Rảnh thì ra công viên đánh cờ.” Gần bốn mươi năm, lần đầu tiên câu đó là hỏi thật. Bần tăng đọc lại ba lần, vẫn cố tìm xem file đính kèm ở đâu.',
      'Ở công viên, sếp cũ ngồi với ba ông bạn quanh bàn đá. Kinh Cức Lĩnh ngày xưa có bốn cây cổ thụ thành tinh, nửa đêm mời khách vào am uống trà ngâm thơ, mời rất lịch sự và nhất định không cho về. Bốn ông này cũng vậy: ông rủ cờ, ông rủ thơ, ông rủ đánh pickleball, ông rủ chơi cây cảnh. Bần tăng thật thà mang chậu cây héo ra khoe. Cả bốn ông đứng dậy, đi quanh một vòng, trầm trồ, hỏi uốn bao nhiêu năm mới được cái dáng này.',
      'Tháng sau, chậu cây đoạt giải nhì hội cây cảnh phường, hạng mục “dáng phong trần”. Còn bần tăng được vợ, đội trưởng dân vũ, xếp đứng hàng đầu vì là nam duy nhất: “Đứng đâu cũng lộ, thôi đứng đầu.” Năm giờ sáng, nhạc vừa lên, bần tăng bước sai ngay nhịp một. Không ai trừ lương, không ai nhắc nhở. Bần tăng thấy thiếu thiếu, bèn tự về viết bản kiểm điểm.',
    ].join('\n\n'),
    moral: 'Cứ héo cho bền, rồi cũng tới ngày người ta gọi đó là phong cách.',
  },
];

const FINAL: DictationGameFinalScripture = {
  id: 'q3-final',
  title: 'Chân Kinh Truyền Lại',
  text: [
    'Tết đầu tiên sau khi về hưu, mẹ ngoài chín mươi ra cổng ngồi từ sáng, bảo cây ổi ngoảnh ra đường rồi, tụi nhỏ sắp về. Ngày xưa ở chùa cũ của vị sư thỉnh kinh cũng có cây thông, cành quay về hướng đông là học trò biết thầy sắp tới. Bần tăng trầm trồ, khen mẹ hiểu tiếng cây cỏ. Bố ghé tai nói nhỏ: “Cu Bo nó gọi báo từ hôm qua. Cây ổi là mẹ con lấy dây kéo.”',
    'Cùng tuần đó, ngân hàng nhắn: khoản vay đã trả xong. Hai mươi lăm năm. Cu Bo ra tủ lạnh, nhìn bức tranh cũ, nhìn ông to to đội mũ đứng ở cửa: “Vậy là ông đi rồi hả bố?” Cả nhà tự nhiên thấy trống trống. Hôm sau, cu Bo với Na thưa chuyện: tụi con tính mua nhà. Ông ngân hàng mới ra tới cổng, chưa kịp đội lại mũ, đã có chỗ ở mới.',
    'Mùng Hai, đang ăn cơm thì điện thoại cu Bo rung: “Em rảnh không?” Con thở dài, đúng bài thở dài gia truyền. Bần tăng thấy đã tới lúc truyền kinh, trịnh trọng bê ra ba cuốn sổ chép tay: hai trăm bốn mươi ba kiếp nạn, ba mươi trang chuyện, ngoài bìa ghi “final”. Anh Bát gác đũa. Cả nhà giật mình, vì chưa ai thấy anh gác đũa bao giờ. Anh Tĩnh nói: “Ok.”',
    'Bần tăng đeo kính, hắng giọng, mở trang đầu. Bé Mít kéo tay áo: “Ông ơi, ra chơi với con!” Vị sư ngày xưa về tới kinh thành, vừa định đọc kinh cũng bị gọi đi ngang xương như vậy. Người gọi lần này cao chưa tới một mét, nên càng khó cãi. Bần tăng bỏ sổ xuống, ra sân. Cu Bo ngồi lật thử, đọc tới khuya, cười từng chặp, rồi hỏi đúng một câu: “Bố, vậy rốt cuộc lời khuyên nằm ở trang nào?”',
    'Bần tăng nghĩ rất lâu, không nhớ ra trang nào hết. Hai bố con đành đi nấu hai gói mì. Sáng mùng Ba, bé Mít đưa tờ giấy vẽ bút sáp, Na viết chữ giùm: “Ông giỏi nhất nhà.” Bần tăng dán lên tủ lạnh, cạnh chức “bố giỏi nhất nhà” đã ngả vàng. Còn ba cuốn sổ thì đem kê chân bàn ăn, vừa khít. Cái bàn đó cập kênh từ hồi mới mua nhà, giờ mới chịu đứng yên.',
  ].join('\n\n'),
  moral:
    'Cả đời bần tăng gom được ba cuốn sổ. Không dạy được ai điều gì, được cái kê bàn rất vững.',
};

/** Quyển 3 "Truyền Kinh": the third shipped volume (#149). */
export const DICTATION_GAME_VOLUME_3: DictationGameVolume = {
  number: 3,
  name: 'Quyển 3 · Truyền Kinh',
  chapters: CHAPTERS,
  bosses: BOSSES,
  companions: COMPANIONS,
  ngos: NGOS,
  scriptures: SCRIPTURES,
  final: FINAL,
};
