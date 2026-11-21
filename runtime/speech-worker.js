/* Classic worker so the unmodified upstream browser bundle can load by URL. */
importScripts('./vendor/kittentts-web.js');

let engine;
async function loadEngine() {
  const asset = (name) => new URL(name, self.location.href);
  async function read(name, asText = false) {
    const response = await fetch(asset(name), { credentials: 'same-origin' });
    if (!response.ok) throw new Error('Cannot load ' + name + ' (HTTP ' + response.status + ').');
    return asText ? response.text() : new Uint8Array(await response.arrayBuffer());
  }
  const [onnxData, voicesData, rulesText, listText] = await Promise.all([
    read('model/kitten_tts_micro_v0_8.onnx'), read('model/voices.npz'),
    read('english/en_rules', true), read('english/en_list', true),
  ]);
  const { KittenTTS, CEPhonemizer, MemoryAssetStorage } = self.KittenTTSWeb;
  return KittenTTS.create({
    model: 'micro',
    modelFiles: { onnxData, voicesData },
    phonemizer: new CEPhonemizer({ rulesText, listText, dialect: 'en-us' }),
    ortWasmPath: {
      wasm: asset('vendor/ort-wasm-simd-threaded.wasm').href,
      mjs: asset('vendor/ort-wasm-simd-threaded.mjs').href,
    },
    ortNumThreads: 1,
    storage: new MemoryAssetStorage(),
    analytics: false,
    fetch() { throw new Error('All Narrator assets must be bundled locally.'); },
  });
}
self.onmessage = async ({ data }) => {
  try {
    engine ??= loadEngine();
    const tts = await engine;
    const audio = await tts.generate(data.text, { voice: data.voice, speed: data.speed });
    if (!audio.samples.length || audio.sampleRate !== 24000) throw new Error('Invalid audio from Micro.');
    self.postMessage({ samples: audio.samples }, [audio.samples.buffer]);
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
