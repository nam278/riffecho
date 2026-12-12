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
 * everyday satire with a warm landing, natural Vietnamese, no copyrighted
 * IP, no real people or brands, no mockery of Buddhism, no jabs at anyone's
 * looks, no medical advice (chặng 5 jokes only at the sales pitch).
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
  'Bốn mốt tuổi, đọc tin nhắn của sếp phải giơ máy ra xa. Càng xa càng rõ, y như hiểu sếp vậy.',
  'Cu Bo chỉnh cỡ chữ to giùm bố, đúng cái cỡ bà nội đang dùng. Hóa ra cỡ chữ cũng di truyền.',
  'Cu Bo bảo bố là đồ cổ. Bần tăng giận nửa ngày, rồi nghĩ lại: đồ cổ thì càng để lâu càng có giá.',
  'Đi cắt kính, thử ba mươi cái gọng. Đeo cái nào soi gương cũng thấy bố mình nhìn lại.',
  'Thấy sợi tóc bạc đầu tiên, định nhổ. Vợ cản: nhổ một mọc hai. Bần tăng để yên, chăm như chăm cây cảnh.',
  'Lục tung nhà tìm kính lão. Cu Bo chỉ lên trán bố: kính nằm đó từ sáng, nhìn bần tăng đi tìm nó.',
  'Họp phòng, em Vy đọc to slide “cho anh đỡ mỏi mắt”. Lòng tốt của Gen Z, nghe xong thấy già thêm ba tuổi.',
  'Cu Bo nói “6-7” rồi cười lăn. Hỏi nghĩa là gì, con bảo chẳng có nghĩa gì. Vậy mà vẫn vui hơn mọi câu bố kể.',
  'Đeo kính vào mới thấy con cao gần tới vai rồi. Mắt chưa mờ đâu, chỉ là bố bận quá, chưa nhìn kỹ.',
  // Chặng 2 — Hoàng Hoa Quán · Bố lên mạng
  'Cu Bo dạy bố chữ “aura”. Bố dùng thử trong bữa cơm, con xin bố đừng dùng nữa, kẻo cả nhà mất aura.',
  'Bình luận “Bố đây.” dưới ảnh con. Ba phút sau ảnh biến mất. Con bảo: “Lỗi mạng đó bố.”',
  'Con có nhóm chat với bạn, nhóm với lớp, nhóm với mẹ. Nhóm nào có bố thì im như tờ.',
  'Lần đầu gửi ảnh chào buổi sáng chữ kim tuyến vào nhóm nhà. Cu Bo trả lời ngay: “Bác Hai hả bố?”',
  'Gửi tin “Chia sẻ ngay kẻo mất phước!”. Cu Bo hỏi liền: “Nguồn đâu bố?”. Bà nội thả tim cho cháu.',
  'Con bảo chưa đọc tin nhắn của bố. Bần tăng biết con đọc rồi, nhưng bần tăng không chứng minh được.',
  'Hỏi AI cách nói chuyện với con tuổi mười bốn. AI trả lời ba trang. Con trả lời bố đúng một chữ: “Ừa.”',
  'Cu Bo đăng story cho cả lớp xem, trừ đúng một người. Bần tăng không cần hỏi cũng biết người đó là ai.',
  'Ngày xưa dạy mẹ nhận ra tin giả. Giờ con dạy lại bố, kiên nhẫn y như bố hồi đó, tức là không nhiều lắm.',
  // Chặng 3 — Xa Trì Quốc · Mùa thi
  'Con thi tốt nghiệp, cả nhà cùng ôn: con ôn đề, mẹ ôn thực đơn, bố ôn đường từ nhà tới cổng trường.',
  'Đứng cổng trường ba tiếng giữa trưa. Con thi môn Văn, bố thi môn chịu nắng.',
  'Nhóm phụ huynh có ba vị đại tiên đoán đề. Đề ra, cả ba cùng nhắn: “Thấy chưa, tôi nói rồi mà.”',
  'Con ra khỏi phòng thi, đáp đúng hai chữ: “Ổn bố.” Cả nhà mất ba ngày phân tích chữ “ổn”.',
  'Mùa thi, vợ mở ký túc xá dã chiến. Con hồi hộp ăn ít, bố ăn hết phần dư, cuối mùa lên ba ký.',
  'Chọn nguyện vọng: mẹ thích ngành này, bố thích ngành kia, dì Ba thích ngành nào gần nhà. Chỉ chưa ai hỏi con.',
  'Đoán điểm chuẩn còn khó hơn đoán đề. Đề còn có người ra, điểm chuẩn thì như thời tiết: tới nơi mới biết.',
  'Ngày xưa bần tăng bảo bố: “Bố về đi, nắng.” Giờ con nói y câu đó. Bố hồi đó không về, bố bây giờ cũng không.',
  'Đậu thì ăn mừng, rớt thì ăn cơm. Nhà nào nói được câu đó trước kỳ thi, con thi nhẹ hơn hẳn.',
  // Chặng 4 — Ẩn Vụ Sơn · Con vào đại học
  'Con đi học xa nhắn về đều đặn: “Con khỏe, con học tốt, con hết tiền.” Ý chính bao giờ cũng nằm cuối.',
  'Con gọi về nhà theo quy luật: tiền còn thì bận học, tiền hết thì nhớ nhà da diết.',
  'Con xin mẹ tiền nhà, xin bà tiền sách, xin bố tiền đồ dùng, cùng một tối. Cả nhà trúng kế hoa mai.',
  'Con đi học xa, phòng nó thành kho. Mỗi lần vào lấy đồ, bần tăng đều đứng lại lâu hơn cần thiết.',
  'Vừa chuyển khoản vừa lẩm bẩm “đúng là báo cha báo mẹ”. Rồi chuyển thêm chút, phòng nó ăn thiếu.',
  'Nhà vắng con, cơm vẫn nấu ba phần. Phần thứ ba để dành bữa sáng, coi như con vẫn ở nhà.',
  'Năm nhất, con khoe đã biết nấu ăn. Ảnh gửi về là gói mì thêm quả trứng. Bố tự hào, vì bố cũng bắt đầu y vậy.',
  'Con dặn đừng gọi giờ học. Giờ học là sáng, chiều và tối. Bố gọi buổi trưa thì con đang ngủ.',
  'Con về cuối tuần, mang theo túi đồ bẩn và câu “Ở nhà vẫn sướng nhất”. Mẹ nó giặt mà vui như được thưởng.',
  // Chặng 5 — Tỳ Khưu Quốc · Khám sức khỏe, hội thảo tặng quà
  'Đi hội thảo sức khỏe về, được tặng cái nồi cơm. Kèm theo nồi là hộp thần dược giá bằng ba cái nồi.',
  'Hội thảo khám miễn phí, quà miễn phí, nghe giảng miễn phí. Chỉ có lúc ra về là phải trả tiền.',
  'Nhóm chat “Trung niên khỏe mạnh” mỗi ngày ba trăm tin. Tin nào cũng chúc bình an, rồi gửi kèm bảng giá.',
  'Thần dược làm từ trăm loại lá quý. Lá gì thì bí mật. Giá thì không bí mật chút nào.',
  'Vợ tìm thấy hộp thần dược trong tủ. Bần tăng bảo là quà tặng. Vợ hỏi quà gì mà có hóa đơn.',
  'Cu Bo tra tên hộp thần dược trên mạng, ra đúng một kết quả: trang bán hàng của chính người bán.',
  'Người bán gọi cả hội trường là “các anh chị trẻ trung”. Lâu lắm không ai gọi vậy, bần tăng ngồi tới cuối.',
  'Đi khám, gặp bác sĩ trẻ bằng tuổi cu Bo. Bác sĩ gọi “chú”, bần tăng ngồi thẳng lưng như đi họp phụ huynh.',
  'Kết quả khám vẫn ghi “theo dõi thêm”. Khác hồi bốn mươi ở chỗ giờ có vợ theo dõi cùng, mỗi tối đi bộ hai vòng.',
  // Chặng 6 — Kim Bình Phủ · Tour trung niên
  'Hướng dẫn viên vừa hô “Mời đoàn mình di chuyển”, cả đoàn đã đứng sẵn ở quầy bán đặc sản.',
  'Ảnh tour của đoàn: ba mươi người, ba mươi khăn choàng, một kiểu tạo dáng. Sản xuất theo lô.',
  'Xe bốn lăm chỗ, một cái micro, ba trăm cây số không nghỉ. Ai quay clip nhớ ghi: cảnh báo clip này có hát.',
  'Ông sợ lạnh mặc ba áo, ông sợ nóng đòi máy lạnh hết cỡ, ông sợ bụi đeo hai khẩu trang. Cùng một hàng ghế.',
  'Lịch trình ghi “tham quan tự do”. Tự do nghĩa là được tự chọn đứng ở quầy nào trong cửa hàng đặc sản.',
  'Vợ đăng ảnh tour, bần tăng bình luận: “Cơm nước gì chưa người đẹp?”. Câu này cuối cùng cũng về đúng chủ.',
  'Đi tour về, va li nặng gấp đôi: ba hũ mắm, hai gói trà, một chai dầu thơm không ai nhớ đã mua lúc nào.',
  'Anh Tĩnh đi tour không hát, không chụp ảnh, chỉ xách túi cho cả đoàn. Cuối chuyến được bầu làm trưởng đoàn.',
  'Tour ba ngày: hai ngày ngồi xe, nửa ngày chụp ảnh, hai mươi phút ngắm cảnh. Về nhà mới xem kỹ cảnh trong ảnh.',
  // Chặng 7 — Bích Ba Đàm · Đám cưới con
  'Con muốn đám cưới nhỏ. Rồi chín người góp ý. Đám cưới nhỏ giờ có ba mươi bàn.',
  'Hai họ bàn chuyện cưới: chín người, chín ý kiến, một cái bàn. Cô dâu chú rể ngồi góc, ghi biên bản.',
  'Con muốn in mã QR lên thiệp cưới, các cụ bảo vậy khác gì đòi tiền trước. Chốt: in thật nhỏ, ở mặt sau.',
  'Cưới con xong, mở sổ tiền mừng gần ba mươi năm trước ra dò. Món nợ dài nhất đời cuối cùng cũng đáo hạn.',
  'Bàn khách có hai phe: phe phong bì và phe quét mã. Hai phe nhìn nhau bằng ánh mắt rất thông cảm.',
  'Dì Ba gần chín mươi vẫn thu thập dữ liệu xã hội: hỏi cô dâu quê đâu, làm gì, rồi hỏi luôn bao giờ có tin vui.',
  'Soạn bài phát biểu ba tuần. Lên sân khấu quên sạch, chỉ nhớ dặn con: “Về nhà, nhớ hỏi nhau ăn gì chưa.”',
  'Anh Bát nhận nấu cỗ cưới, bảo mười món là đủ. Hỏi ra mới biết mười món chưa tính phần anh nếm thử.',
  'Ngày xưa bị hỏi bao giờ tới lượt. Giờ làm bố chú rể, đứng chào khách năm tiếng mới biết: tới lượt là mỏi chân.',
  // Chặng 8 — Sư Đà Lĩnh · Trông cháu
  'Con dâu dặn không cho cháu ăn kẹo. Bần tăng gật đầu. Cháu cũng gật đầu. Cả hai đều biết kẹo cất ở đâu.',
  'Luật trông cháu dán trên tủ lạnh: không màn hình, không đút, không kẹo. Khó hơn cả nội quy công ty.',
  'Thề trông cháu đúng sách. Hai tiếng sau: một máy tính bảng, một thìa đút, một viên kẹo. Sách vẫn còn nguyên.',
  'Ngày xưa than mẹ chiều cháu quá. Giờ bần tăng chiều cháu gấp đôi, mới hiểu hồi đó mẹ còn kiềm chế lắm.',
  'Cháu hai tuổi dùng máy tính bảng nhanh hơn bần tăng. Chỉ biết khen: “Hệ thống, chắc chắn có hệ thống.”',
  'Nhóm chat “Các ông ơi” toàn ông nội ông ngoại, hỏi nhau cách pha sữa, cách giấu kẹo, cách xin lỗi con dâu.',
  'Cháu chỉ món đồ chơi: “Ông ơi con muốn cái kia!”. Ví bần tăng tự mở, như có cái vòi nào cuốn ra.',
  'Bạch Long Mã gắn thêm ghế cho cháu. Chạy chậm hơn hồi chở cu Bo, vì người chở giờ cũng chậm hơn.',
  'Cháu ngủ trên ngực bần tăng. Lần đầu trong đời có một việc không ai giao mà vẫn muốn làm cho đúng.',
  // Chặng 9 — Kinh Cức Lĩnh · Về hưu
  'Ngày đầu về hưu, sếp cũ nhắn “Em rảnh không?”. Gần bốn mươi năm, lần đầu câu đó hỏi thật: rủ đi đánh cờ.',
  'Về hưu rồi, sáu giờ sáng vẫn tự dậy. Đồng hồ trong người chưa nhận được quyết định nghỉ hưu.',
  'Về hưu tuần đầu, điện thoại im như tờ. Tuần thứ hai, bốn hội rủ vào: thơ, cờ, pickleball, cây cảnh.',
  'Hội pickleball có chú bảy mươi tuổi chạy nhanh hơn bần tăng hồi bốn mươi. Vượt mức pickleball thật sự.',
  'Vợ là đội trưởng dân vũ, xếp bần tăng đứng hàng đầu vì là nam duy nhất: “Đứng đâu cũng lộ, thôi đứng đầu.”',
  'Nếu cả đời không rực rỡ thì sao? Thì năm giờ sáng ra công viên nhảy cha-cha-cha. Sai nhịp, không ai trừ lương.',
  'Em Vy, giờ là giám đốc, tiễn bần tăng về hưu xong hỏi: “Ok anh?”. Lần này bần tăng biết là ok thật.',
  'Hội thơ hưu trí họp tới mười giờ đêm. Thơ thì ít, bình thơ thì nhiều, cuối buổi hỏi nhau ngủ được không.',
  'Bốn mươi năm đi làm, trưa nào cũng hỏi “trưa nay ăn gì”. Về hưu mới được hỏi câu đó ở nhà, với vợ.',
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
      'Bốn mươi mốt tuổi, một sáng thứ Hai, giám đốc gửi bần tăng một tin nhắn dài. Bần tăng đọc không ra, đưa điện thoại ra xa, rồi xa thêm, tới khi cánh tay hết chỗ duỗi. Cu Bo đi ngang, nhận xét: “Bố đọc tin nhắn mà như đang chụp ảnh tự sướng.” Trong truyện, Hoàng Phong Quái thổi một cơn gió vàng làm Ngộ Không cay mắt, nhắm tịt, không đánh đấm gì được. Bần tăng không cần gió. Chỉ cần một tin nhắn cỡ chữ mặc định.',
      'Cu Bo học lớp ba, cầm máy của bố bấm ba cái là chữ to bằng hạt đậu. Bần tăng nhìn thấy quen quen: đúng cái cỡ chữ bà nội đang dùng. Con trả máy, phán thêm: “Bố đúng là đồ cổ.” Rồi con nói “6-7” và cười lăn ra sàn. Bần tăng hỏi vậy là sao. Con bảo không sao cả, chẳng có nghĩa gì hết. Thế mà con vẫn vui hơn mọi câu chuyện cười bố kể.',
      'Cuối tuần, vợ dẫn bần tăng đi cắt kính. Anh bán hàng đo mắt xong, nói nhẹ nhàng như báo tin buồn: “Kính lão anh nhé, không phải kính cận đâu.” Bần tăng thử ba mươi cái gọng, đeo cái nào soi gương cũng thấy bố mình nhìn lại. Sáng thứ Hai đeo kính đi làm, em Vy, giờ đã là phó phòng, đọc to slide trong buổi họp “cho anh đỡ mỏi mắt”. Anh Tĩnh không nói gì, chỉ đặt lên bàn bần tăng một miếng khăn lau kính.',
      'Tối đó, bần tăng đeo kính ngồi xem cu Bo làm bài tập. Lần đầu sau nhiều năm, bần tăng thấy rõ từng thứ: con đã cao gần tới vai bố, nét chữ đã nghiêng nghiêng giống mẹ nó, góc vở có vẽ một ông đeo kính, chú thích “bố”. Bần tăng chợt nghĩ, mấy năm nay mắt mình chưa hề mờ. Chỉ là mình bận quá, chưa từng nhìn kỹ.',
      'Bần tăng gọi cho mẹ, kể chuyện đi cắt kính, than chữ nhỏ quá đọc không nổi. Mẹ cười: “Mẹ đọc chữ to mấy năm rồi, có than đâu. Chữ to thì đọc chậm, đọc chậm thì đọc kỹ tin con nhắn.” Bần tăng im lặng, vì tin nào mẹ nhắn mình cũng đọc lướt. Tối đó, bần tăng chỉnh chữ trong máy to thêm một nấc, đúng bằng của mẹ, rồi đọc lại hết tin mẹ gửi từ đầu năm.',
    ].join('\n\n'),
    moral:
      'Mắt mờ thì đeo kính. Chỉ sợ mắt còn sáng mà không chịu nhìn người nhà cho kỹ.',
  },
  {
    id: 'q3-chapter-2',
    chapter: 2,
    title: 'Kinh Bố Đây',
    text: [
      'Cu Bo mười bốn tuổi, có điện thoại riêng, có story riêng, có cả thứ con gọi là “aura”. Bần tăng bốn mươi sáu tuổi, lập tài khoản để theo dõi con, rồi không hiểu sao làm đúng y như bố mình ngày trước: dưới mỗi tấm ảnh của con đều có một dòng “Bố đây.”, chấm câu đầy đủ như viết thư. Ba phút sau, ảnh biến mất. Con bảo: “Lỗi mạng đó bố.”',
      'Trong truyện, Bách Nhãn Ma Quân ở Hoàng Hoa Quán là anh em kết nghĩa của bầy nhện Bàn Tơ Động, cởi áo ra là trăm con mắt dọc sườn lóe sáng. Gần mười năm trước, mạng giăng tơ bắt bố mẹ bần tăng. Giờ tới lượt bần tăng thành ông bố trăm mắt: xem hết story của con, xem xong còn chụp màn hình gửi mẹ nó. Bác Hai cũng vừa trao lại ca gửi hoa sen năm giờ sáng. Bần tăng nhận ngôi, gửi tấm ảnh chữ kim tuyến đầu tiên. Cu Bo trả lời ngay: “Bác Hai hả bố?”',
      'Một sáng, bần tăng chuyển vào nhóm chat gia đình tin “Chia sẻ ngay kẻo mất phước!”. Cu Bo trả lời liền: “Nguồn đâu bố?” Bà nội thả tim cho câu của cháu, nhanh hơn cả thả tim cho ảnh hoa của con trai. Câu hỏi bần tăng dạy mẹ năm nào, giờ đi một vòng ba đời rồi quay về đúng người dạy. Còn tin bố nhắn riêng, con bảo chưa đọc. Bần tăng biết con đọc rồi, nhưng bần tăng không chứng minh được.',
      'Bần tăng hỏi AI cách nói chuyện với con trai tuổi mười bốn. AI trả lời ba trang, có gạch đầu dòng, có cả câu “hãy lắng nghe mà không phán xét”. Bần tăng in ra, gõ cửa phòng con, đọc to từng ý. Con nghe hết, đáp đúng một chữ: “Ừa.” Rồi cửa đóng. Anh Tĩnh nghe kể, nhắn lại: “Đừng đọc. Ngồi cạnh thôi.” Hóa ra người ít nói nhất phòng lại hiểu chuyện nói chuyện nhất.',
      'Một đêm, con nhắn riêng cho bố một đoạn clip tự tập đàn, kèm dòng: “Đừng share nha bố.” Bần tăng xem mười lần. Không bình luận, không chia sẻ, không chụp màn hình gửi ai, dù tay ngứa muốn gửi cho bà nội. Lần đầu tiên, bần tăng thương con bằng cách nhắm lại chín mươi chín con mắt. Sáng hôm sau, bần tăng chỉ nhắn riêng cho con hai chữ: “Bố đây.” Lần này, con thả tim.',
    ].join('\n\n'),
    moral:
      'Thương con không cần trăm con mắt. Nhắm bớt chín mươi chín con, chừa một con để con biết bố vẫn ở đây.',
  },
  {
    id: 'q3-chapter-3',
    chapter: 3,
    title: 'Kinh Đoán Đề',
    text: [
      'Năm cu Bo thi tốt nghiệp, bần tăng năm mươi mốt tuổi, cả nhà cùng ôn thi. Con ôn đề, mẹ nó ôn thực đơn, bần tăng ôn đường từ nhà tới cổng trường, chạy thử ba lần, bấm giờ cả ba lần. Nhóm phụ huynh lớp mười hai có ba ông bố được gọi là ba vị đại tiên: một ông chuyên đoán đề Văn, một ông chuyên đoán điểm chuẩn, một ông đoán được cả hôm thi nắng hay mưa.',
      'Trong truyện, ba vị đại tiên ở Xa Trì Quốc được vua tin vì cầu mưa trúng một lần, rồi thách Ngộ Không đấu phép đủ môn. Nhóm phụ huynh cũng vậy: đoán trúng một lần là được tin ba năm. Sáng thi Văn, đề vừa ra, cả ba ông cùng nhắn: “Thấy chưa, tôi nói rồi mà.” Ba người đoán ba đề khác nhau, nhưng không ai sai, vì ai cũng có sẵn một câu “thì cũng gần gần vậy”.',
      'Ngày thi nắng ba mươi sáu độ. Cổng trường thành đài cao, phụ huynh đứng thành hàng như đang thi môn chịu nắng. Vợ bần tăng mở ký túc xá dã chiến ngay trên vỉa hè: hộp cơm, bình nước, cái quạt tay, thêm cái ghế xếp cho bố. Cu Bo bước ra, cả nhà ùa tới hỏi làm bài được không. Con đáp: “Ổn bố.” Cả nhà mất ba ngày phân tích chữ “ổn”: ổn là làm tốt, hay ổn là thôi đừng hỏi nữa.',
      'Buổi thi cuối, con ra cổng, thấy bố mồ hôi ướt hết lưng áo, nói nhỏ: “Bố về đi, nắng.” Bần tăng đứng sững. Ba mươi ba năm trước, ở một cổng trường khác, bần tăng cũng nói đúng câu đó với bố mình. Bố hồi đó không về. Bần tăng bây giờ cũng không về, chỉ lùi vào bóng cây một chút cho con yên tâm.',
      'Tối đó, bần tăng gọi về quê kể chuyện. Bố giờ nghe không rõ nữa, hỏi lại hai lần, rồi cười khà khà: “Hồi đó bố có về đâu. Bố đứng bên kia đường, chỗ gốc me, con không thấy thôi.” Ba vị đại tiên đoán được đề, đoán được điểm, đoán được nắng mưa. Chỉ có một chuyện chẳng ai cần đoán: con thi thì bố mẹ đứng ngoài cổng. Tháng sau, cu Bo đậu nguyện vọng hai. Cả nhà ăn mừng to như đậu nguyện vọng một.',
    ].join('\n\n'),
    moral:
      'Đề thi thì đoán trúng đoán trật. Chỉ có một đáp án không cần đoán: ngoài cổng trường luôn có người đứng chờ.',
  },
  {
    id: 'q3-chapter-4',
    chapter: 4,
    title: 'Kinh Chuyển Khoản',
    text: [
      'Năm mươi hai tuổi, bần tăng chở cu Bo ra bến xe bằng Bạch Long Mã, tiễn con đi học đại học ở một thành phố cách nhà ba trăm cây số. Con nhắn đúng một tin: “Con tới rồi.” Rồi im ba tuần. Trong truyện, Ẩn Vụ Sơn là ngọn núi quanh năm mù sương. Con đi học xa cũng vậy, bố mẹ nhìn về hướng đó chỉ thấy mù tăm.',
      'Tuần thứ tư, tin nhắn tới: “Bố ơi con khỏe, con học tốt, con hết tiền.” Ý chính luôn nằm ở cuối. Trong truyện, Kim Tiền Báo là con báo có đốm hình đồng tiền, giỏi kế “phân cánh hoa mai”: ba tên giả làm đại vương, dụ mỗi đồ đệ đi một ngả. Cu Bo còn giỏi hơn. Cùng một tối, con xin mẹ tiền nhà, xin bà nội tiền sách, xin bố tiền đồ dùng. Cả nhà chỉ phát hiện khi bà nội khoe trong nhóm chat: “Bà vừa gửi cháu đích tôn tiền mua sách.” Bần tăng lẩm bẩm: “Đúng là báo cha báo mẹ.” Rồi vẫn chuyển.',
      'Nhà vắng con, cơm vẫn nấu ba phần. Hai vợ chồng ăn phần thứ ba vào bữa sáng hôm sau, coi như con vẫn ở nhà. Phòng con thành kho chứa quạt, chăn mùa đông và thùng giấy. Mỗi lần vào lấy đồ, bần tăng đều đứng lại lâu hơn cần thiết: lịch thi năm lớp mười hai vẫn dán trên tường, cây đàn vẫn dựng ở góc. Có hôm vợ bắt gặp, không nói gì, chỉ vào đứng cạnh một lúc.',
      'Một tối, con gọi về, không xin gì cả. “Mẹ ơi, canh chua nấu sao?” Mẹ nó hướng dẫn qua video, bần tăng cầm máy giùm. Căn bếp phòng trọ khói mù mịt như Ẩn Vụ Sơn. Nồi canh ra lò hơi ngọt, hơi mặn, thiếu thơm. Con nếm một muỗng, bảo: “Không giống của mẹ.” Vợ quay mặt đi, nói bụi bay vào mắt.',
      'Tối đó, bần tăng vẫn chuyển khoản cho con, phần nội dung ghi: “Không phải tiền ăn. Tiền nhớ.” Ba phút sau, con trả lời: “Con cũng nhớ bố mẹ. Mà tiền nhớ có được tiêu vào tiền ăn không bố?” Bần tăng cười cả buổi tối, rồi nhắn lại: “Được. Ăn cho đủ thì mới nhớ được lâu.”',
    ].join('\n\n'),
    moral:
      'Tiền gửi cho con chỉ cần một nút bấm. Nỗi nhớ thì không có nút, nên cứ ghi kèm vào phần nội dung.',
  },
  {
    id: 'q3-chapter-5',
    chapter: 5,
    title: 'Kinh Thần Dược',
    text: [
      'Năm mươi tư tuổi, một người bạn học cũ rủ bần tăng đi “hội thảo sức khỏe cho người trung niên”, có khám miễn phí, có quà tặng. Hội trường đông nghịt, ghế nhựa xếp thẳng hàng, mỗi người được phát một chai nước và một phiếu bốc thăm. Người dẫn chương trình gọi cả hội trường là “các anh chị trẻ trung”. Lâu lắm rồi không ai gọi bần tăng như vậy, nên bần tăng ngồi lại tới cuối.',
      'Người dẫn chương trình nói giọng ấm như đài phát thanh đêm khuya, giới thiệu một hộp “thần dược” làm từ trăm loại lá quý, công thức bí mật. Lá gì thì bí mật. Giá thì không bí mật: bằng nửa tháng lương. Mua một hộp tặng nồi cơm điện, mua hai tặng thêm bộ nồi, “chỉ hôm nay thôi”. Trong truyện, Bạch Lộc Tinh là con hươu trắng của ông Thọ, xuống trần làm quốc trượng, dâng vua bài thuốc trường sinh. Hươu của ông Thọ đi bán thuốc sống lâu, nghe đã thấy uy tín. Lúc về, bần tăng ôm một hộp thần dược và một cái nồi cơm.',
      'Từ hôm đó, bần tăng được thêm vào nhóm chat “Trung niên khỏe mạnh”, mỗi ngày ba trăm tin. Tin nào cũng mở đầu bằng “Chúc anh chị ngày mới bình an” và kết thúc bằng bảng giá. Vợ tìm thấy hộp thần dược trong tủ. Bần tăng bảo là quà tặng. Vợ hỏi quà gì mà có hóa đơn. Cu Bo gọi về, nghe chuyện, tra tên sản phẩm trên mạng, ra đúng một kết quả: trang bán hàng của chính người bán. Con hỏi: “Bố cần con giải thích, hay bố tự hiểu?” Bần tăng tự hiểu.',
      'Cuối tuần về quê, bần tăng hỏi mẹ, giờ đã tám mươi lăm, bí quyết sống lâu là gì. Mẹ đang nhặt rau, không ngẩng lên: “Rau nhà trồng, ngủ sớm, bớt nghĩ. Thần dược nhà mình rẻ lắm, có điều phải tự làm, không ai làm giùm.” Bố ngồi cạnh gật gù. Bố nghe không rõ nữa, nhưng lúc nào cần gật thì bố biết.',
      'Năm đó, phiếu khám định kỳ của bần tăng vẫn ghi “theo dõi thêm”, y như hồi bốn mươi. Khác ở chỗ giờ có người theo dõi cùng: tối nào vợ cũng kéo bần tăng đi bộ hai vòng quanh khu phố, vừa đi vừa kể chuyện cơ quan, chuyện cu Bo, chuyện cô bạn gái tên Na mà con mới khoe. Hộp thần dược nằm yên trong tủ. Cái nồi cơm thì ngày nào cũng nấu, cơm dẻo lạ. Hóa ra cả buổi hội thảo, món duy nhất dùng được thật là cái nồi.',
    ].join('\n\n'),
    moral:
      'Thần dược không bán theo hộp. Thần dược là có người nấu cơm chờ, và tối nào cũng rủ mình đi bộ thêm hai vòng.',
  },
  {
    id: 'q3-chapter-6',
    chapter: 6,
    title: 'Kinh Mời Đoàn Di Chuyển',
    text: [
      'Năm mươi sáu tuổi, hội đồng niên của vợ tổ chức tour ba ngày hai đêm đi xem hội hoa đăng. Xe bốn mươi lăm chỗ, ba mươi lăm người, bốn mươi hai cái va li. Bần tăng được mời theo với chức danh “người xách đồ”. Anh Tĩnh cũng đi, vì vợ anh học cùng lớp với vợ bần tăng, và vì anh vốn là người xách đồ giỏi nhất mà bần tăng từng biết.',
      'Đoàn có ba ông bạn ngồi chung một hàng ghế. Ông thứ nhất sợ lạnh, mặc ba lớp áo khoác dù trời hai mươi tám độ. Ông thứ hai sợ nóng, mười phút lại nhờ bác tài chỉnh máy lạnh to hơn. Ông thứ ba sợ bụi, đeo hai lớp khẩu trang, lên ảnh không ai nhận ra. Trong truyện, Kim Bình Phủ có ba con tê giác tinh tên Tịch Hàn, Tịch Thử, Tịch Trần: một con tránh lạnh, một con tránh nóng, một con tránh bụi. Ba ông này chắc cũng tu được nghìn năm, chỉ có điều ngồi cạnh nhau thì cãi chuyện máy lạnh suốt ba trăm cây số.',
      'Xe có một cái micro, và cái micro đó không được nghỉ phút nào. Bần tăng quay một đoạn gửi cu Bo, con trả lời: “Cảnh báo clip này có hát.” Tới điểm nào đoàn cũng chụp ảnh: ba mươi người, ba mươi khăn choàng, một kiểu tạo dáng. Cu Bo xem xong hỏi: “Sản xuất theo lô hả mẹ?” Vợ đăng ảnh, bần tăng vào bình luận: “Cơm nước gì chưa người đẹp?” Cả hội đồng niên thả tim. Câu đó lưu lạc trên mạng bao năm, cuối cùng cũng về đúng tay người trung niên.',
      'Ngày thứ hai, lịch trình ghi “tham quan tự do”. Hướng dẫn viên cầm cờ hô: “Mời đoàn mình di chuyển lên núi giùm em!” Không ai di chuyển, vì cả đoàn đã đứng sẵn ở quầy đặc sản. Trong truyện, ba con tê giác bắt dân Kim Bình năm nào cũng dâng dầu thắp đèn, giá đắt không tưởng. Quầy đặc sản cũng bán dầu thơm, giá cũng không tưởng, nhưng đoàn vẫn mua, vì cô bán hàng khen đoàn mình trẻ hơn đoàn hôm qua. Anh Tĩnh lặng lẽ xách hết túi đặc sản ra xe. Cuối chuyến, anh được bầu làm trưởng đoàn năm sau. Anh đáp: “Dạ.”',
      'Đêm hội hoa đăng, cả đoàn kéo nhau đi check-in. Vợ kéo tay bần tăng tách đoàn, ra ngồi một chiếc ghế đá ven sông. Không chụp ảnh, không quay clip, chỉ ngồi nhìn đèn trôi. Vợ bảo: “Hai mươi mấy năm, lần đầu mình đi chơi mà không phải trông ai.” Loa của hướng dẫn viên vọng tới: “Mời đoàn mình di chuyển!” Hai vợ chồng ngồi thêm năm phút. Lần đầu trong đời, bần tăng trễ giờ tập trung mà không thấy có lỗi.',
    ].join('\n\n'),
    moral:
      'Đi tour thì cần ảnh cho đủ đoàn. Đi với nhau thì cần lâu lâu tách đoàn, ngồi yên nhìn đèn mà không cần chụp.',
  },
  {
    id: 'q3-chapter-7',
    chapter: 7,
    title: 'Kinh Hai Họ',
    text: [
      'Năm mươi tám tuổi, cu Bo dẫn Na về thưa chuyện cưới. Na quen cu Bo từ năm hai đại học, nói chuyện nhỏ nhẹ, lần đầu về nhà đã xung phong rửa bát, y như bần tăng ba mươi năm trước. Hai đứa xin một đám cưới nhỏ: ba mươi khách, một bữa trưa, không rạp, không cổng hoa. Cả nhà gật đầu. Bần tăng thở phào, tưởng kiếp nạn này nhẹ.',
      'Rồi các ý kiến kéo tới. Nhà gái muốn làm lễ ở quê. Mẹ bần tăng, gần chín mươi, muốn có mâm xôi gấc. Dì Ba muốn mời cả bên nội lẫn bên ngoại “kẻo người ta trách”. Vợ bần tăng muốn có cổng hoa. Nhóm chat anh em họ góp thêm năm ý. Trong truyện, Cửu Đầu Trùng là phò mã của Long Vương ở Bích Ba Đàm, một thân mà chín đầu. Đám cưới nhà bần tăng cũng có chín cái đầu, cái nào cũng có ý kiến, và cái nào cũng thương cô dâu chú rể. Ba tháng sau, đám cưới nhỏ có ba mươi bàn.',
      'Na rụt rè đề xuất in mã QR lên thiệp, cho bạn bè ở xa tiện gửi quà. Các cụ hai bên giật mình: vậy khác gì đòi tiền trước. Họp gia đình hai tiếng, chốt lại: in thật nhỏ ở mặt sau, ai cần thì lật. Bần tăng lục tủ, tìm ra cuốn sổ tiền mừng năm xưa. Vợ từng bảo đó là sổ nợ, trả dần trong mười năm. Hóa ra trả gần ba mươi năm, giờ mới tới ngày đáo hạn. Ngày cưới, bàn khách chia hai phe, phe phong bì và phe quét mã, nhìn nhau đầy thông cảm.',
      'Anh Bát, giờ đã sáu mươi tư, nhận nấu cỗ, bảo mười món là đủ, nhưng món nào anh cũng nếm ba lần “cho chắc”. Dì Ba ngồi bàn đầu, thu thập dữ liệu xã hội: hỏi Na quê đâu, làm gì, nhà mấy anh chị em, rồi nắm tay Na: “Bao giờ có tin vui hả con?” Cu Bo trả lời thay vợ: “Dạ tin vui là tụi con vừa trả xong tiền cỗ ạ.” Dì Ba lắc đầu: “Câu này bố con trả lời dì rồi. Đổi câu khác.”',
      'Tới màn phát biểu của bố chú rể. Bần tăng soạn ba tuần, in hai trang, đeo kính lão sẵn. Cu Bo và Na cúi đầu chào. Bần tăng nhìn con, quên sạch hai trang giấy, chỉ nói được một câu: “Về nhà, nhớ hỏi nhau ăn gì chưa.” Cả rạp im ba giây rồi vỗ tay. Anh Bát lau mắt bằng khăn ăn, bảo câu đó vốn là của anh, giờ thấy được dùng đúng chỗ thì anh cho luôn.',
    ].join('\n\n'),
    moral:
      'Đám cưới thì chín cái đầu, chín ý kiến. Sống với nhau thì chỉ cần hai người, ngày nào cũng nhớ hỏi: ăn gì chưa?',
  },
  {
    id: 'q3-chapter-8',
    chapter: 8,
    title: 'Kinh Trông Cháu',
    text: [
      'Năm mươi chín tuổi, bần tăng lên chức ông. Hai năm sau, bé Mít đã biết chạy, biết chỉ tay, biết nói câu nguy hiểm nhất đời: “Ông ơi con muốn cái kia!” Một chiều Chủ nhật, cu Bo và Na đi đám cưới bạn, gửi Mít cho ông bà. Trước khi đi, Na dán lên tủ lạnh một tờ giấy, chữ rất đẹp: không màn hình, không đút, không kẹo, ngủ trưa đúng một tiếng. Na dặn lễ phép: “Con nhờ bố mẹ nha, có gì bố gọi con.” Bà nội có buổi tập dân vũ, nên nhà chỉ còn hai ông cháu.',
      'Bần tăng thề làm đúng sách. Ba giờ, Mít không chịu tự xúc, khóc. Bần tăng đút một thìa, “chỉ một thìa thôi”. Ba rưỡi, Mít đòi xem hoạt hình. Bần tăng bật máy tính bảng, “chỉ năm phút thôi”. Mít bấm vèo vèo, mở được cả những thứ bần tăng chưa từng biết máy có. Bần tăng chỉ biết khen: “Hệ thống, chắc chắn có hệ thống.” Bốn giờ, Mít chỉ lên nóc tủ: “Ông ơi con muốn cái kia!” Cái kia là hộp kẹo bần tăng giấu.',
      'Trong truyện, Bạch Tượng ở Sư Đà Lĩnh có cái vòi dài cuốn được cả Trư Bát Giới. Vòi của cháu còn dài hơn: cuốn được kẹo, cuốn được máy tính bảng, cuốn luôn nguyên tắc sống sáu mươi năm của bần tăng. Bần tăng nhắn vào nhóm “Các ông ơi”, toàn ông nội ông ngoại trong khu, hỏi cách giấu kẹo. Anh Tĩnh, cũng vừa lên chức ông, trả lời đúng hai chữ: “Giấu cao.” Bần tăng nhìn lên nóc tủ. Đã giấu cao rồi.',
      'Hơn hai mươi năm trước, bần tăng hay than mẹ chiều cu Bo quá, cho ăn kẹo trước bữa cơm. Giờ bần tăng làm y hệt, còn gấp đôi. Bần tăng gọi cho mẹ, giờ đã chín mươi hai, tự khai tội. Mẹ cười: “Giờ mới biết hả? Hồi đó mẹ còn kiềm chế đó.” Năm giờ, Mít ngủ gục trên ngực bần tăng. Bần tăng nằm im một tiếng rưỡi, tê cả tay, không dám nhúc nhích. Sáu mươi mốt năm, đây là việc đầu tiên không ai giao, không ai chấm điểm, mà bần tăng vẫn muốn làm cho đúng.',
      'Na về, nhìn tờ giấy trên tủ lạnh, nhìn vỏ kẹo trên bàn, rồi nhìn bần tăng. Bần tăng xin lỗi trước, như mọi ông nội biết điều. Na bật cười: “Lần sau con ghi thêm một dòng: mỗi buổi ông được cho một viên.” Tối đó, bần tăng tự tay dán lại tờ giấy cho thẳng, rồi chép thêm dòng của Na bằng bút bi, chữ to hết cỡ để khỏi phải đeo kính mới đọc được.',
    ].join('\n\n'),
    moral:
      'Luật nuôi con là của bố mẹ. Việc của ông bà là giữ luật cho đàng hoàng, và xin phép đúng một viên kẹo.',
  },
  {
    id: 'q3-chapter-9',
    chapter: 9,
    title: 'Kinh Về Hưu',
    text: [
      'Sáu mươi hai tuổi, bần tăng về hưu. Tiệc chia tay ở phòng họp lớn. Em Vy, giờ đã là giám đốc, đọc diễn văn: “Anh là người dạy em rằng ‘Ok anh’ có mười nghĩa, và năm giờ chiều thứ Sáu thì không giao việc.” Cả phòng cười. Anh Tĩnh, về hưu trước một năm, quay lại dự, tặng một cái bình giữ nhiệt, nói đúng hai chữ: “Chúc mừng.” Anh Bát chạy hai trăm cây số mang nguyên nồi lẩu lên, vì với anh, chia tay mà không có lẩu thì chưa hợp lệ.',
      'Sáng đầu tiên, sáu giờ bần tăng tự dậy, mặc sơ mi, ra tới cửa mới nhớ không còn chỗ nào phải tới. Mười giờ, bần tăng đã uống ba ấm trà, đọc hết báo, tưới cây hai lần, làm xong việc của cả ngày. Rồi điện thoại rung. Sếp cũ, nghỉ hưu đã mấy năm, nhắn: “Em rảnh không?” Gần bốn mươi năm, lần đầu tiên đó là một câu hỏi thật. Tin tiếp theo: “Rảnh thì ra công viên đánh cờ.”',
      'Ở công viên, sếp cũ ngồi cùng ba ông bạn già quanh bàn đá, như bốn cây cổ thụ. Trong truyện, ở Kinh Cức Lĩnh có bốn cây già thành tinh, tùng, bách, cối, trúc, mời vị sư thỉnh kinh về am uống trà, ngâm thơ suốt đêm, rất lịch sự và nhất quyết không cho về. Tứ lão công viên cũng vậy. Sếp cũ rủ đánh cờ tướng. Bác lái thuyền năm nào rủ vào hội thơ, họp tới mười giờ đêm. Chú Sáu bảy mươi tuổi rủ đánh pickleball, chạy nhanh hơn bần tăng hồi bốn mươi. Bác Tư rủ vào hội cây cảnh, ngồi cả buổi ngắm một cây tùng cao bằng cái chén. Một tuần, bần tăng bận hơn hồi đi làm.',
      'Rồi vợ ra tay. Vợ là đội trưởng đội dân vũ của phường, xếp bần tăng đứng hàng đầu tiết mục cha-cha-cha, vì là nam duy nhất: “Đứng đâu cũng lộ, thôi đứng đầu cho đẹp đội hình.” Năm giờ sáng, loa vừa bật, bần tăng bước sai ngay nhịp đầu. Cả đội cười. Không ai trừ lương, không ai lập biên bản, không ai bắt viết bản kiểm điểm. Chỉ có cô bên cạnh nói nhỏ: “Chân trái anh ơi, chân trái là chân bên này.”',
      'Trên đường về, vợ hỏi: “Đi làm gần bốn mươi năm, chẳng có gì to tát, anh có tiếc không?” Bần tăng nhớ câu cu Bo hay đọc trên mạng: nếu cả đời không rực rỡ thì sao? Không rực rỡ thì có bốn mươi năm ăn trưa với anh Bát, anh Tĩnh, có cu Bo, có bé Mít, có năm giờ sáng bước sai mà cả đội vẫn chờ. Bần tăng nắm tay vợ: “Mai anh tập lại.” Vợ bảo: “Mai nghỉ, mai Chủ nhật.” Lần đầu tiên trong đời, bần tăng đón Chủ nhật mà không phải sợ sáng thứ Hai.',
    ].join('\n\n'),
    moral:
      'Đời không cần rực rỡ. Chỉ cần tới lúc không còn ai giao việc, vẫn còn người rủ mình đi chơi.',
  },
];

