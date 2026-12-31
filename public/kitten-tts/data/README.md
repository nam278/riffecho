# Data

These files are loaded by the library at run time. They are made by others; see `THIRD_PARTY_NOTICES.md`.

| File | Size | Made by |
|---|---|---|
| `misaki/us_gold.json` | 3.0 MB | copied unchanged from misaki 0.9.4 (`misaki/data/us_gold.json`) |
| `misaki/us_silver.json` | 3.1 MB | copied unchanged from misaki 0.9.4 (`misaki/data/us_silver.json`) |
| `spacy_en/tokenizer.json` | 0.2 MB | `python tools/export_spacy_en.py` from spaCy 3.8.18 and en_core_web_sm 3.8.0 |
| `spacy_en/tagger.bin` | 6.3 MB | the same script |

`tagger.bin` starts with the bytes `KT2T`, a 32-bit length and a JSON header that names each tensor with its
shape and offset; the tensors follow as little-endian float32.

The script can also write the weights as float16, which halves the file. With float16, 15 of 331,220 tags in
the test text came out different, so float32 is what is shipped.
