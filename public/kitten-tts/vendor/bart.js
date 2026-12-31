// A one-layer BART (encoder and decoder), run in plain JavaScript with greedy decoding.
//
// Kitten TTS 2 guesses the pronunciation of words no dictionary has with a 0.75 M-parameter character-level
// BART (PeterReid/graphemes_to_phonemes_en_us, Apache-2.0), shipped in the model repository as
// g2p/g2p_bart_en_us/model.safetensors. The Python package runs it with transformers' generate(); the model
// is small enough that the same arithmetic fits in this file, so the browser needs no second runtime for it.
// The layout follows transformers' BartModel: learned positions with an offset of 2, layer norm after each
// residual, one attention head, GELU.

const POSITION_OFFSET = 2;

/** erf(x), to about 1e-15: the Taylor series near zero, a continued fraction for erfc further out. */
function erf(x) {
  const a = Math.abs(x);
  if (a >= 6) return Math.sign(x);
  if (a < 2.5) {
    let sum = a;
    let term = a;
    for (let n = 1; n < 80; n++) {
      term *= -a * a / n;
      const add = term / (2 * n + 1);
      sum += add;
      if (Math.abs(add) < 1e-17 * Math.abs(sum)) break;
    }
    return Math.sign(x) * (2 / Math.sqrt(Math.PI)) * sum;
  }
  let f = 0;
  for (let k = 60; k >= 1; k--) f = (k / 2) / (a + f);
  const erfc = Math.exp(-a * a) / (Math.sqrt(Math.PI) * (a + f));
  return Math.sign(x) * (1 - erfc);
}

const gelu = (x) => 0.5 * x * (1 + erf(x / Math.SQRT2));

export class TinyBart {
  /**
   * @param {Record<string, {shape: number[], data: Float32Array}>} tensors  from readSafetensors
   * @param {object} config  the model's config.json
   */
  constructor(tensors, config) {
    if (config.encoder_layers !== 1 || config.decoder_layers !== 1
        || config.encoder_attention_heads !== 1 || config.decoder_attention_heads !== 1) {
      throw new Error('TinyBart: only one layer and one attention head are supported');
    }
    this.t = tensors;
    this.d = config.d_model;
    this.vocab = config.vocab_size;
    this.start = config.decoder_start_token_id;
    this.eos = config.eos_token_id;
    this.maxPositions = config.max_position_embeddings;
    this.scaleEmbedding = config.scale_embedding ? Math.sqrt(config.d_model) : 1;
    this.scale = 1 / Math.sqrt(config.d_model);
  }

  _linear(name, x) {
    const W = this.t[`${name}.weight`].data;
    const b = this.t[`${name}.bias`].data;
    const nO = b.length;
    const nI = x.length;
    const y = new Float64Array(nO);
    for (let o = 0; o < nO; o++) {
      let acc = b[o];
      const row = o * nI;
      for (let i = 0; i < nI; i++) acc += W[row + i] * x[i];
      y[o] = acc;
    }
    return y;
  }

