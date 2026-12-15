# WebOS Narrator

Write a script, pick Bella or Bruno, then read it aloud or export it as a recording. KittenTTS 0.8 Micro runs on the device. The model, voices, English pronunciation data, ONNX runtime, and MP3 encoder are included. The same implementation runs as a standalone offline app and as a native window in the KSU WebOS desktop.

Open **Audio Tools → Narrator** on [ksu.codes](https://ksu.codes). [Live browser review and screenshots](docs/live-review/README.md).

![Narrator with a manuscript and its rendered recording on the WebOS desktop](docs/live-review/desktop.png)

## Narrator in WebOS

Open Narrator with the keyboard and start typing in **Manuscript**. On a touch screen, tap the manuscript to bring up the keyboard. Use **Save script to Files** for an editable copy. Choose **Render audio**, then **Save audio to Files** for a recording. Reopen the script when you want to change the words.

| Chromium renderer and layout | Hosted guest checks |
| --- | --- |
| NVIDIA RTX PRO 6000, 1366 px desktop | Keyboard launch focused the manuscript. Minimize, restore, resize, maximize and side-by-side Files passed. |
| SwiftShader software, 390 px emulated phone | Full-width editor opened without focusing a text field. Script import, recovery, WAV and MP3 export passed. |

Verified on [ksu.codes](https://ksu.codes) with viewer `30ba80bff412e2534ba27bbacbb2f3a7ff87028889efce2f2e8c832b20286640` and application bundle `ba6fc66d16b824560aa49d330d268032a187c08545bbeb85ae963ac4335557ec`.

Both guest cases saved and reopened the exact script, preserved the draft after
invalid import, and exported non-silent 24 kHz mono WAV and MP3 recordings. The
downloaded MP3 decoded successfully on both renderers. **Stop** interrupted
Read aloud and the editor was ready for another render. The offline
edition verified all 23 cached assets, restored its draft after a reload with
networking disabled and generated another WAV.

Signed-in desktop cases on both renderers saved a script and WAV to Files,
then reopened the exact script from the picker and Files after a fresh sign-in.
WAV and MP3 work with software rendering. Physical touch was outside these checks.

## Run locally

From the extracted repository, run `npm start` with Node.js 20 or newer. Open <http://127.0.0.1:8080/>. The server uses only Node built-ins and can start on a disconnected machine. An alternative is `python3 -m http.server 8080 --bind 127.0.0.1` from this directory.

Open the app in a current Chromium browser and wait for **Available offline on this device**. At that point you can stop the server, disconnect, close the tab, and reopen the same address to synthesize new text. Keep the address, port and browser profile consistent. Clearing site data removes the installation and local draft. For an installation on another device, serve this folder over HTTPS.

Listen to `examples/bella.wav` and `examples/bruno.mp3` to hear the two voices read the same short script. Import `examples/station.narration` to reproduce it. The UI exposes the published Bella female and Bruno male presets, speaking American English.

## Scripts and recordings

- **Read aloud** begins playback as passages become available. **Render audio** produces a recording silently. **Stop** cancels the current work.
- WAV exports mono, 16-bit PCM at 24 kHz. MP3 exports mono at 24 kHz and 96 kbps. A chapter can render in one job. A separate recording per chapter makes an audiobook easy to edit and resume.
- `.narration` keeps title, manuscript, voice and speed together. A `.txt` import takes its title from the filename. The standalone app remembers its current draft in this browser. **Save script** and **Download audio** produce portable files.
- Inside WebOS, **Open** and **Save script to Files** use the signed-in account. Opening a `.narration` document from Files restores its voice and speed. Updates use the revision that was opened. Audio exports to Files are new files. **Download script** and **Download audio** also work without a Files connection once the view and runtime are available.
- Opening Narrator in WebOS prepares its standalone edition in the background. When the header says **Offline edition**, open and bookmark that link to use Narrator with the desktop server unavailable. Transfer a manuscript explicitly by downloading and importing it. The desktop owns its sign-in and the standalone editor owns its local draft.

## Use from another WebOS application

Weather, a news reader, or WordCraft can call the following from a mounted WebOS application after the supplied integration is applied. The host loads the same versioned module that powers the Narrator window. Consumers in the same desktop page share a lazily loaded speech worker.

```js
const speech = await host.tools.loadNarrator();
const forecast = 'In Marietta, expect a high of seventy-two degrees Fahrenheit. Winds will be out of the northwest at eight miles per hour.';
const { blob, duration } = await speech.renderAudio(forecast, {
  voice: 'bruno', speed: 1, format: 'mp3', signal: host.signal
});
```

For progressive playback, `speech.narrate(text, options)` is an async generator. Each chunk carries `text`, mono float `samples`, `sampleRate` and `pauseBefore` in seconds. The same exports are available from `app.mjs` outside WebOS. Voice IDs are `bella` and `bruno`. Speed ranges from 0.5 to 2. For forecast feeds, pass units and place names as you intend them to be spoken.

## Verify or modify

```sh
npm run verify
npm test
```

Verification checks all vendored bytes against `inputs.lock.json` and checks the generated deployment and offline inventories. After intentionally editing app or runtime assets run `npm run inventory`, then verify again. For the full browser check, use Python with Playwright and a locally installed Chromium. Optional developer test tooling is separate from the runtime.

```sh
python3 tests/offline_browser.py --chromium /path/to/chromium
```

The browser test stops its local server, reopens the app in a fresh offline tab, generates and decodes speech from each voice, and exercises stop, retry, draft recovery and file downloads. Pass `--artifacts /tmp/narrator-check` to keep the resulting audio and screenshot. Add `--chapter` to render eleven repetitions of the short story in `examples/last-train.txt` and verify the complete MP3 by decoding it while offline.

The model files in `runtime/model/` are an ONNX inference export and the published voices. Pronunciation data can be inspected in `runtime/english/`. Training a new speaker requires a separate training workflow and a compatible export. Vendored inputs and license texts are documented in [THIRD_PARTY.md](THIRD_PARTY.md). WebOS integration instructions are in [CODEX-START.md](CODEX-START.md).
