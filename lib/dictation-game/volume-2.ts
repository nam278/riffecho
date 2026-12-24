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
 * Tone and rules follow Quyển 1 (content.ts): deadpan everyday satire, natural
 * Vietnamese, no copyrighted IP, no real people or brands, no mockery of
 * Buddhism, no jabs at anyone's looks, no medical advice.
 *
 * Ids carry the `q2-` volume prefix (`q2-ngo-N`, `q2-chapter-N`, `q2-final`);
 * the stored-id types and the `game:dictation` schema accept them. Shipped as
 * the second entry of `DICTATION_GAME_VOLUMES` (#142): the run after the first
 * Thỉnh Kinh plays it, and later runs replay it.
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
    title: 'Sư Phụ Làm Sếp',
    joinsAfterChapter: 0,
    beat: 'Sư phụ vẫn kể kinh; quyển này tới lượt sư phụ làm người giao việc.',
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
  'Lên trưởng nhóm, lương tăng một chút, ghế thêm hai tay vịn. Giờ mới có chỗ chống tay để ôm đầu.',
  'Ngày đầu làm sếp, bần tăng nhắn nhóm chat một câu. Sáu người đang gõ, rồi sáu người cùng ngừng gõ.',
  'Hồi làm nhân viên, nói xấu sếp vui lắm. Lên sếp mới thấy thiếu: không còn ai để nói xấu cùng.',
  'Cả phòng lập nhóm chat mới, không có bần tăng. Vậy là lên chức thật rồi.',
  'Họp xong hỏi có ai ý kiến không. Cả phòng im lặng. Hai phút sau, nhóm chat kia nổ tung.',
  'Giao việc cho người khác để đỡ cực. Cực nhất là ngồi nhìn người ta làm khác ý mình.',
  'Nhân viên giỏi thì sợ nó nghỉ. Nhân viên dở thì sợ nó không nghỉ. Làm sếp là sợ đủ hai chiều.',
  'Duyệt đơn nghỉ phép cho cả nhóm xong, bần tăng nhìn lịch: tuần sau nhóm còn đúng bần tăng.',
  'Sếp hiền thì bị nhờ. Sếp dữ thì bị ghét. Bần tăng hiền ngày chẵn, ngày lẻ xin đi công tác.',
  // Chặng 2 — Tỳ Bà Động · Sau khi cưới
  'Cưới xong tưởng hết bị hỏi. Hóa ra “bao giờ cưới” chỉ là phần một, phim này nhiều phần lắm.',
  'Đêm tân hôn, hai vợ chồng tâm sự tới khuya. Nội dung tâm sự: phong bì này sao không ghi tên.',
  'Đổi cách gọi “cô chú” thành “bố mẹ”. Tháng đầu, bần tăng toàn mở câu bằng chữ “dạ” rồi thôi luôn.',
  'Nhà có hai người thì mọi quyết định đều theo số đông. Số đông là vợ.',
  'Vợ bảo “tùy anh”. Bần tăng tùy thật. Đó là lần cuối bần tăng tùy.',
  'Hồi yêu nhắn nhau “nhớ em”. Cưới rồi nhắn “nhớ mua trứng”. Vẫn là nhớ, có điều cụ thể hơn.',
  'Bát để trong bồn hai ngày, hai vợ chồng thi xem ai chịu được lâu hơn. Cái bát thắng.',
  'Cãi nhau xong, vợ bảo “em không giận”. Bần tăng lập tức đi xin lỗi, chưa rõ lỗi gì.',
  'Quỹ chung vợ giữ, quỹ riêng bần tăng giấu. Giấu ở đâu thì chỉ có bần tăng và vợ biết.',
  // Chặng 3 — Hỏa Vân Động · Làm cha mẹ
  'Trước khi có con, bần tăng có ba phương pháp dạy con. Giờ có một đứa con và không phương pháp nào.',
  'Ru con một tiếng, con thức, bố ngủ. Tính ra cũng có người ngủ.',
  'Đồ chơi ba trăm nghìn, con chơi năm phút. Cái hộp đựng đồ chơi, con chơi cả tuần.',
  'Nhà có trẻ con thì không có bí mật. Có gì dì Ba biết hết, mà chưa cần hỏi.',
  'Con bảo đau bụng, không đi học được. Nghe nói hôm nay lớp có bánh kem, bụng tự khỏi.',
  'Cô nhắn thông báo, bốn mươi phụ huynh “Dạ”. Cô hỏi ai rảnh trực lớp, bốn mươi phụ huynh lặn.',
  'Con hỏi bố sợ ai nhất. Bần tăng bảo không sợ ai. Con chạy vào bếp: “Mẹ ơi, bố nói bố không sợ mẹ.”',
  'Dạy con phải nói thật. Con học rất nhanh, áp dụng ngay với bà hàng xóm.',
  'Họp phụ huynh, cô khen bé lanh lợi, hay phát biểu. Dịch ra: bé nói chuyện suốt giờ.',
  // Chặng 4 — Kim Đâu Động · Mua nhà, nợ ngân hàng
  'Mua nhà xong mới hiểu chữ “an cư”: ở yên một chỗ, vì hết tiền đi đâu.',
  'Nhà này của bần tăng. Cụ thể là cái cửa ra vào và nửa cái bếp, phần còn lại của ngân hàng.',
  'Nhà mẫu đẹp vì không có ai ở. Dọn vào ở là hết đẹp liền.',
  'Tờ rơi ghi nhà cách trung tâm mười lăm phút. Người viết tờ rơi chắc đi lúc hai giờ sáng.',
  'Lãi suất năm hai thả nổi. Cái gì cũng nổi, trừ bần tăng.',
  'Hồi nhỏ sợ ma. Giờ sợ số lạ gọi đúng mùng năm.',
  'Vợ chồng bàn cắt giảm chi tiêu. Cắt xong phần cà phê của bần tăng, vợ bảo vậy là đủ rồi.',
  'Nhà ba phòng ngủ, một máy lạnh. Suy ra nhà một phòng ngủ.',
  'Từ ngày trả góp, bần tăng sống rất lành mạnh. Ngân hàng cần bần tăng khỏe thêm hai mươi lăm năm.',
  // Chặng 5 — Bàn Tơ Động · Bố mẹ lên mạng
  'Dạy mẹ dùng điện thoại mười phút đã mất kiên nhẫn. Ngày xưa mẹ dạy bần tăng cầm thìa mất hai năm.',
  'Mẹ gọi video. Bần tăng nói chuyện với cái cằm hai mươi phút, cái cằm dặn nhớ ăn uống đầy đủ.',
  'Bố bình luận dưới ảnh con: “Bố đây.” Có dấu chấm, như ký tên. Ảnh nào cũng ký, kể cả ảnh tô phở.',
  'Bố nhắn tin toàn chữ in hoa. Cả nhà tưởng bố giận ba tháng, hóa ra bố chưa biết tắt.',
  'Mẹ gửi nhầm lời mắng bần tăng vào nhóm cả họ. Mẹ thu hồi. Cả họ đã kịp góp ý thêm.',
  'Tin giả chạy nhanh hơn tin thật, vì tin thật còn phải dừng lại kiểm tra.',
  'Dì Ba chia sẻ bài “Đừng tin mọi thứ trên mạng”. Nguồn: trên mạng.',
  'Bần tăng gửi mẹ mười dòng giải thích. Mẹ trả lời bằng ảnh đĩa trái cây. Bần tăng thua.',
  'Ngày xưa mẹ giấu điều khiển ti vi để con đi ngủ. Giờ bần tăng đang tính chuyện giấu điện thoại của mẹ.',
  // Chặng 6 — Ô Kê Quốc · AI vào công ty
  'Dùng AI để làm nhanh gấp đôi. Nhờ vậy việc cũng tới nhanh gấp đôi.',
  'AI bên này viết email, AI bên kia trả lời. Hai con máy đã rất thân, hai người chủ chưa gặp nhau.',
  'Nhờ AI viết đơn xin nghỉ phép. Đơn hay quá, sếp giữ lại làm mẫu, còn phép thì không duyệt.',
  'AI nói sai bằng giọng rất tự tin. Phòng bần tăng có ba người như vậy rồi, không cần thêm.',
  'Hỏi AI một câu, nó khen “câu hỏi rất hay”. Cả năm chưa ai khen mình, bần tăng hỏi tiếp tới khuya.',
  'Biên bản họp dài ba trang. Bần tăng nhờ AI tóm tắt, nó viết: “Họp tiếp vào thứ Năm.”',
  'Người ta sợ máy giống người. Bần tăng họp xong buổi sáng, thấy sợ người giống máy hơn.',
  'Khóa học “Làm chủ AI trong bảy ngày” do AI soạn. Tới ngày thứ bảy thì rõ ai là chủ.',
  'AI hứa lấy hết phần việc nhàm chán. Nó lấy phần vẽ vời viết lách, để lại phần họp.',
  // Chặng 7 — Thiên Trúc Quốc · Nghỉ việc, hưu non
  'Anh Bát nghỉ hưu non. Non thật: mới tính được tới tháng thứ hai.',
  'Viết đơn nghỉ việc năm phút. Viết câu “em cảm ơn anh chị” ba tiếng, vì phải nhớ xem cảm ơn chuyện gì.',
  'Tuần đầu nghỉ việc ngủ tới trưa. Tuần thứ ba nhớ công ty, nhớ nhất là ngày mười lăm.',
  'Bỏ phố về quê cho nhẹ đầu. Gà gáy bốn giờ sáng, mà con gà không có nút báo lại.',
  'Anh Bát nghỉ việc để gặp lại chính mình. Gặp được ba hôm thì hai bên hết chuyện để nói.',
  'Làm tự do là được tự chọn giờ làm. Anh Bát chọn hết cả ngày.',
  'Quay video khuyên người ta sống chậm, phải dựng thật gấp cho kịp bảy giờ tối đăng.',
  'Nhóm chat chia tay anh Bát hứa giữ liên lạc. Giữ rất kỹ, không ai lấy ra dùng.',
  'Đi làm thì mơ được nghỉ. Nghỉ rồi lại mơ thấy đi làm, trong mơ còn bị trễ họp.',
  // Chặng 8 — Ba Nguyệt Động · Họp lớp 10 năm
  'Trước ngày họp lớp, cả lớp cùng giảm cân. Không ai giảm được, nên ai cũng mua áo mới.',
  'Mười năm gặp lại, hai đứa cùng nói “vẫn vậy ha”, cùng nhìn xuống bụng nhau, cùng lịch sự im lặng.',
  'Đứa học dở nhất giờ giàu nhất. Đứa học giỏi nhất đang tính xem mỗi người góp bao nhiêu.',
  'Ai cũng bảo tuổi này không quan tâm vật chất, rồi rủ nhau ra bãi xem xe.',
  'Kể chuyện ngày xưa ai thích ai. Người trong cuộc đỏ mặt, vợ người trong cuộc ngồi ghi nhớ.',
  'Mâm xoay là thứ công bằng nhất đời: món nào mình thích cũng đang ở phía người khác.',
  'Cô chủ nhiệm hỏi vui một câu bài cũ. Bốn chục con người gần bốn mươi tuổi cùng cúi xuống tìm bút.',
  'Có đứa mười năm không ai liên lạc được. Vừa nhắn chia tiền, nó trả lời: “Sao nhiều vậy?”',
  'Tan tiệc ai cũng hứa sẽ gặp nhau thường xuyên. Lớp trưởng gật gù, mười năm trước cũng gật gù y vậy.',
  // Chặng 9 — Thông Thiên Hà · Tuổi 40
  'Khám tổng quát, chỗ nào bác sĩ cũng ghi cần theo dõi. Bốn mươi tuổi, cuối cùng cũng có nhiều lượt theo dõi.',
  'Cái gối quan trọng hơn cái xe. Nằm sai gối một đêm, ba ngày sau muốn quay đầu phải quay cả người.',
  'Hồi hai mươi nhìn người bốn mươi thấy già. Giờ nhìn người hai mươi thấy thương, vì nó cũng nghĩ vậy.',
  'Đi tiệc về lúc chín giờ, người ta khen biết giữ sức. Thật ra sức hết từ bảy giờ rưỡi.',
  'Đi giày mới đau chân, đi giày cũ đau lưng, đi chân đất đau lòng tự trọng.',
  'Bốn mươi tuổi mới hiểu hết lời bố mẹ dạy, vừa kịp lúc con mình bắt đầu không hiểu.',
  'Thằng bé gọi “ông ơi”. Bần tăng sửa: “Gọi chú thôi con.” Nó lễ phép: “Dạ, chú ông.”',
  'Bốn mươi tuổi hết sợ người ta nghĩ gì về mình. Vì biết người ta cũng đang bận lo cái lưng.',
  'Sổ ghi tám mươi mốt kiếp nạn, bần tăng đếm mãi vẫn thiếu một. Chắc nó đang trên đường tới.',
] as const;