const FINAL: DictationGameFinalScripture = {
  id: 'q3-final',
  title: 'Chân Kinh Truyền Lại',
  text: [
    'Tết đầu tiên sau khi về hưu, mẹ, giờ đã ngoài chín mươi, ngồi ở cổng từ sáng sớm, nhìn cây ổi trước sân rồi nói: “Cây ổi ngoảnh ra đường rồi, tụi nhỏ sắp về.” Trong truyện, trước khi lên đường, vị sư thỉnh kinh dặn đệ tử ở chùa nhà: ngày nào cành thông quay về hướng đông là thầy về. Mẹ không đọc truyện, nhưng mẹ biết đúng ngày. Chiều đó, bần tăng chạy Bạch Long Mã ra bến xe đón con cháu, ghế của bé Mít gắn sẵn sau yên. Bố ngồi cạnh mẹ ở cổng, nghe không rõ nhưng nhìn rất rõ, đứng dậy trước cả mẹ.',
    'Mùng Hai, dì Ba gọi video chúc Tết, hỏi bé Mít bao giờ có em. Anh Bát với anh Tĩnh ghé chúc Tết, đúng giờ cơm, không sai một phút. Cu Bo, giờ là trưởng nhóm, đang gắp miếng thịt thì điện thoại rung. Sếp của con nhắn: “Em rảnh không?” Con thở dài, đúng kiểu thở dài của bố gần bốn mươi năm trước. Bần tăng thấy đã tới lúc truyền kinh, bèn mang ra cuốn sổ chép đủ ba quyển: hai trăm bốn mươi ba kiếp nạn, ba chục trang kinh. Anh Bát đặt đũa xuống, tuyên bố đây là cuộc họp quan trọng nhất năm. Anh Tĩnh gật đầu.',
    'Bần tăng đeo kính lão, mở trang đầu, hắng giọng. Chưa kịp đọc chữ nào, bé Mít kéo tay áo: “Ông ơi, đặt kinh xuống, ra sân chơi với con!” Trong truyện, về tới kinh thành, vị sư vừa cầm kinh lên định đọc thì Bát Đại Kim Cương gọi từ trên mây, bảo đặt kinh xuống mà theo về. Bần tăng không có Kim Cương nào gọi, chỉ có một đứa cháu ba tuổi, mà lệnh này còn khó cãi hơn. Bần tăng đặt sổ xuống, ra sân. Cu Bo cầm sổ lên đọc, đọc một lúc thì thấy trong đó gần như không có lời khuyên nào, chỉ toàn chuyện: buổi xem mắt, hai gói mì xin lỗi, nồi canh chua hơi ngọt, hộp kẹo trên nóc tủ.',
    'Đêm đó, con ngồi ở hiên, bảo không ngủ được vì nghĩ chuyện công việc. Bần tăng ngồi xuống cạnh, truyền đúng ba câu mẹ truyền cho mình năm ba mươi tuổi: uống nước ấm, ngủ sớm, bớt nghĩ. Con đáp: “Ok bố.” Mẹ trong nhà nói vọng ra: “Hai bố con vô ngủ đi, khuya rồi.” Bần tăng sáu mươi ba tuổi vẫn dạ một tiếng, y như hồi tám tuổi. Hóa ra chân kinh chưa bao giờ là ba câu đó, mà là giọng người nói ra.',
    'Sáng mùng Ba, bé Mít đưa bần tăng một tờ giấy vẽ bằng bút sáp, Na viết chữ giùm: “Ông giỏi nhất nhà.” Bần tăng mang về, dán lên tủ lạnh, cạnh tờ “Con phong bố làm bố giỏi nhất nhà” của cu Bo năm nào, giờ đã ngả vàng. Ba quyển kinh, bần tăng cất vào tủ. Hai tờ giấy bút sáp thì để ngoài, ngày nào cũng đọc.',
  ].join('\n\n'),
  moral:
    'Kinh không truyền được bằng chữ. Chỉ truyền được bữa cơm, cái nắm tay, và câu hỏi: ăn gì chưa con?',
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
