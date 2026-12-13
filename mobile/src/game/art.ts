// Ported verbatim from riff/features/dictation-game for mobile P3 (#178); mobile-only changes: none (imports resolve via mobile aliases).
/**
 * Original portrait registry for the Tây Du Ký game layer (v1.32, issue
 * #121; Quyển 2 bosses v1.34, issue #143; Quyển 3 bosses v1.35, issue #150).
 *
 * Every character is a vector portrait drawn in this repo from public-domain
 * traits (stone monkey, staff, cloud, golden armour, pig face, bull horns,
 * fan, skeleton, white horse; for Quyển 2 the gold/silver horns and gourd,
 * scorpion tail, fire-tipped spear, blue bull's bangle, spider web, blue
 * lion, jade rabbit's pestle, yellow robe and white turtle; for Quyển 3 a
 * weasel, centipede, tiger and leopard, white deer, rhino, many-headed bird,
 * white elephant and old pine tree) and the app's own
 * ink/paper/gold language. No film, Dragon Ball or anime design is
 * referenced. The renderer shares one bust/frame system and switches head
 * family, palette and accent, so a new character is a data entry (plus a head
 * family when no existing one fits).
 */

export const DICTATION_GAME_PORTRAIT_KEYS = [
  'te-thien',
  'hon-the-ma-vuong',
  'hac-phong-quai',
  'tru-bat-giai',
  'sa-tang',
  'nguu-ma-vuong',
  'thiet-phien-cong-chua',
  'bach-cot-tinh',
  'hoang-mi-quai',
  'luc-nhi-mi-hau',
  'kim-giac-ngan-giac',
  'bo-cap-tinh',
  'hong-hai-nhi',
  'thanh-nguu-tinh',
  'nhen-tinh',
  'thanh-su',
  'ngoc-tho',
  'hoang-bao-quai',
  'rua-trang',
  'hoang-phong-quai',
  'bach-nhan-ma-quan',
  'tam-tien-xa-tri',
  'kim-tien-bao',
  'bach-loc-tinh',
  'te-giac-tinh',
  'cuu-dau-trung',
  'bach-tuong',
  'moc-tien-tu-lao',
  'duong-tang',
  'bach-long-ma',
  'tieu-yeu-ca-phe',
  'tieu-yeu-deadline',
  'tieu-yeu-thong-bao',
  'tieu-yeu',
] as const;

export type DictationGamePortraitKey =
  (typeof DICTATION_GAME_PORTRAIT_KEYS)[number];

export type DictationGamePortraitFamily =
  | 'monkey'
  | 'demon'
  | 'pig'
  | 'monk'
  | 'bull'
  | 'princess'
  | 'skeleton'
  | 'horse'
  | 'imp'
  | 'twins'
  | 'scorpion'
  | 'child'
  | 'spider'
  | 'lion'
  | 'rabbit'
  | 'turtle'
  | 'weasel'
  | 'centipede'
  | 'cat'
  | 'deer'
  | 'rhino'
  | 'bird'
  | 'elephant'
  | 'pine';

export type DictationGamePortraitAccent =
  | 'none'
  | 'staff'
  | 'mirror-staff'
  | 'rake'
  | 'spade'
  | 'fan'
  | 'bones'
  | 'wind'
  | 'sack'
  | 'beads'
  | 'cup'
  | 'hourglass'
  | 'bell'
  | 'gourd'
  | 'envelope'
  | 'spear'
  | 'bangle'
  | 'phone'
  | 'pestle'
  | 'keys'
  | 'shell'
  | 'far-phone'
  | 'umbrella'
  | 'banknote'
  | 'gift'
  | 'flag'
  | 'candy'
  | 'teacup';

export type DictationGamePortraitDetail =
  | 'none'
  | 'headband'
  | 'mirror'
  | 'crown'
  | 'yellow-brow'
  | 'ring'
  | 'beard'
  | 'bone-pins'
  | 'bridle'
  | 'crown-monk'
  | 'coffee'
  | 'clock'
  | 'bell'
  | 'horns'
  | 'pincers'
  | 'question'
  | 'web'
  | 'moon'
  | 'shades'
  | 'glasses'
  | 'readers'
  | 'eyes'
  | 'topknot'
  | 'coins'
  | 'official-hat'
  | 'scarf'
  | 'boutonniere'
  | 'bark';

