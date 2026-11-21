# Included software and data

| Component | Origin | Distributed form |
| --- | --- | --- |
| KittenTTS 0.8 Micro | [Published model and voice pack](https://huggingface.co/KittenML/kitten-tts-micro-0.8/tree/1ccf72b2c2048fd17efac7de2fab32d10e225084) | Original Apache-2.0 ONNX, voice embeddings and model configuration. The official pack contains eight presets. Narrator exposes Bella and Bruno. |
| KittenTTS Web | [Source revision c846fe9](https://github.com/KittenML/KittenTTS-web/tree/c846fe92858f3447f4912226471f5a63983b3f94) | The unmodified browser bundle from examples/html/assets. Includes the CE text-to-phoneme implementation, ONNX Runtime Web glue and pako 2.1.0. |
| ONNX Runtime Web | [npm version 1.26.0](https://www.npmjs.com/package/onnxruntime-web/v/1.26.0) | Original SIMD WASM and matching JavaScript module. Both were compared byte-for-byte with the published npm tarball after verifying its npm integrity digest. |
| English pronunciation rules and lexicon | [eSpeak NG source at 59eb199](https://github.com/espeak-ng/espeak-ng/tree/59eb19938f12e30881c81d86ce4a7de25414c9f4/dictsource) | Original editable en_rules and en_list, including their GPL-3.0-or-later headers. |
| MP3 encoder | [wasm-media-encoders 0.7.0](https://github.com/arseneyr/wasm-media-encoders/tree/4a45333baadbab312d1cc0911151dfad23157c51) | Browser ES module generated from the published package's ESNext entry, retaining the createEncoder export. The original replaceable MP3 WASM file is served alongside it. The package is MIT. The LAME library has its own terms. |
| LAME | [Encoder's pinned LAME fork](https://github.com/arseneyr/lame/tree/98db548e8e851defbba3184125ce10725355c332) | Corresponding editable LAME sources, encoder wrapper sources, Makefile and notices accompany this distribution. |

License texts are in `runtime/licenses/`. The ONNX Runtime third-party notices come from the official 1.26.0 distribution. `inputs.lock.json` records the bytes shipped for every vendored component.

To rebuild the MP3 module from its published JS, unpack npm's `wasm-media-encoders@0.7.0` tarball, write an ES entry re-exporting only `createEncoder` from `package/dist/esnext/index.mjs`, and run esbuild 0.25.12 with `--bundle --format=esm --minify --outfile=runtime/vendor/mp3.mjs`. Copy the package’s `wasm/mp3.wasm` to `runtime/vendor/mp3.wasm`. To modify the encoder itself, extract `third-party-source/encoder-source.tar.gz`, then extract `third-party-source/lame-source.tar.gz` with one leading component stripped into its `src/wasm/lame/lame-src/`. The upstream Makefile and README describe the WASM build. Replacing the module on this independent checkout requires no signing key. Regenerate the asset inventory and update the input lock based on the verified new inputs.
