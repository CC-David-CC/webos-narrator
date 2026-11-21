// Public, UI-independent API. All importers of this URL share one lazy worker.
export const sampleRate = 24000;
export const voices = Object.freeze(['bella', 'bruno']);

const queue = [];
let worker, active, idleTimer;
function releaseWorker() {
  clearTimeout(idleTimer);
  worker?.terminate();
  worker = undefined;
}
function finish(item, error, samples) {
  item.signal?.removeEventListener('abort', item.abort);
  if (error) item.reject(error);
  else item.resolve(samples);
}
function complete(item, error, samples) {
  if (active !== item) return;
  active = undefined;
  if (error) releaseWorker();
  finish(item, error, samples);
  pump();
}
function pump() {
  if (active) return;
  const item = queue.shift();
  if (!item) {
    clearTimeout(idleTimer);
    if (worker) idleTimer = setTimeout(releaseWorker, 45000);
    return;
  }
  clearTimeout(idleTimer);
  active = item;
  try {
    worker ??= new Worker(new URL('./speech-worker.js', import.meta.url), { name: 'kitten-micro' });
    worker.onmessage = ({data}) => complete(item, data.error ? new Error(data.error) : null, data.samples);
    worker.onerror = (event) => complete(item, new Error(event.message || 'Speech worker failed.'));
    worker.onmessageerror = () => complete(item, new Error('The speech worker returned unreadable audio.'));
    worker.postMessage({ text: item.text, voice: item.voice, speed: item.speed });
  } catch (error) { complete(item, error); }
}
function sentenceAudio(text, voice, speed, signal) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const item = { text, voice, speed, signal, resolve, reject };
    item.abort = () => {
      const reason = signal.reason || new DOMException('Stopped', 'AbortError');
      if (item === active) complete(item, reason);
      else {
        const index = queue.indexOf(item);
        if (index >= 0) queue.splice(index, 1);
        finish(item, reason);
      }
    };
    signal?.addEventListener('abort', item.abort, { once: true });
    queue.push(item);
    pump();
  });
}

// Keep units such as 3.5 intact and bound a long unpunctuated paragraph.
function* phrases(text) {
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  for (const paragraph of text.split(/\r?\n+/u)) {
    let first = true;
    for (const { segment } of segmenter.segment(paragraph)) {
      let line = '';
      for (const word of segment.match(/\S+/gu) || []) {
        if (line && line.length + word.length + 1 > 220) {
          yield { text: line, paragraph: first };
          first = false;
          line = '';
        }
        if (word.length > 220) {
          const chars = Array.from(word);
          for (let i = 0; i < chars.length; i += 220) {
            yield { text: chars.slice(i, i + 220).join(''), paragraph: first };
            first = false;
          }
        } else line += (line ? ' ' : '') + word;
      }
      if (line) { yield { text: line, paragraph: first }; first = false; }
    }
  }
}
export async function* narrate(text, { voice = 'bella', speed = 1, signal } = {}) {
  if (typeof text !== 'string' || !text.trim()) throw new TypeError('Enter some text to narrate.');
  if (!voices.includes(voice)) throw new RangeError('Choose Bella or Bruno.');
  if (!Number.isFinite(speed) || speed < 0.5 || speed > 2) throw new RangeError('Speed must be between 0.5 and 2.');
  let first = true;
  for (const part of phrases(text)) {
    signal?.throwIfAborted();
    const samples = await sentenceAudio(part.text, voice, speed, signal);
    signal?.throwIfAborted();
    yield { text: part.text, samples, sampleRate, pauseBefore: first ? 0 : part.paragraph ? 0.28 : 0.10 };
    first = false;
  }
}