/** Every colour is a skin token, so all five skins restyle the stage. */
export type DictationGamePortraitPalette = {
  face: string;
  robe: string;
  accent: string;
  hair: string;
  backdrop: string;
};

export type DictationGamePortraitSpec = {
  key: DictationGamePortraitKey;
  name: string;
  family: DictationGamePortraitFamily;
  accent: DictationGamePortraitAccent;
  detail: DictationGamePortraitDetail;
  palette: DictationGamePortraitPalette;
};

export const DICTATION_GAME_PORTRAIT_FALLBACK: DictationGamePortraitKey =
  'tieu-yeu';

export const DICTATION_GAME_PORTRAITS: Record<
  DictationGamePortraitKey,
  DictationGamePortraitSpec
> = {
  'te-thien': {
    key: 'te-thien',
    name: 'Tề Thiên',
    family: 'monkey',
    accent: 'staff',
    detail: 'headband',
    palette: {
      face: 'var(--secondary)',
      robe: 'var(--secondary)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'hon-the-ma-vuong': {
    key: 'hon-the-ma-vuong',
    name: 'Hỗn Thế Ma Vương',
    family: 'demon',
    accent: 'none',
    detail: 'crown',
    palette: {
      face: 'var(--chart-5)',
      robe: 'var(--foreground)',
      accent: 'var(--primary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'hac-phong-quai': {
    key: 'hac-phong-quai',
    name: 'Hắc Phong Quái',
    family: 'demon',
    accent: 'wind',
    detail: 'none',
    palette: {
      face: 'var(--muted-foreground)',
      robe: 'var(--foreground)',
      accent: 'var(--accent)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'tru-bat-giai': {
    key: 'tru-bat-giai',
    name: 'Trư Bát Giới',
    family: 'pig',
    accent: 'rake',
    detail: 'none',
    palette: {
      face: 'var(--secondary)',
      robe: 'var(--chart-4)',
      accent: 'var(--primary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'sa-tang': {
    key: 'sa-tang',
    name: 'Sa Tăng',
    family: 'monk',
    accent: 'spade',
    detail: 'beard',
    palette: {
      face: 'var(--chart-3)',
      robe: 'var(--chart-4)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'nguu-ma-vuong': {
    key: 'nguu-ma-vuong',
    name: 'Ngưu Ma Vương',
    family: 'bull',
    accent: 'none',
    detail: 'ring',
    palette: {
      face: 'var(--foreground)',
      robe: 'var(--chart-1)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'thiet-phien-cong-chua': {
    key: 'thiet-phien-cong-chua',
    name: 'Thiết Phiến Công Chúa',
    family: 'princess',
    accent: 'fan',
    detail: 'crown',
    palette: {
      face: 'var(--chart-3)',
      robe: 'var(--chart-5)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'bach-cot-tinh': {
    key: 'bach-cot-tinh',
    name: 'Bạch Cốt Tinh',
    family: 'skeleton',
    accent: 'bones',
    detail: 'bone-pins',
    palette: {
      face: 'var(--background)',
      robe: 'var(--foreground)',
      accent: 'var(--muted-foreground)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'hoang-mi-quai': {
    key: 'hoang-mi-quai',
    name: 'Hoàng Mi Quái',
    family: 'demon',
    accent: 'sack',
    detail: 'yellow-brow',
    palette: {
      face: 'var(--secondary)',
      robe: 'var(--secondary)',
      accent: 'var(--foreground)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'luc-nhi-mi-hau': {
    key: 'luc-nhi-mi-hau',
    name: 'Lục Nhĩ Mi Hầu',
    family: 'monkey',
    accent: 'mirror-staff',
    detail: 'mirror',
    palette: {
      face: 'var(--muted-foreground)',
      robe: 'var(--foreground)',
      accent: 'var(--primary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'kim-giac-ngan-giac': {
    key: 'kim-giac-ngan-giac',
    name: 'Kim Giác & Ngân Giác',
    family: 'twins',
    accent: 'gourd',
    detail: 'horns',
    palette: {
      face: 'var(--chart-2)',
      robe: 'var(--foreground)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'bo-cap-tinh': {
    key: 'bo-cap-tinh',
    name: 'Bò Cạp Tinh',
    family: 'scorpion',
    accent: 'envelope',
    detail: 'pincers',
    palette: {
      face: 'var(--chart-2)',
      robe: 'var(--chart-5)',
      accent: 'var(--chart-5)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'hong-hai-nhi': {
    key: 'hong-hai-nhi',
    name: 'Hồng Hài Nhi',
    family: 'child',
    accent: 'spear',
    detail: 'question',
    palette: {
      face: 'var(--secondary)',
      robe: 'var(--chart-1)',
      accent: 'var(--primary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'thanh-nguu-tinh': {
    key: 'thanh-nguu-tinh',
    name: 'Thanh Ngưu Tinh',
    family: 'bull',
    accent: 'bangle',
    detail: 'none',
    palette: {
      face: 'var(--chart-3)',
      robe: 'var(--chart-4)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'nhen-tinh': {
    key: 'nhen-tinh',
    name: 'Nhện Tinh',
    family: 'spider',
    accent: 'phone',
    detail: 'web',
    palette: {
      face: 'var(--chart-2)',
      robe: 'var(--chart-5)',
      accent: 'var(--chart-5)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'thanh-su': {
    key: 'thanh-su',
    name: 'Thanh Sư',
    family: 'lion',
    accent: 'none',
    detail: 'crown',
    palette: {
      face: 'var(--secondary)',
      robe: 'var(--chart-3)',
      accent: 'var(--primary)',
      hair: 'var(--chart-3)',
      backdrop: 'var(--background)',
    },
  },
  'ngoc-tho': {
    key: 'ngoc-tho',
    name: 'Ngọc Thố',
    family: 'rabbit',
    accent: 'pestle',
    detail: 'moon',
    palette: {
      face: 'var(--background)',
      robe: 'var(--chart-4)',
      accent: 'var(--chart-5)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'hoang-bao-quai': {
    key: 'hoang-bao-quai',
    name: 'Hoàng Bào Quái',
    family: 'demon',
    accent: 'keys',
    detail: 'shades',
    palette: {
      face: 'var(--chart-3)',
      robe: 'var(--secondary)',
      accent: 'var(--primary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'rua-trang': {
    key: 'rua-trang',
    name: 'Rùa Trắng',
    family: 'turtle',
    accent: 'shell',
    detail: 'glasses',
    palette: {
      face: 'var(--chart-4)',
      robe: 'var(--muted)',
      accent: 'var(--background)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'hoang-phong-quai': {
    key: 'hoang-phong-quai',
    name: 'Hoàng Phong Quái',
    family: 'weasel',
    accent: 'far-phone',
    detail: 'readers',
    palette: {
      face: 'var(--chart-2)',
      robe: 'var(--chart-3)',
      accent: 'var(--accent)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'bach-nhan-ma-quan': {
    key: 'bach-nhan-ma-quan',
    name: 'Bách Nhãn Ma Quân',
    family: 'centipede',
    accent: 'phone',
    detail: 'eyes',
    palette: {
      face: 'var(--chart-1)',
      robe: 'var(--chart-4)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'tam-tien-xa-tri': {
    key: 'tam-tien-xa-tri',
    name: 'Tam Tiên Xa Trì',
    family: 'cat',
    accent: 'umbrella',
    detail: 'topknot',
    palette: {
      face: 'var(--secondary)',
      robe: 'var(--chart-4)',
      accent: 'var(--primary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'kim-tien-bao': {
    key: 'kim-tien-bao',
    name: 'Kim Tiền Báo',
    family: 'cat',
    accent: 'banknote',
    detail: 'coins',
    palette: {
      face: 'var(--chart-2)',
      robe: 'var(--chart-5)',
      accent: 'var(--chart-4)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'bach-loc-tinh': {
    key: 'bach-loc-tinh',
    name: 'Bạch Lộc Tinh',
    family: 'deer',
    accent: 'gift',
    detail: 'official-hat',
    palette: {
      face: 'var(--background)',
      robe: 'var(--chart-5)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'te-giac-tinh': {
    key: 'te-giac-tinh',
    name: 'Tê Giác Tinh',
    family: 'rhino',
    accent: 'flag',
    detail: 'scarf',
    palette: {
      face: 'var(--muted-foreground)',
      robe: 'var(--chart-3)',
      accent: 'var(--primary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'cuu-dau-trung': {
    key: 'cuu-dau-trung',
    name: 'Cửu Đầu Trùng',
    family: 'bird',
    accent: 'none',
    detail: 'boutonniere',
    palette: {
      face: 'var(--chart-3)',
      robe: 'var(--foreground)',
      accent: 'var(--primary)',
      hair: 'var(--secondary)',
      backdrop: 'var(--background)',
    },
  },
  'bach-tuong': {
    key: 'bach-tuong',
    name: 'Bạch Tượng',
    family: 'elephant',
    accent: 'candy',
    detail: 'none',
    palette: {
      face: 'var(--background)',
      robe: 'var(--chart-3)',
      accent: 'var(--chart-1)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'moc-tien-tu-lao': {
    key: 'moc-tien-tu-lao',
    name: 'Mộc Tiên Tứ Lão',
    family: 'pine',
    accent: 'teacup',
    detail: 'bark',
    palette: {
      face: 'var(--chart-2)',
      robe: 'var(--chart-4)',
      accent: 'var(--chart-3)',
      hair: 'var(--chart-4)',
      backdrop: 'var(--background)',
    },
  },
  'duong-tang': {
    key: 'duong-tang',
    name: 'Đường Tăng',
    family: 'monk',
    accent: 'beads',
    detail: 'crown-monk',
    palette: {
      face: 'var(--chart-2)',
      robe: 'var(--primary)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'bach-long-ma': {
    key: 'bach-long-ma',
    name: 'Bạch Long Mã',
    family: 'horse',
    accent: 'none',
    detail: 'bridle',
    palette: {
      face: 'var(--background)',
      robe: 'var(--accent)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'tieu-yeu-ca-phe': {
    key: 'tieu-yeu-ca-phe',
    name: 'Tiểu Yêu Cà Phê',
    family: 'imp',
    accent: 'cup',
    detail: 'coffee',
    palette: {
      face: 'var(--chart-1)',
      robe: 'var(--chart-4)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'tieu-yeu-deadline': {
    key: 'tieu-yeu-deadline',
    name: 'Tiểu Yêu Hạn Chót',
    family: 'imp',
    accent: 'hourglass',
    detail: 'clock',
    palette: {
      face: 'var(--chart-3)',
      robe: 'var(--chart-5)',
      accent: 'var(--primary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'tieu-yeu-thong-bao': {
    key: 'tieu-yeu-thong-bao',
    name: 'Tiểu Yêu Thông Báo',
    family: 'imp',
    accent: 'bell',
    detail: 'bell',
    palette: {
      face: 'var(--chart-5)',
      robe: 'var(--chart-3)',
      accent: 'var(--secondary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
  'tieu-yeu': {
    key: 'tieu-yeu',
    name: 'Tiểu yêu',
    family: 'imp',
    accent: 'none',
    detail: 'none',
    palette: {
      face: 'var(--muted-foreground)',
      robe: 'var(--muted)',
      accent: 'var(--primary)',
      hair: 'var(--foreground)',
      backdrop: 'var(--background)',
    },
  },
};

/**
 * Entity ids are prefixed (`boss-`, `companion-`, `minion-`). Stripping the
 * prefix keeps Trư Bát Giới and Sa Tăng on the same portrait before and after
 * they join, and makes a new journey entry a data change only.
 */
export function dictationGamePortraitKeyForEntityId(
  entityId: string,
): DictationGamePortraitKey {
  const key = entityId.replace(/^(boss|companion|minion)-/, '');
  return (DICTATION_GAME_PORTRAIT_KEYS as readonly string[]).includes(key)
    ? (key as DictationGamePortraitKey)
    : DICTATION_GAME_PORTRAIT_FALLBACK;
}
