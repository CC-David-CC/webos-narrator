import { prepareOffline } from './runtime/offline.mjs';
import { renderAudio, livePlayer } from './runtime/audio.mjs';
import { initialDocument, readDocument, leafName, download, accountFiles } from './runtime/documents.mjs';
export { narrate, sampleRate, voices } from './runtime/speech.mjs';
export { renderAudio } from './runtime/audio.mjs';

export function mount(host = {}) {
  const doc = host.ownerDocument || document;
  const element = doc.createElement('div');
  element.className = 'window-content narrator';
  element.style.cssText = 'display:block;flex:1 1 auto;height:100%;min-height:0;min-width:0;padding:0;overflow:auto';
  const root = element.attachShadow({mode:'open'});
  root.innerHTML = `
    <link rel="stylesheet" href="">
    <main>
      <header class="mast"><div class="brand"><img class="mark" alt=""><h1>Narrator</h1></div>
        <div class="document-actions"><a data-portable target="_blank" rel="noopener" hidden>Offline edition</a><button data-open>Open</button><button data-save>Save script</button></div>
      </header>
      <section class="desk" aria-label="Narration editor">
        <div class="paper">
          <label class="label" for="script-title">Script title</label>
          <input id="script-title" class="title" autocomplete="off" maxlength="180">
          <label class="label script-label" for="script-text">Manuscript</label>
          <textarea id="script-text" spellcheck="true" placeholder="Paste or write the text to read aloud."></textarea>
          <div class="paper-foot"><span data-count></span><button data-import>Import text or script</button></div>
        </div>
        <aside>
          <h2>Reading voice</h2>
          <fieldset class="voices"><legend>Choose a voice</legend>
            <label><input type="radio" name="voice" value="bella"><span>Bella<small>Warm and expressive</small></span></label>
            <label><input type="radio" name="voice" value="bruno"><span>Bruno<small>Deep and steady</small></span></label>
          </fieldset>
          <label class="setting" for="speed">Speed <output data-speed></output></label>
          <input id="speed" type="range" min="0.5" max="2" step="0.05">
          <label class="setting" for="format">Audio format</label>
          <select id="format"><option value="mp3">MP3 · 96 kbps</option><option value="wav">WAV · 24 kHz PCM</option></select>
          <div class="run-actions"><button data-listen class="primary">Read aloud</button><button data-render>Render audio</button><button data-stop hidden>Stop</button></div>
        </aside>
      </section>
      <section class="output" aria-label="Narration audio">
        <div class="output-head"><h2>Recording</h2><span data-duration></span></div>
        <p role="status" aria-live="polite" data-status>Ready to narrate.</p>
        <audio controls preload="metadata" hidden aria-label="Completed narration"></audio>
        <div class="exports"><button data-download disabled>Download audio</button><button data-files hidden>Save audio to Files</button><button data-local-script hidden>Download script</button></div>
      </section>
    </main>
    <input type="file" accept=".narration,.txt,text/plain" hidden>`;
  const q = (selector) => root.querySelector(selector);
  q('.mark').src = new URL('./icon.svg', import.meta.url).href;
  q('link').href = new URL('./runtime/style.css', import.meta.url).href;
  const title = q('#script-title'), text = q('textarea'), speed = q('#speed'), format = q('#format');
  const status = q('[data-status]'), audio = q('audio'), picker = q('[type=file]');
  const life = new AbortController(), files = accountFiles(host, life.signal);
  const standalone = !host.w && !host.session;
  const observers = new Set();
  let work = null, context = null, artifact = null, url, binding = null, writing = false;
  let dirty = false, revision = 0, quiescent = false, closed = false, acceptedClose;
  const snapshot = () => ({ revision, dirty, pending: Boolean(work || writing) });
  const notify = () => { revision++; for (const f of observers) f(snapshot()); };
  const report = (s) => { if (!closed) status.textContent = s; };
  const documentValue = () => ({
    version: 1, type: 'webos-narration', title: title.value, voice: q('input[name=voice]:checked').value,
    speed: Number(speed.value), text: text.value,
  });
  const serialized = () => new Blob([JSON.stringify(documentValue(), null, 2)], { type: 'application/json' });
  function count() {
    const words = text.value.match(/\S+/gu)?.length || 0;
    q('[data-count]').textContent = words.toLocaleString('en') + (words === 1 ? ' word' : ' words');
    q('[data-speed]').textContent = Number(speed.value).toFixed(2) + '×';
  }
  function controls() {
    const busy = Boolean(work || writing);
    for (const i of [title,text,speed,format,...root.querySelectorAll('input[name=voice]')]) i.disabled = busy;
    for (const sel of ['[data-open]','[data-save]','[data-import]','[data-local-script]']) q(sel).disabled = busy;
    q('[data-listen]').disabled = q('[data-render]').disabled = busy || !text.value.trim();
    q('[data-stop]').hidden = !work;
    q('[data-files]').hidden = !files;
    q('[data-files]').disabled = !artifact || busy;
    q('[data-download]').disabled = !artifact || writing;
    q('[data-open]').hidden = !files;
    q('[data-local-script]').hidden = !files;
    q('[data-save]').textContent = files ? 'Save script to Files' : 'Save script';
    element.inert = quiescent;
  }
  function clearAudio() {
    audio.pause(); audio.removeAttribute('src'); audio.load(); audio.hidden = true;
    if (url) URL.revokeObjectURL(url);
    url = undefined; artifact = null; q('[data-duration]').textContent = '';
  }
  const portable = q('[data-portable]');
  portable.hidden = standalone;
  portable.href = new URL('./index.html', import.meta.url).href;
  if (!standalone) {
    portable.textContent = 'Preparing offline edition…';
    prepareOffline().then(() => {
      portable.textContent = 'Offline edition';
      portable.title = 'Ready to open without the desktop server.';
    }).catch(error => {
      portable.textContent = 'Open offline edition';
      portable.title = error.message;
    });
  }
  const draftKey = 'webos.narrator.draft.v1:' + new URL('.', import.meta.url).pathname;
  function remember() {
    if (standalone) {
      try { localStorage.setItem(draftKey, JSON.stringify(documentValue())); }
      catch { report('Browser draft storage is unavailable. Use Save script to keep a copy.'); }
    }
  }
  function apply(value, changed = false) {
    clearAudio();
    title.value = value.title; text.value = value.text; speed.value = String(value.speed);
    q('input[value="' + value.voice + '"]').checked = true;
    dirty = changed; count(); controls(); notify();
  }
  function changed() {
    clearAudio(); dirty = true; count(); controls(); notify(); remember();
  }
  [text,title,speed].forEach(i => i.addEventListener('input', changed));
  root.querySelectorAll('input[name=voice]').forEach(i => i.addEventListener('change', changed));
  format.onchange = () => { clearAudio(); controls(); report('Ready to narrate.'); };
  function showResult(result) {
    artifact = result; url = URL.createObjectURL(result.blob);
    audio.src = url; audio.hidden = false;
    const seconds = Math.round(result.duration);
    q('[data-duration]').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + ' · ' + result.format.toUpperCase();
    controls();
  }
  async function start(listen) {
    if (work || writing || quiescent) return;
    clearAudio();
    const task = new AbortController();
    work = task; controls(); notify(); report('Preparing local voice…');
    let player, ctx;
    try {
      if (listen) {
        ctx = new AudioContext(); context = ctx;
        await ctx.resume(); task.signal.throwIfAborted();
        player = livePlayer(ctx, task.signal);
      }
      const v = documentValue();
      let part = 0;
      const result = await renderAudio(v.text, { voice:v.voice, speed:v.speed, format:format.value, signal:task.signal,
        async onChunk(chunk) {
          task.signal.throwIfAborted(); part++;
          report((listen ? 'Reading' : 'Rendering') + ' passage ' + part + '…');
          await player?.play(chunk);
        } });
      task.signal.throwIfAborted();
      showResult(result);
      await player?.drain();
      report('Recording ready.');
    } catch (error) {
      report(task.signal.aborted ? 'Stopped.' : (error.message || String(error)));
    } finally {
      if (ctx && ctx.state !== 'closed') await ctx.close().catch(() => {});
      if (work === task) { work = null; context = null; controls(); notify(); }
    }
  }
  function stop() {
    work?.abort();
    if (context && context.state !== 'closed') void context.close().catch(() => {});
    audio.pause();
  }
  async function confirmDiscard() {
    if (!dirty) return true;
    const opts = { title:'Replace script?', confirmLabel:'Replace', cancelLabel:'Keep editing', signal:life.signal };
    return host.ui?.confirm ? host.ui.confirm('Replace the current script?', opts) : window.confirm('Replace the current script?');
  }
  async function fileAction(fn) {
    if (closed || writing || work || quiescent) return;
    writing = true; controls(); notify();
    try { await fn(); } catch (error) { report(error.message || String(error)); }
    finally { writing = false; controls(); notify(); }
  }
  async function openAccount(path, expected) {
    const data = await files.read(path, expected); life.signal.throwIfAborted();
    files.bind(data.binding); binding = data.binding; apply(data.document);
    report('Opened from Files.');
  }
  function downloadScript() { download(doc, serialized(), leafName(title.value) + '.narration'); }
  q('[data-listen]').onclick = () => start(true);
  q('[data-render]').onclick = () => start(false);
  q('[data-stop]').onclick = stop;
  q('[data-import]').onclick = () => picker.click();
  picker.onchange = () => fileAction(async () => {
    const file = picker.files[0]; picker.value = '';
    if (!file || !(await confirmDiscard())) return;
    const source = await file.text(); life.signal.throwIfAborted();
    const value = readDocument(source, file.name); files?.bind(null); binding = null;
    apply(value, true); remember(); report('Imported ' + file.name + '.');
  });
  q('[data-open]').onclick = () => fileAction(async () => {
    const path = await files.pick(); if (path && await confirmDiscard()) await openAccount(path);
  });
  q('[data-download]').onclick = () => {
    if (artifact) download(doc, artifact.blob, leafName(title.value) + '.' + artifact.format);
  };
  q('[data-local-script]').onclick = downloadScript;
  q('[data-save]').onclick = () => fileAction(async () => {
    if (files) {
      const path = binding?.path || await files.destination(title.value, '.narration');
      if (!path) return;
      const saved = await files.write(path, serialized(), binding?.sha256 ?? null);
      files.bind(saved); binding = saved; report('Saved script to Files.');
    } else { downloadScript(); report('Script download started.'); }
    dirty = false; notify();
  });
  q('[data-files]').onclick = () => fileAction(async () => {
    if (!artifact) return;
    const path = await files.destination(title.value, '.' + artifact.format);
    if (path) { await files.write(path, artifact.blob, null); report('Saved audio to Files.'); }
  });
  let first = initialDocument;
  if (standalone) { try { const x = localStorage.getItem(draftKey); if (x) first = readDocument(x, 'draft.narration'); } catch {} }
  apply(first);
  const ready = fileAction(async () => {
    const launch = files?.launch();
    if (launch) await openAccount(launch.path, launch.sha256);
  });
  function focusManuscript() {
    if (doc.defaultView?.matchMedia('(pointer: coarse)').matches) return;
    const previous = doc.activeElement;
    const previousInApp = root.activeElement;
    void ready.then(() => {
      // A file may still be opening. Do not take focus back after the user moves it.
      if (closed || !element.isConnected || text.disabled || doc.activeElement !== previous ||
          root.activeElement !== previousInApp) return;
      const window = element.closest('.window');
      if (window && !window.classList.contains('focused')) return;
      text.focus({ preventScroll:true });
    });
  }
  async function requestClose() {
    if (writing) return false;
    const at = revision;
    if (dirty || work) {
      const message = work ? 'Stop narration and close this window?' : 'Close this window with an unsaved script?';
      const ok = host.ui?.confirm ? await host.ui.confirm(message, { title:'Close Narrator', confirmLabel:'Close', signal:life.signal }) : window.confirm(message);
      if (!ok || revision !== at) return false;
    }
    acceptedClose = revision; return true;
  }
  return { element, ready, focus: focusManuscript, requestClose,
    lifecycle: { snapshot, subscribe(fn) { observers.add(fn); return () => observers.delete(fn); },
      async quiesce() {
        if (writing) throw new Error('Finish the current Files operation first.');
        quiescent = true; controls(); return { release() { quiescent = false; controls(); } };
      },
      commitClose() { if (acceptedClose !== undefined && acceptedClose !== revision) throw new Error('The narration changed during close.'); return true; },
    },
    dispose() { closed = true; life.abort(); stop(); clearAudio(); observers.clear(); },
  };
}
