// Read a NumPy .npz archive (a zip of .npy arrays): the voice packs of the Kitten TTS 2 repositories.

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** One .npy file -> {shape, data}. Little-endian floats only. */
export function readNpy(bytes) {
  if (bytes[0] !== 0x93 || String.fromCharCode(...bytes.subarray(1, 6)) !== 'NUMPY') throw new Error('not a .npy file');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const major = bytes[6];
  const headLen = major === 1 ? view.getUint16(8, true) : view.getUint32(8, true);
  const start = major === 1 ? 10 : 12;
  const header = new TextDecoder().decode(bytes.subarray(start, start + headLen));
  const descr = /'descr':\s*'([^']+)'/.exec(header)?.[1];
  const shape = (/'shape':\s*\(([^)]*)\)/.exec(header)?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean).map(Number);
  if (/'fortran_order':\s*True/.test(header)) throw new Error('.npy: Fortran order is not supported');
  const kinds = { '<f4': [4, 'getFloat32'], '<f8': [8, 'getFloat64'], '|f4': [4, 'getFloat32'] };
  const kind = kinds[descr];
  if (!kind) throw new Error(`.npy: dtype ${descr} is not supported`);
  const [width, getter] = kind;
  const count = shape.reduce((a, b) => a * b, 1);
  const data = new Float32Array(count);
  const base = start + headLen;
  for (let i = 0; i < count; i++) data[i] = view[getter](base + i * width, true);
  return { shape, data };
}

/**
 * @param {ArrayBuffer|Uint8Array} buffer
 * @returns {Promise<Record<string, {shape: number[], data: Float32Array}>>} arrays by name, without ".npy"
 */
export async function readNpz(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // the end-of-central-directory record is at the very end, before an optional comment
  let eocd = bytes.length - 22;
  while (eocd >= 0 && view.getUint32(eocd, true) !== 0x06054b50) eocd -= 1;
  if (eocd < 0) throw new Error('not a zip archive');
  const entries = view.getUint16(eocd + 10, true);
  let at = view.getUint32(eocd + 16, true);
  const out = {};
  for (let n = 0; n < entries; n++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('zip: bad central directory');
    const method = view.getUint16(at + 10, true);
    const compressed = view.getUint32(at + 20, true);
    const nameLen = view.getUint16(at + 28, true);
    const extraLen = view.getUint16(at + 30, true);
    const commentLen = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + extraLen + commentLen;
    // the local header repeats the name and has its own extra field
    const dataStart = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    let body = bytes.subarray(dataStart, dataStart + compressed);
    if (method === 8) body = await inflateRaw(body);
    else if (method !== 0) throw new Error(`zip: compression method ${method} is not supported`);
    out[name.replace(/\.npy$/, '')] = readNpy(body);
  }
  return out;
}
