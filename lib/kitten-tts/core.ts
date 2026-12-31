/**
 * Kitten TTS 2 Nano — optional on-device English text-to-speech (2027-01-01).
 *
 * Pure contracts shared by the extension and the mobile app: the pinned
 * Apache-2.0 model files, the model download/status snapshot, and the
 * user-facing error copy. No DOM, Chrome, React or storage dependency;
 * Vitest covers this without a browser.
 *
 * The runtime (kitten-tts-2-browser + ONNX Runtime Web + G2P data) ships
 * with each app; only the seven model-repository files (~29 MB) are
 * downloaded once from a pinned Hugging Face revision, verified by exact
 * byte length + SHA-256, stored in IndexedDB only (no audio/text/output is
 * persisted), and removed by the Settings button.
 *
 * Source: https://github.com/ajemphilip/kitten-tts-2-browser (Apache-2.0,
 * v0.1.0). Models/voices/G2P: https://huggingface.co/KittenML/kitten-tts-2-nano
 * (Apache-2.0, revision 0843ae614780b04e4260c91b601e374c4b81250d). ONNX
 * Runtime Web 1.31.1 (MIT) runs WebAssembly only, one thread, no WebGPU or
 * cross-origin isolation.
 */

export const KITTEN_TTS_MODEL_ID = 'kitten-tts-2-nano-en';
export const KITTEN_TTS_MODEL_REVISION =
  '0843ae614780b04e4260c91b601e374c4b81250d';
export const KITTEN_TTS_MODEL_REPO =
  'https://huggingface.co/KittenML/kitten-tts-2-nano';
export const KITTEN_TTS_DOWNLOAD_ORIGIN = 'https://huggingface.co';
export const KITTEN_TTS_LIBRARY_VERSION = '0.1.0';
export const KITTEN_TTS_SAMPLE_RATE = 24_000;
export const KITTEN_TTS_DEFAULT_VOICE = 'Eleanor';
export const KITTEN_TTS_MODEL_LABEL = 'Kitten TTS 2 Nano';
export const KITTEN_TTS_MODEL_SIZE_LABEL = '~29 MB';
export const KITTEN_TTS_LICENSE_LINE =
  'Kitten TTS 2 Nano (Apache 2.0) · ONNX Runtime (MIT)';

export const KITTEN_TTS_VOICES = [
  'Eleanor',
  'Martha',
  'Serena',
  'Iris',
  'Grace',
  'Edith',
  'Otis',
  'Vincent',
  'Max',
  'Danny',
] as const;

export type KittenTtsVoice = (typeof KITTEN_TTS_VOICES)[number];

const KITTEN_TTS_VOICE_SET: ReadonlySet<string> = new Set(KITTEN_TTS_VOICES);

/** Stored voice -> a documented Kitten voice; empty/unknown uses Eleanor. */
export function resolveKittenTtsVoice(
  value: string | null | undefined,
): KittenTtsVoice {
  const voice = typeof value === 'string' ? value.trim() : '';
  return KITTEN_TTS_VOICE_SET.has(voice)
    ? (voice as KittenTtsVoice)
    : KITTEN_TTS_DEFAULT_VOICE;
}

/** The ONNX graph file name inside the pinned model repository. */
export const KITTEN_TTS_ONNX_FILE = 'kitten_tts_2_nano_en.onnx';

export type KittenTtsFileSpec = {
  /** Path relative to the pinned model repository root. */
  path: string;
  url: string;
  /** Exact byte length; checked against Content-Length when present. */
  bytes: number;
  /** SHA-256 of the file, lowercase hex. */
  sha256: string;
};

const modelUrl = (path: string) =>
  `${KITTEN_TTS_MODEL_REPO}/resolve/${KITTEN_TTS_MODEL_REVISION}/${path}`;

/**
 * Everything `KittenTTS2.load` fetches from the model repository. The
 * runtime's own `data/` folder, the ONNX Runtime WASM files and the vendor
 * JavaScript are bundled with the app instead, so this is the only model
 * download and its bytes live in IndexedDB until removed.
 */