  _norm(name, x) {
    const g = this.t[`${name}.weight`].data;
    const b = this.t[`${name}.bias`].data;
    const n = x.length;
    let mean = 0;
    for (let i = 0; i < n; i++) mean += x[i];
    mean /= n;
    let variance = 0;
    for (let i = 0; i < n; i++) variance += (x[i] - mean) ** 2;
    const scale = 1 / Math.sqrt(variance / n + 1e-5);
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) y[i] = (x[i] - mean) * scale * g[i] + b[i];
    return y;
  }

  _embed(side, id, position) {
    const E = this.t['model.shared.weight'].data;
    const P = this.t[`model.${side}.embed_positions.weight`].data;
    const d = this.d;
    const x = new Float64Array(d);
    const e0 = id * d;
    const p0 = (position + POSITION_OFFSET) * d;
    for (let i = 0; i < d; i++) x[i] = E[e0 + i] * this.scaleEmbedding + P[p0 + i];
    return this._norm(`model.${side}.layernorm_embedding`, x);
  }

  /** One query against lists of keys and values: softmax(q.k) weighted sum of the values. */
  _attend(q, keys, values) {
    const d = this.d;
    const scores = keys.map((k) => {
      let s = 0;
      for (let i = 0; i < d; i++) s += q[i] * k[i];
      return s * this.scale;
    });
    const top = Math.max(...scores);
    let total = 0;
    const w = scores.map((s) => {
      const e = Math.exp(s - top);
      total += e;
      return e;
    });
    const out = new Float64Array(d);
    for (let j = 0; j < values.length; j++) {
      const wj = w[j] / total;
      const v = values[j];
      for (let i = 0; i < d; i++) out[i] += wj * v[i];
    }
    return out;
  }

  _feedForward(prefix, x) {
    const h = this._linear(`${prefix}.fc1`, x);
    for (let i = 0; i < h.length; i++) h[i] = gelu(h[i]);
    return this._linear(`${prefix}.fc2`, h);
  }

  _add(a, b) {
    const y = new Float64Array(a.length);
    for (let i = 0; i < a.length; i++) y[i] = a[i] + b[i];
    return y;
  }

  _encode(ids) {
    const L = 'model.encoder.layers.0';
    const xs = ids.map((id, pos) => this._embed('encoder', id, pos));
    const keys = xs.map((x) => this._linear(`${L}.self_attn.k_proj`, x));
    const values = xs.map((x) => this._linear(`${L}.self_attn.v_proj`, x));
    return xs.map((x) => {
      const a = this._linear(`${L}.self_attn.out_proj`, this._attend(this._linear(`${L}.self_attn.q_proj`, x), keys, values));
      const h = this._norm(`${L}.self_attn_layer_norm`, this._add(x, a));
      return this._norm(`${L}.final_layer_norm`, this._add(h, this._feedForward(L, h)));
    });
  }

  /**
   * Greedy decoding, as transformers' generate(num_beams=1, do_sample=False, max_length=maxLength) with the
   * model's forced end token.
   * @param {number[]} inputIds  with the start and end tokens
   * @returns {number[]} the generated ids, starting with the decoder start token
   */
  generate(inputIds, maxLength = this.maxPositions) {
    const L = 'model.decoder.layers.0';
    const memory = this._encode(inputIds);
    const memKeys = memory.map((m) => this._linear(`${L}.encoder_attn.k_proj`, m));
    const memValues = memory.map((m) => this._linear(`${L}.encoder_attn.v_proj`, m));
    const E = this.t['model.shared.weight'].data;
    const bias = this.t.final_logits_bias.data;
    const out = [this.start];
    const keys = [];
    const values = [];
    // One decoder layer: what earlier positions contribute depends on their inputs only, so each step
    // computes just the newest position.
    while (out.length < maxLength) {
      const pos = out.length - 1;
      const x = this._embed('decoder', out[pos], pos);
      keys.push(this._linear(`${L}.self_attn.k_proj`, x));
      values.push(this._linear(`${L}.self_attn.v_proj`, x));
      const a = this._linear(`${L}.self_attn.out_proj`, this._attend(this._linear(`${L}.self_attn.q_proj`, x), keys, values));
      let h = this._norm(`${L}.self_attn_layer_norm`, this._add(x, a));
      const c = this._linear(`${L}.encoder_attn.out_proj`, this._attend(this._linear(`${L}.encoder_attn.q_proj`, h), memKeys, memValues));
      h = this._norm(`${L}.encoder_attn_layer_norm`, this._add(h, c));
      h = this._norm(`${L}.final_layer_norm`, this._add(h, this._feedForward(L, h)));
      let next = this.eos;
      if (out.length < maxLength - 1) {          // the last place is forced to be the end token
        let best = -Infinity;
        for (let v = 0; v < this.vocab; v++) {
          let acc = bias[v];
          const row = v * this.d;
          for (let i = 0; i < this.d; i++) acc += E[row + i] * h[i];
          if (acc > best) {
            best = acc;
            next = v;
          }
        }
      }
      out.push(next);
      if (next === this.eos) break;
    }
    return out;
  }
}
