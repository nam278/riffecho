# Third-party notices

kitten-tts-2-browser is under the Apache License 2.0 (see `LICENSE`). Most of it is a translation of existing
open-source Python code into JavaScript, and it ships two sets of data files made by others. This page lists
them. The licence texts are in [`licenses/`](licenses).

## Code that was ported (Python to JavaScript)

"Ported" means translated by hand into JavaScript with the behaviour kept. Nothing else was changed on
purpose; the differences that exist are noted in the source files.

| File here | Ported from | Licence |
|---|---|---|
| `src/tts_norm.js` | kittenml 0.9.8, `kittentts2_tiny/frontend/tts_norm.py` | Apache-2.0, KittenML |
| `src/english.js` | kittenml 0.9.8, `kittentts2_tiny/frontend/__init__.py`, `english.py`, `phonemize_v1.py`, `phonemize_v2.py` | Apache-2.0, KittenML |
| `src/index.js` (the synthesis recipe: tokens, style row, trimming, fades) | kittenml 0.9.8, `kittentts2_tiny/model.py` | Apache-2.0, KittenML |
| `src/misaki_en.js` | misaki 0.9.4, `misaki/en.py` | Apache-2.0, hexgrad |
| `src/spacy_en.js` (tokenizer, word shape) | spaCy 3.8, `spacy/tokenizer.pyx`, `spacy/lang/lex_attrs.py` | MIT, Explosion |
| `src/spacy_en.js` (hash embedding, maxout, layer norm, window, row hash) | thinc 8.3, `thinc/layers/*`, `thinc/backends/numpy_ops.pyx` | MIT, Explosion |

`src/spacy_en.js` also contains MurmurHash64A and the 128-bit MurmurHash3 finaliser. MurmurHash was written by
Austin Appleby and placed in the public domain.

## Code written for this project

- `src/num2words.js` writes numbers out in English the way the Python package `num2words` does, because the
  speech models were trained on that wording. It is an independent implementation written against that
  package's outputs. No code of `num2words` (LGPL) was read, copied or translated.
- `src/bart.js` runs a one-layer BART with greedy decoding. It follows the published architecture and the
  tensor names of the Hugging Face `transformers` library's BART (Apache-2.0); no code was copied.
- `src/npz.js`, `src/safetensors.js`, `src/wav.js`: readers and a writer for public file formats.

## Data files in this repository

| File | What it is | Source | Licence |
|---|---|---|---|
| `data/misaki/us_gold.json`, `us_silver.json` | English pronunciation dictionaries | misaki 0.9.4, `misaki/data/`, unchanged | Apache-2.0, hexgrad |
| `data/spacy_en/tokenizer.json` | The English tokenizer's patterns (rewritten in JavaScript regular-expression syntax), special cases, norm tables, symbol ids and tag names | spaCy 3.8.18 and en_core_web_sm 3.8.0, exported by `tools/export_spacy_en.py` | MIT, Explosion |
| `data/spacy_en/tagger.bin` | The parameters of the tok2vec and tagger components, as float32 | en_core_web_sm 3.8.0, exported by `tools/export_spacy_en.py` | MIT, Explosion |

en_core_web_sm lists the data it was trained on in `licenses/en_core_web_sm-SOURCES.txt` (OntoNotes 5, the
ClearNLP conversion, WordNet 3.0).

The reference outputs in `test/fixtures/` were produced by running the Python packages above on sentences
written for this project and on words from the public-domain word lists `/usr/share/dict/words` and
`propernames`.

## Files fetched in the browser, not distributed here

| What | From | Licence |
|---|---|---|
| Kitten TTS 2 Nano, Pico and Mini: ONNX models, voice packs, vocabulary | `huggingface.co/KittenML/kitten-tts-2-nano`, `-pico`, `-mini` | Apache-2.0, KittenML ("the models, voice packs and the bundled G2P files") |
| `g2p/cmu_misaki_us.json`: CMUdict in misaki's alphabet | the same repositories | Apache-2.0 as bundled; CMUdict is Copyright (C) 1993-2015 Carnegie Mellon University, BSD-style |
| `g2p/g2p_bart_en_us`: a small grapheme-to-phoneme model | the same repositories; originally `PeterReid/graphemes_to_phonemes_en_us` | Apache-2.0 |
| onnxruntime-web 1.31.1 | `cdn.jsdelivr.net/npm/onnxruntime-web` | MIT, Microsoft |

The large Kitten TTS 2 model (`KittenML/kitten-tts-2`) is under the Stellon Labs Community License, not
Apache-2.0. This library does not use it.

## Names

"Kitten TTS" and "KittenML" are names of their owners and are used here only to say which models this
library runs.
