export const initialDocument = Object.freeze({ version: 1, type: 'webos-narration', title: 'Marietta, early light', voice: 'bella', speed: 1,
  text: 'At first light, the train rolled through Marietta. A single window glowed above the square. Someone had put the coffee on.\n\nBy eight, the rain had moved east. A light wind stirred the leaves along the station platform.' });

export function readDocument(source, filename) {
  if (/\.txt$/i.test(filename)) return { ...initialDocument, title: filename.split('/').pop().slice(0, -4), text: source };
  const v = JSON.parse(source);
  if (v?.type !== 'webos-narration' || v.version !== 1 || typeof v.title !== 'string' ||
      typeof v.text !== 'string' || !['bella','bruno'].includes(v.voice) ||
      !Number.isFinite(v.speed) || v.speed < 0.5 || v.speed > 2) throw new Error('This file is not a supported Narrator document.');
  return { version: 1, type: 'webos-narration', title: v.title, voice: v.voice, speed: v.speed, text: v.text };
}
export function leafName(title) {
  return title.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/gu, '-').slice(0, 120).trim() || 'Narration';
}
export function download(doc, blob, filename) {
  const a = doc.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url; a.download = filename; doc.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
const digest = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/u.test(s);
function checkPath(path) {
  if (typeof path !== 'string' || path.length > 2048 || /[\\\u0000-\u001f]/u.test(path) ||
      path.split('/').some(p => !p || p === '.' || p === '..')) throw new Error('Invalid Files path.');
  return path;
}
export function accountFiles(host, signal) {
  const session = host?.session?.(), owner = host?.storage?.signedInSubject?.();
  if (!owner || !host.storage.accountFileContext) return null;
  function live(ctx) {
    signal.throwIfAborted();
    if (host.session() !== session || host.storage.signedInSubject() !== owner ||
        (ctx && (!ctx.valid() || ctx.owner !== owner))) throw new Error('The account changed. Reopen Narrator.');
  }
  async function context() { live(); const ctx = await host.storage.accountFileContext(); live(ctx); return ctx; }
  return {
    launch() {
      const v = host.w?.launchContext;
      if (!v) return null;
      if (v.storage !== 'account' || v.owner !== owner || (!v.restore && !digest(v.sha256))) throw new Error('Invalid Narrator launch from Files.');
      return { path: checkPath(v.path), sha256: v.sha256 };
    },
    async pick() {
      live(); const path = await host.storage.pickAccountFile({ extensions: ['.narration', '.txt'], signal }); live();
      return path == null ? null : checkPath(path.replace(/^\//u, ''));
    },
    async destination(title, ext) {
      live(); const dir = await host.storage.pickAccountFile({ foldersOnly: true, signal }); live();
      if (dir == null) return null;
      const answer = await host.ui.prompt('File name', { title: 'Save to Files', value: leafName(title) + ext, confirmLabel: 'Save', signal });
      live();
      if (answer == null) return null;
      const name = answer.trim();
      if (!name || name.includes('/')) throw new Error('Choose a single file name.');
      return checkPath((dir === '/' ? '' : dir.replace(/^\//u, '') + '/') + (name.toLowerCase().endsWith(ext) ? name : name + ext));
    },
    async read(path, expected) {
      const ctx = await context();
      const value = await ctx.files.read(checkPath(path), { signal }); live(ctx);
      if (!digest(value.sha256) || (expected && value.sha256 !== expected)) throw new Error('The file changed. Reopen its current revision.');
      const blob = value.data instanceof Blob ? value.data : new Blob([value.data]);
      const text = await blob.text(); live(ctx);
      return { document: readDocument(text, path), binding: /\.narration$/i.test(path) ? { path, sha256: value.sha256 } : null };
    },
    async write(path, blob, expected) {
      const ctx = await context();
      const result = await ctx.files.write(checkPath(path), blob, expected, { signal }); live(ctx);
      if (!digest(result?.sha256)) throw new Error('Files did not confirm the saved revision.');
      return { path, sha256: result.sha256 };
    },
    bind(resource) {
      live();
      if (host.desktop?.updateAccountFileBinding && host.w) host.desktop.updateAccountFileBinding(host.w,
        { owner, path: resource?.path ?? null, sha256: resource?.sha256 ?? null });
    },
  };
}