export const KITTEN_TTS_FILES: readonly KittenTtsFileSpec[] = [
  {
    path: 'config.json',
    url: modelUrl('config.json'),
    bytes: 21_108,
    sha256: '165db76ea801f743b41ab922bdb50d0fcd40ea2b03db1dd0c9c3ce240cf73db7',
  },
  {
    path: KITTEN_TTS_ONNX_FILE,
    url: modelUrl(KITTEN_TTS_ONNX_FILE),
    bytes: 17_364_795,
    sha256: '3a63a18b3f5cb1dbd99d7f53cb60fdb995e23a21e98d21f9f32d378668dab98e',
  },
  {
    path: 'voices_en.npz',
    url: modelUrl('voices_en.npz'),
    bytes: 5_224_846,
    sha256: '8dd673489b0130f23dd32d8c8b7cd49cf454cad029eaa6f0cd8c0f386c374e3e',
  },
  {
    path: 'vocab.json',
    url: modelUrl('vocab.json'),
    bytes: 1_313,
    sha256: 'f96ba7baac25095152c28d9d23bca33685cd7411aad802f9fb1c9a3d2b06d046',
  },
  {
    path: 'g2p/cmu_misaki_us.json',
    url: modelUrl('g2p/cmu_misaki_us.json'),
    bytes: 3_418_388,
    sha256: 'ae564e1a76df3501058a5ec99d135d016759c9475042fb6c3811374daee1ef04',
  },
  {
    path: 'g2p/g2p_bart_en_us/config.json',
    url: modelUrl('g2p/g2p_bart_en_us/config.json'),
    bytes: 1_257,
    sha256: '8deb3537fb29c63cd9f20d75515ae06e4c92f1b6db0703a2d45bca95b33a53a4',
  },
  {
    path: 'g2p/g2p_bart_en_us/model.safetensors',
    url: modelUrl('g2p/g2p_bart_en_us/model.safetensors'),
    bytes: 3_011_692,
    sha256: 'dc4a02e62d4fcb4bb4097ecf00db89b8e1a12a549a52ab6adfbba220b80a55c5',
  },
] as const;

export const KITTEN_TTS_DOWNLOAD_BYTES = KITTEN_TTS_FILES.reduce(
  (sum, file) => sum + file.bytes,
  0,
);

/** Relative path -> file bytes; sparse/missing paths are simply absent. */
export type KittenTtsModelFiles = ReadonlyMap<string, ArrayBuffer>;

export type KittenTtsModelStatus =
  | 'checking'
  | 'missing'
  | 'downloading'
  | 'ready'
  | 'error';

export type KittenTtsModelSnapshot = {
  status: KittenTtsModelStatus;
  /** 0..1 while downloading (or 1 when ready); 0 otherwise. */
  progress: number;
  error: string | null;
};

export const INITIAL_KITTEN_TTS_MODEL_SNAPSHOT: KittenTtsModelSnapshot = {
  status: 'checking',
  progress: 0,
  error: null,
};

export type KittenTtsModelErrorKind =
  | 'network'
  | 'checksum'
  | 'storage'
  | 'unsupported'
  | 'cancelled';

export class KittenTtsModelError extends Error {
  readonly kind: KittenTtsModelErrorKind;

  constructor(kind: KittenTtsModelErrorKind, message: string = kind) {
    super(message);
    this.name = 'KittenTtsModelError';
    this.kind = kind;
  }
}

export function kittenTtsModelErrorCopy(
  kind: KittenTtsModelErrorKind,
): string {
  switch (kind) {
    case 'checksum':
      return 'Model Kitten tải về không khớp kiểm tra — thử tải lại.';
    case 'storage':
      return 'Không lưu được model Kitten trên thiết bị (có thể thiếu dung lượng).';
    case 'unsupported':
      return 'Thiết bị này chưa hỗ trợ lưu model Kitten.';
    case 'cancelled':
      return 'Đã huỷ tải model Kitten.';
    default:
      return 'Không tải được model Kitten. Kiểm tra mạng rồi thử lại.';
  }
}

/** Engine failure copy (the card already had a model then failed to speak). */
export const KITTEN_TTS_ERROR_FAILED =
  'Kitten TTS gặp lỗi — đang đọc bằng giọng hệ thống.';
export const KITTEN_TTS_ERROR_MODEL_MISSING =
  'Model Kitten TTS chưa có — mở Cài đặt → Luyện tập để tải.';
