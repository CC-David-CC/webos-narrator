import { narrate, sampleRate } from './speech.mjs';

function waveHeader(frames) {
  const bytes = new ArrayBuffer(44);
  const view = new DataView(bytes);
  const ascii = (position, word) => [...word].forEach((c, i) => view.setUint8(position + i, c.charCodeAt(0)));
  ascii(0, 'RIFF'); view.setUint32(4, 36 + frames * 2, true); ascii(8, 'WAVE');
  ascii(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  ascii(36, 'data'); view.setUint32(40, frames * 2, true);
  return bytes;
}
function pcm16(samples) {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.min(1, Math.max(-1, samples[i]));
    view.setInt16(i * 2, Math.round(s * (s < 0 ? 32768 : 32767)), true);
  }
  return bytes;
}
// The optional callback can apply playback backpressure. Encoded parts stay
// compact; the renderer never concatenates an entire chapter into float PCM.
export async function renderAudio(text, { format = 'wav', onChunk, signal, ...options } = {}) {
  if (!['wav', 'mp3'].includes(format)) throw new RangeError('Choose WAV or MP3.');
  signal?.throwIfAborted();
  let encoder;
  if (format === 'mp3') {
    const [{ createEncoder }, response] = await Promise.all([
      import('./vendor/mp3.mjs'), fetch(new URL('./vendor/mp3.wasm', import.meta.url), { signal }),
    ]);
    if (!response.ok) throw new Error('Cannot load the bundled MP3 encoder.');
    encoder = await createEncoder('audio/mpeg', await response.arrayBuffer());
    encoder.configure({ channels: 1, sampleRate, outputSampleRate: sampleRate, bitrate: 96 });
  }
  const parts = [];
  let frames = 0;
  const append = (samples) => {
    if (!samples.length) return;
    frames += samples.length;
    if (!encoder && frames * 2 > 0xffffffff - 36) throw new RangeError('Export a shorter chapter for WAV.');
    const bytes = encoder ? encoder.encode([samples]).slice() : pcm16(samples);
    if (bytes.length) parts.push(new Blob([bytes]));
  };
  for await (const chunk of narrate(text, { ...options, signal })) {
    append(new Float32Array(Math.round(chunk.pauseBefore * sampleRate)));
    append(chunk.samples);
    await onChunk?.(chunk, frames / sampleRate);
  }
  if (encoder) parts.push(encoder.finalize().slice());
  else parts.unshift(waveHeader(frames));
  return { blob: new Blob(parts, { type: encoder ? 'audio/mpeg' : 'audio/wav' }), duration: frames / sampleRate, format };
}

export function livePlayer(context, signal) {
  let until = 0;
  const interval = (ms) => new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); }
    signal.addEventListener('abort', done, { once: true });
  });
  async function waitFor(lead) {
    while (!signal.aborted && until - context.currentTime > lead) {
      await interval(Math.min(180, (until - context.currentTime - lead) * 1000));
    }
    signal.throwIfAborted();
  }
  return {
    async play(chunk) {
      await waitFor(3);
      const buffer = context.createBuffer(1, chunk.samples.length, chunk.sampleRate);
      buffer.copyToChannel(chunk.samples, 0);
      const node = context.createBufferSource();
      node.buffer = buffer; node.connect(context.destination);
      const start = Math.max(context.currentTime, until) + chunk.pauseBefore;
      node.start(start);
      until = start + buffer.duration;
    },
    drain: () => waitFor(0),
  };
}
