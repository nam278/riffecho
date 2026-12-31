// Read a .safetensors file: an 8-byte little-endian header length, a JSON header, then the tensors.

const DTYPES = { F32: [4, 'getFloat32'], F64: [8, 'getFloat64'] };

/**
 * @param {ArrayBuffer|Uint8Array} buffer
 * @returns {Record<string, {shape: number[], data: Float32Array}>}
 */
export function readSafetensors(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headLen = Number(view.getBigUint64(0, true));
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + headLen)));
  const base = 8 + headLen;
  const out = {};
  for (const [name, info] of Object.entries(header)) {
    if (name === '__metadata__') continue;
    const kind = DTYPES[info.dtype];
    if (!kind) throw new Error(`safetensors: dtype ${info.dtype} of ${name} is not supported`);
    const [width, getter] = kind;
    const [start, end] = info.data_offsets;
    const n = (end - start) / width;
    const data = new Float32Array(n);
    for (let i = 0; i < n; i++) data[i] = view[getter](base + start + i * width, true);
    out[name] = { shape: info.shape, data };
  }
  return out;
}