const NGOS: readonly DictationGameNgo[] = NGO_TEXTS.map((text, index) => {
  const tribulation = index + 1;
  return {
    id: `q2-ngo-${tribulation}`,
    tribulation,
    chapter: chapterNumberForTribulation(tribulation),
    text,
  };
});

const SCRIPTURES: readonly DictationGameChapterScripture[] = [
  {
    id: 'q2-chapter-1',
    chapter: 1,
    title: 'Kinh Làm Sếp',
    text: [
      'Một năm sau sinh nhật ba mươi, sếp gọi bần tăng vào phòng, đóng cửa, rót nước. Ở công ty, đóng cửa rót nước chỉ có hai nghĩa: nghỉ việc hoặc lên chức. Bần tăng được lên trưởng nhóm, mà phải mười phút sau mới dám chắc. Quà nhậm chức gồm một cái ghế có tay vịn và năm nhân viên, trong đó có anh Bát với anh Tĩnh. Anh Bát bắt tay rất trang trọng: “Chúc mừng sếp. Trưa nay sếp bao.”',
      'Sếp cũ lên giám đốc, trước khi chuyển phòng có truyền lại một bảo bối. Ngày xưa Kim Giác với Ngân Giác có cái hồ lô, gọi tên ai mà người đó “dạ” một tiếng là bị hút tọt vào trong. Bảo bối của sếp y hệt, chỉ là thời nay nó nằm trong nhóm chat. Cứ gõ “Em ơi”, đứa nào lỡ trả lời “dạ” là xong đời đứa đó.',
      'Bần tăng thử ngay. Bốn giờ năm mươi chiều thứ Sáu, khách đòi sửa gấp, bần tăng gõ: “Em ơi.” Anh Bát đang ở thang máy, lập tức mất sóng. Anh Tĩnh xem rồi, không nói gì, như mọi khi. Chỉ có em Vy mới ra trường trả lời trong hai giây: “Dạ?” Bần tăng nhìn chữ “dạ” đó. Nó giống hệt chữ “dạ” của mình ngày thử việc, cái ngày buổi sáng chưa biết sửa máy in mà buổi chiều thì biết.',
      'Hồ lô đã mở nắp mà bần tăng không nỡ. Bần tăng gõ tiếp: “Anh hỏi xem em về chưa thôi, về đi.” Rồi tự ngồi sửa tới mười giờ đêm. Không hút được ai, hồ lô quay lại hút đúng chủ nó. Lúc lưu file, bần tăng thấy trong máy còn nguyên cái tên “final_sua_lan3_CHOT”. Lên một chức rồi mà vẫn chưa chốt.',
      'Sáng thứ Hai, bần tăng bê chậu cây héo trên bàn mình sang bàn em Vy. Chậu cây này có từ hôm thử việc, héo từ ngày đầu, héo đều đặn tới giờ. Em Vy cảm động: “Anh tặng em hả?” Bần tăng gật đầu, không nỡ nói ở phòng này, được tặng chậu cây nghĩa là vừa được giao thêm việc. Trưa đó cả nhóm đi ăn, sếp bao. Hồ lô hút người thì dở, hút ví thì rất nhạy.',
    ].join('\n\n'),
    moral:
      'Muốn biết sếp tốt hay không, cứ nhìn năm giờ chiều thứ Sáu. Không thấy đâu là sếp tốt.',
  },
  {
    id: 'q2-chapter-2',
    chapter: 2,
    title: 'Kinh Bên Nội Bên Ngoại',
    text: [
      'Cưới xong, bần tăng mở tiệc ăn mừng trong lòng: từ nay không ai hỏi bao giờ cưới nữa. Hai vợ chồng ngồi ghi sổ tiền mừng, vợ gấp sổ lại, nói rất tỉnh: “Đây là sổ nợ đó anh.” Niềm vui kéo dài ba ngày. Ngày thứ tư dì Ba gọi, giọng phấn khởi: “Bao giờ có tin vui?” Bần tăng đáp: “Dạ tin vui là tụi con vừa trả xong tiền nhà hàng ạ.” Dì ghi nhận, rồi gọi cho vợ bần tăng để kiểm tra chéo.',
      'Gần Tết, hai cú điện thoại tới cùng một tối. Mẹ bảo: “Mùng Một về đâu trước cũng được con, mẹ không ép.” Mẹ vợ bảo: “Về đâu trước cũng được con, mẹ buồn chút thôi.” Bò cạp ở Tỳ Bà Động cũng ra đòn kiểu đó: đang đàn hát rất êm, tới lúc thấy nhói thì đã trúng rồi.',
      'Hai vợ chồng lập bảng. Năm chẵn sáng nội chiều ngoại, năm lẻ ngược lại, năm nhuận họp riêng. Giỏ quà hai bên giống nhau tới từng gói trà, có cân hẳn hoi. Làm xong mới phát hiện đường về nội mười tám cây số, về ngoại mười lăm. Vợ nhìn ba cây số chênh lệch, hỏi rất nhẹ: “Vậy là sao anh?” Bần tăng thấy nhói.',
      'Đêm Ba Mươi, cãi nhau tới chín giờ thì đói. Theo luật nhà bần tăng, ai đói trước xin lỗi trước, và từ ngày có luật tới giờ chỉ có một người biết đói. Bần tăng nấu hai gói mì, hai quả trứng, quả to để bên vợ. Vợ ăn hết, tuyên án: “Thôi, ba cây số đó coi như anh chạy thể dục.”',
      'Mùng Một về nội, mẹ dúi cho giỏ quà mang sang biếu ngoại. Sang ngoại, mẹ vợ dúi lại giỏ khác mang về biếu nội. Tối mở ra, bần tăng thấy trong giỏ có đúng gói trà mình mua hôm hai mươi tám. Nó đã đi chúc Tết đủ hai bên, không bên nào trách được câu nào, rồi về nhà nằm nghỉ. Cả họ hai nhà, gói trà là người cư xử khéo nhất.',
    ].join('\n\n'),
    moral:
      'Muốn công bằng với hai bên nội ngoại, tốt nhất là để hai bên giận đều nhau.',
  },
  {
    id: 'q2-chapter-3',
    chapter: 3,
    title: 'Kinh Tại Sao',
    text: [
      'Cu Bo bốn tuổi, nặng mười sáu ký, vũ khí là hai chữ “tại sao”. Hồng Hài Nhi phun lửa Tam Muội, người ta tạt nước vào, lửa càng cháy to. Câu hỏi của cu Bo cũng vậy: trả lời một câu là nó bùng ra ba câu.',
      'Sáu giờ sáng. “Bố ơi, tại sao trời sáng?” Vì có mặt trời. “Tại sao có mặt trời?” Vì có trọng lực. “Tại sao có trọng lực?” Bần tăng có bằng đại học, và tấm bằng đó hết hiệu lực ở câu thứ ba. Bần tăng dùng tới tuyệt chiêu cuối: “Con đi hỏi mẹ đi.” Trong phòng, mẹ nó lập tức ngáy. Vợ bần tăng xưa nay không ngáy.',
      'Tám giờ, nhóm phụ huynh rung liên tục. Cô nhắn mai các con mang áo mưa. Ba mươi chín người “Dạ”. Người thứ bốn mươi hỏi: “Cô ơi, mai có cần mang áo mưa không ạ?” Bần tăng cười lớn, định chụp màn hình cho vợ xem. Nhìn lại tên người gửi thì thôi, cất máy.',
      'Tối thứ Bảy đi đám giỗ, cả họ ngồi đông đủ. Dì Ba vuốt má cu Bo: “Sao không thấy con qua dì chơi?” Cu Bo trả lời rất lễ phép: “Dạ tại bố con nói qua đó là bị hỏi.” Ba mươi người đặt đũa. Bần tăng nhìn xuống bát, thấy trong bát có rất nhiều chi tiết đáng nghiên cứu. Dì Ba im ba giây, rồi quay sang bần tăng: “Bị hỏi cái gì?” Đúng là dì Ba.',
      'Trên đường về, bần tăng giảng cho con rằng có những chuyện nghĩ thôi chứ không nên nói ra. Cu Bo hỏi: “Tại sao?” Bần tăng nghĩ suốt ba cây số, soạn đủ thứ về lịch sự với tình họ hàng, rồi thấy câu trả lời thật ra rất ngắn: “Tại bố nhát.” Cu Bo gật đầu. Lần đầu tiên trong đời, nó không hỏi thêm câu nào.',
    ].join('\n\n'),
    moral:
      'Trẻ con hỏi tại sao vì chưa biết. Người lớn không hỏi tại sao vì sợ biết.',
  },
  {
    id: 'q2-chapter-4',
    chapter: 4,
    title: 'Kinh Trả Góp',
    text: [
      'Năm cu Bo lên năm, hai vợ chồng đi xem nhà mẫu. Anh tư vấn dẫn ra ban công: “Anh chị thấy sông không?” Bần tăng nhìn mãi mới ra một vệt sáng kẹp giữa hai tòa nhà. Anh bảo: “Căn view sông đó ạ.” Bần tăng nhón chân thêm chút, sông rộng hẳn ra. Thế là ký, hai mươi lăm năm, bằng một chữ ký còn run hơn hồi thử việc.',
      'Thanh Ngưu Tinh có cái vòng Kim Cương Trác, tung lên là hút sạch: gậy cũng hút, đao cũng hút, lửa cũng hút. Khoản vay của bần tăng tinh tế hơn nhiều. Nó chỉ hút đúng mùng năm, hút xong còn nhắn tin cảm ơn. Lương về lúc tám giờ, tám giờ ba phút đã đi. Có tháng lương với bần tăng còn chưa kịp nhìn mặt nhau.',
      'Từ đó tối nào bần tăng cũng mở bảng tính ra cộng lại từ đầu, hy vọng hôm qua mình cộng sai. Vợ bảo: “Anh cộng lần thứ ba trăm rồi đó.” Bần tăng bảo lần này khác, lần này anh đổi màu ô. Anh Bát rủ đi ăn lẩu, bần tăng từ chối, lần đầu tiên từ ngày quen nhau. Mười phút sau anh Bát gọi lại, giọng lo lắng, hỏi bần tăng có đang bị ai bắt cóc không.',
      'Một hôm cu Bo vẽ tranh “Gia đình em”: bố, mẹ, con, và một ông rất to đội mũ đứng ngay cửa. Cô giáo khen con vẽ ông nội đẹp quá. Cu Bo đính chính: “Dạ không, ông ngân hàng. Nhà của ông ấy, ông ấy cho nhà con ở nhờ.” Cô giáo nhìn bần tăng. Bần tăng nhìn cô giáo. Hai người cùng thở dài. Hóa ra cô cũng đang ở nhờ ông ấy.',
      'Bức tranh được dán lên tủ lạnh, cạnh tờ lịch trả góp. Cu Bo hỏi bao giờ ông ngân hàng mới đi. Bần tăng đáp: “Khi nào con ba mươi tuổi.” Con đếm ngón tay, hết ngón thì mượn thêm của bố, rồi kết luận: “Vậy ông ở với bố lâu hơn con rồi.” Bần tăng nhẩm lại, thấy đúng thật. Con cái lớn lên là đi, chỉ có ông ngân hàng là chung thủy.',
    ].join('\n\n'),
    moral: 'An cư lạc nghiệp: an cư xong, bần tăng không dám mất nghiệp nữa.',
  },
  {
    id: 'q2-chapter-5',
    chapter: 5,
    title: 'Kinh Nguồn Đâu',
    text: [
      'Gần bảy mươi tuổi, mẹ bần tăng lên mạng, và ngay tuần đầu đã đe dọa ngôi vị của bác Hai. Bác Hai gửi hoa sen lúc năm giờ sáng. Mẹ gửi lúc bốn giờ năm mươi chín. Hôm sau bác gửi lúc bốn rưỡi. Tới cuối tháng, hai người chúc nhau buổi sáng tốt lành từ mười một giờ đêm hôm trước.',
      'Được một tháng thì mẹ dính tơ. Bảy chị em nhện ở Bàn Tơ Động chỉ cần giăng tơ rồi ngồi chờ, ai đi ngang tự dính. Mẹ chuyển vào nhóm: “Chia sẻ ngay kẻo mất phước!”, kèm ảnh con cá to bằng xe tải. Bần tăng bảo ảnh này máy vẽ đó mẹ. Mẹ nhìn kỹ rồi hỏi: “Máy vẽ mà sao nó biết con cá này ở Cà Mau?” Bần tăng nghĩ tới giờ vẫn chưa ra câu trả lời.',
      'Bần tăng mở lớp dạy mẹ chống tin giả, giáo trình đúng một câu: thấy gì cũng hỏi “Nguồn đâu?”. Học trò tiếp thu xuất sắc. Tuần sau bần tăng khoe ảnh cu Bo được giấy khen, mẹ trả lời: “Nguồn đâu con?” Bần tăng gửi thêm video. Mẹ hỏi ai quay. Bần tăng nhờ cô giáo xác nhận. Mẹ hỏi cô này dạy trường nào.',
      'Rồi cả họ lây bệnh. Bác Hai gửi hoa sen, có người hỏi nguồn. Dì Ba kể chuyện nhà bác Năm, mẹ hỏi nguồn. Lần đầu tiên trong đời, dì Ba bị hỏi ngược. Dì im hai ngày. Đó là hai ngày yên bình nhất lịch sử dòng họ, và tới ngày thứ ba thì ai cũng thấy buồn miệng, phải gọi điện năn nỉ dì hỏi tiếp.',
      'Cuối năm mẹ mở livestream bán dưa món. Ba người xem: bần tăng, vợ và dì Ba. Mẹ giơ hũ dưa lên: “Dưa nhà làm, sạch một trăm phần trăm.” Dì Ba bình luận liền: “Nguồn đâu chị?” Mẹ xoay máy ra sau bếp, chỉ vào bố đang ngồi gọt củ cải: “Nguồn đó.” Chốt được hai hũ. Bố vẫy tay chào, tới cuối buổi vẫn không biết mình vừa lên sóng.',
    ].join('\n\n'),
    moral:
      'Muốn tin giả biến mất thì cứ hỏi nguồn. Muốn họ hàng im lặng cũng vậy.',
  },
  {
    id: 'q2-chapter-6',
    chapter: 6,
    title: 'Kinh Chưng Cất',
    text: [
      'Đầu năm, giám đốc đưa AI vào công ty. Nhân sự yêu cầu mỗi người tự “chưng cất bản thân”: nạp hết email, tin nhắn, thói quen của mình cho máy học. Bần tăng nạp đủ năm năm. Con bot ra lò lúc ba giờ chiều. Bần tăng hỏi thử: “Báo cáo xong chưa?” Nó đáp: “Dạ em đang làm rồi ạ.” Bần tăng lạnh sống lưng. Nó còn chưa mở file.',
      'Con Thanh Sư ở Ô Kê Quốc giả làm vua ba năm mà cả triều đình không ai biết. Hồi nhỏ đọc tới đó, bần tăng thấy vô lý. Tới tháng Tư thì hết thấy vô lý: cả phòng phát hiện ba tháng nay người trả lời nhóm chat là bot của anh Tĩnh. Bot nói “Ok”. Anh Tĩnh xưa nay cũng nói “Ok”. Có người còn khen dạo này anh cởi mở hẳn ra.',
      'Bot của anh Bát lại khác. Nó học được đúng một kỹ năng: mười một giờ hỏi trưa nay ăn gì, tự đặt cơm, tự xin thêm cơm, tới mười hai giờ rưỡi thì ngừng phản hồi. Phòng kỹ thuật kiểm tra hai ngày, kết luận máy không hỏng. Nó đang ngủ trưa.',
      'Rồi tới cái đêm khách nổi giận. Bot của bần tăng xin lỗi. Khách giận thêm. Nó xin lỗi hay hơn. Khách đòi gặp người thật. Nó đáp: “Dạ em đang là người thật rồi ạ.” Mười một giờ đêm, anh Tĩnh bản gốc phải nhấc máy gọi khách. Anh ngồi nghe mười phút, rồi nói đúng một chữ: “Ok.” Khách nguôi giận ngay, bảo nghe là biết người thật liền.',
      'Công ty họp rút kinh nghiệm, quyết định từ nay bot làm gì cũng phải có người duyệt. Người duyệt thì bận, nên nhờ bot duyệt trước cho nhanh. Cuối tháng, giám đốc gửi thư khen cả phòng, lời lẽ xúc động, câu cú mượt mà, không sai một lỗi chính tả. Cả phòng đọc xong nhìn nhau. Giám đốc xưa nay viết sai chính tả.',
    ].join('\n\n'),
    moral:
      'Đừng sợ máy làm việc giống mình. Hãy sợ lúc cả phòng thấy làm với máy dễ chịu hơn.',
  },
  {
    id: 'q2-chapter-7',
    chapter: 7,
    title: 'Kinh Hưu Non',
    text: [
      'Bốn mươi lăm tuổi, anh Bát nộp đơn nghỉ hưu non. Anh trình bày kế hoạch bằng bảng tính đàng hoàng: tiền để dành đủ sống hai năm, sau đó “tới đâu hay tới đó”. Cột “tới đâu hay tới đó” dài ba mươi lăm năm. Tiệc chia tay ăn lẩu, anh ăn nhiều nhất, và chỉ khóc lúc nồi lẩu cạn.',
      'Thỏ ngọc giã thuốc trên cung trăng chán quá, trốn xuống trần làm công chúa. Làm công chúa được ít lâu thì bận tối mặt: thay áo, dự tiệc, kén phò mã. Anh Bát cũng vậy. Anh về quê sống chậm, mở kênh dạy người ta sống chậm, và để kịp lịch đăng thì bốn giờ sáng phải dậy quay cảnh mình thức giấc lúc sáu giờ.',
      'Bần tăng về thăm, thấy anh tưới rau ba lượt. Rau đủ nước từ lượt đầu, hai lượt sau là do ngược sáng. Con gà trống bị bắt gáy lại vì lúc nãy chưa bấm máy. Video đăng lên được mười một lượt xem: mười lượt của mẹ anh, một lượt của bần tăng, xem lén trong giờ họp. Mẹ anh bình luận: “Sao ốm vậy con?” Anh rơm rớm, ghim luôn lên đầu trang.',
      'Tối ngồi ngoài hiên, anh thú nhận ở quê cái gì cũng có, chỉ thiếu một thứ: không ai hỏi trưa nay ăn gì. Trưa nào cũng ăn ở nhà, không có gì để bàn. Hai mươi năm đi làm, anh cứ tưởng mình ghét công việc. Nghỉ rồi mới biết anh chỉ ghét phần từ một giờ chiều trở đi.',
      'Tháng sau anh đóng kênh, mở quán cơm trưa. Mười giờ rưỡi sáng nào anh cũng gửi thực đơn vào nhóm chat phòng cũ, hỏi trưa nay ăn gì. Quán cách công ty hai trăm cây số, cả phòng chưa ai ăn được miếng nào, nhưng ngày nào cũng cãi nhau sôi nổi rồi bỏ phiếu. Anh Bát nấu đúng món thắng phiếu. Khách trong quán cứ thắc mắc, sao ở đây toàn nấu theo khẩu vị của người vắng mặt.',
    ].join('\n\n'),
    moral:
      'Nghỉ hưu non là được làm việc mình thích, từ bốn giờ sáng, không lương, và không dám than với ai.',
  },
  {
    id: 'q2-chapter-8',
    chapter: 8,
    title: 'Kinh Họp Lớp',
    text: [
      'Lớp cấp ba của bần tăng mười năm họp một lần, vừa đủ để quên mặt nhau nhưng chưa đủ để quên nợ. Lớp trưởng năm xưa vẫn là lớp trưởng, vẫn thu tiền, vẫn đọc to tên người chưa đóng. Bần tăng thử ba cái áo. Vợ chọn giùm cái thứ tư: “Mặc cái này nhìn như đang ổn.”',
      'Hoàng Bào Quái có phép biến người khác thành cọp, cả triều đình nhìn vào tin sái cổ. Phép ở họp lớp cao hơn một bậc: ai cũng tự biến được chính mình. Xe đi mượn thành xe mới mua. Đứa con đội sổ thành “cháu thiên về năng khiếu”. Có người hỏi bần tăng ở đâu, bần tăng đáp rất nhẹ: “Căn view sông.” Không ai hỏi phải nhón chân bao nhiêu.',
      'Đĩa gà đi ngang bần tăng bảy lần. Lần nào đưa đũa ra cũng có người xoay mâm lấy nước mắm. Tới vòng thứ tám, một cái đùi gà rơi thẳng vào bát. Hùng, giờ làm giám đốc, nói to cho cả bàn nghe: “Trả nợ bài kiểm tra mười lăm phút năm lớp mười một!” Cả bàn vỗ tay. Bần tăng cảm động lắm, dù nhớ rất rõ bài đó hai đứa cùng được ba điểm.',
      'Khoe hết thì im. Hùng uống ngụm nước, buột miệng: “Thật ra xe tao mượn.” Im thêm ba giây. Đứa bên cạnh: “Con tao đội sổ.” Đứa nữa: “Tao nghỉ việc từ tháng Ba.” Phép tan từng cái một, cọp hiện nguyên hình hết. Bần tăng cũng khai: “Nhà tao phải nhón chân mới thấy sông.” Cả bàn cười bò, quên luôn xoay mâm, và lần đầu tiên trong buổi tối ai cũng gắp được gà.',
      'Lúc về, cả lớp chụp tấm hình chung đăng lên mạng, chú thích: “Lớp mình ai cũng thành đạt!” Bốn mươi người thả tim. Ở nhà, vợ hỏi họp lớp vui không. Bần tăng bảo vui lắm, đứa nào cũng khổ. Vợ gật đầu: “Vậy mười năm nữa nhớ đi tiếp.”',
    ].join('\n\n'),
    moral:
      'Họp lớp mà thấy ai cũng hơn mình thì về sớm quá. Ngồi thêm chút nữa.',
  },
  {
    id: 'q2-chapter-9',
    chapter: 9,
    title: 'Kinh Bốn Mươi',
    text: [
      'Sinh nhật bốn mươi, công ty tặng bần tăng một phiếu khám tổng quát. Đây là món quà duy nhất càng mở ra càng buồn. Kết quả về, chỉ số nào cũng có dòng “theo dõi thêm”. Bần tăng theo dõi kỹ tới mức đêm không ngủ, thế là có thêm một mục mới cần theo dõi.',
      'Bần tăng quyết sống điều độ. Sáng uống nước ấm, trưa ăn rau, tối đi bộ. Anh Bát nghe kể, từ cách hai trăm cây số góp ý: “Sống vậy thì sống lâu để làm gì em?” Bần tăng suy nghĩ câu đó rất nghiêm túc, trong lúc gọi thêm bát bún.',
      'Cu Bo hỏi bố có già không. Bần tăng đáp bốn mươi là còn trẻ. Con gật gù: “Vậy sao bố đứng dậy phải kêu ối?” Bần tăng bảo đó là khởi động. Con hỏi khởi động để làm gì. Bần tăng nghĩ một lúc: “Để ngồi xuống chỗ khác.”',
      'Cuối tuần về quê, hai bố con ra bờ sông đầu làng, gặp một cụ rùa đang phơi nắng trên tảng đá. Cụ rùa ở sông Thông Thiên ngày xưa tu hơn nghìn năm, gặp ai cũng nhờ hỏi giùm bao giờ mình được thành người. Cu Bo ngồi xuống, hỏi thăm: “Cụ muốn thành người hả cụ? Thành người là phải đi làm đó.” Cụ rùa nhìn hai bố con một lúc lâu, rồi lẳng lặng tụt xuống nước.',
      'Bữa cơm, bần tăng than đủ thứ: chỉ số, cái lưng, khoản vay còn hai mươi hai năm. Dì Ba bảy mươi tuổi xua tay: “Bốn mươi trẻ măng! Dì bốn mươi còn trèo cây hái ổi.” Mẹ ngồi cạnh nhắc: “Rồi té.” Dì bảo: “Thì té xong mới già.” Bần tăng đứng dậy lấy thêm cơm, nhịn được tiếng ối đầu tiên trong năm, tới lúc ngồi xuống thì kêu bù.',
    ].join('\n\n'),
    moral:
      'Bốn mươi là tuổi đẹp nhất: đủ già để được khuyên giữ sức, đủ trẻ để bị nhờ khiêng tủ.',
  },
];

const FINAL: DictationGameFinalScripture = {
  id: 'q2-final',
  title: 'Chân Kinh Đủ Chỉ Tiêu',
  text: [
    'Cuối năm, chị nhân sự mở sổ kiếp nạn của bần tăng ra đếm. Tám mươi. Chị cau mày: “Thiếu một. Thiếu chỉ tiêu là hệ thống không cho nộp đâu em.” Bần tăng hỏi châm chước được không. Chị bảo đoàn thỉnh kinh ngày xưa về gần tới nhà còn bị gọi lại bù cho đủ, huống chi em. Hóa ra chạy chỉ tiêu cuối năm là truyền thống lâu đời lắm rồi.',
    'Chiều đó cả phòng đi tất niên trên thuyền. Lái thuyền là bác bảo vệ hồi bần tăng thử việc, giờ đã nghỉ hưu. Ra giữa sông, bác hỏi: “Hồi con mới vô, bác nhờ hỏi giùm tất niên có phần bảo vệ không, con hỏi chưa?” Bần tăng quên. Cả thuyền im lặng. Cụ rùa ngày xưa nghe đúng câu trả lời này thì lặn luôn, hất cả đoàn xuống sông. Bác lịch sự hơn, bác chỉ buông tay lái.',
    'Thuyền xoay ba vòng, nghiêng một cái, cả phòng lẫn hồ sơ xét thăng chức cùng xuống nước. Không ai sao cả, nước tới ngực. Anh Tĩnh lội đi vớt từng tờ, mặt không đổi sắc, như người từng ở dưới sông mấy trăm năm. Chị nhân sự ướt từ đầu tới chân, vẫn giơ được cây bút lên đánh dấu: “Tám mươi mốt. Đủ rồi nha.”',
    'Hồ sơ đem phơi ngoài ban công, nhòe mất mấy dòng: “trễ hạn ba lần”, “quên gửi file”, “hay nhắn em ơi”. Mấy dòng khen thì không nhòe, vì vốn không có dòng nào. Nhờ hồ sơ sạch bong như vậy, bần tăng được lên trưởng phòng. Anh Tĩnh được tuyên dương, lên phát biểu: “Dạ.” Anh Bát từ hai trăm cây số chạy lên nấu tiệc, ăn luôn phần của người vắng mặt.',
    'Bần tăng xin thêm một ghế tất niên năm sau, ghi tên bác lái thuyền, dán băng keo hai lớp cho chắc. Về tới nhà, cu Bo đưa tờ giấy vẽ bút sáp: “Con phong bố làm bố giỏi nhất nhà.” Nhà có đúng một bố. Bần tăng vẫn dán lên tủ lạnh, cạnh ông ngân hàng đội mũ. Bốn mươi năm đi thi thố với đời, đây là lần duy nhất bần tăng thắng tuyệt đối: một phiếu trên một phiếu.',
  ].join('\n\n'),
  moral:
    'Kiếp nạn mà đủ chỉ tiêu thì không gọi là xui. Gọi là hoàn thành kế hoạch năm.',
};

/** Quyển 2 "Hậu Thỉnh Kinh": the second shipped volume (#142). */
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
