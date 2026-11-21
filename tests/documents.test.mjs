import assert from 'node:assert/strict';
import test from 'node:test';
import { accountFiles, initialDocument, readDocument } from '../runtime/documents.mjs';

const firstHash = 'a'.repeat(64);
const secondHash = 'b'.repeat(64);

function fixture(overrides = {}) {
  const account = { owner: 'example', session: {}, valid: true };
  const calls = [];
  const ctx = {
    owner: account.owner,
    valid: () => account.valid,
    files: {
      async read() {
        return { data: new Blob([JSON.stringify(initialDocument)]), sha256: firstHash };
      },
      async write(path, blob, revision, options) {
        calls.push({ path, blob, revision, signal: options.signal });
        return { sha256: secondHash };
      },
      ...overrides,
    },
  };
  const host = {
    session: () => account.session,
    w: {},
    storage: {
      signedInSubject: () => account.owner,
      accountFileContext: async () => ctx,
    },
  };
  const controller = new AbortController();
  return { files: accountFiles(host, controller.signal), host, ctx, account, calls, controller };
}

test('native scripts round-trip settings and preserve the manuscript', () => {
  const value = { ...initialDocument, voice: 'bruno', speed: 0.85, text: 'One.\n\nTwo.' };
  assert.deepEqual(readDocument(JSON.stringify(value), 'Chapter.narration'), value);
  assert.throws(() => readDocument(JSON.stringify({ ...value, version: 8 }), 'Chapter.narration'));
  const text = readDocument('The sun will rise.', 'weather/forecast.TXT');
  assert.equal(text.title, 'forecast');
  assert.equal(text.text, 'The sun will rise.');
});

test('Files launch binds the owner, revision and a path contained in the account', () => {
  const { files, host } = fixture();
  host.w.launchContext = { owner: 'example', storage: 'account', path: 'Books/Chapter.narration', sha256: firstHash };
  assert.deepEqual(files.launch(), { path: 'Books/Chapter.narration', sha256: firstHash });
  host.w.launchContext.path = '../other-user/file.narration';
  assert.throws(() => files.launch(), /path/);
  host.w.launchContext = { owner: 'other', storage: 'account', path: 'Chapter.narration', sha256: firstHash };
  assert.throws(() => files.launch(), /launch/);
});

test('device text imports are unbound and an external revision change rejects a native open', async () => {
  const { files } = fixture();
  const opened = await files.read('chapter.narration', firstHash);
  assert.equal(opened.binding.sha256, firstHash);
  const plain = await files.read('weather.txt', firstHash);
  assert.equal(plain.binding, null);
  await assert.rejects(files.read('chapter.narration', secondHash), /changed/);
});

test('new writes use create-only and bound updates use the opened revision', async () => {
  const { files, calls, controller } = fixture();
  const payload = new Blob(['text']);
  const saved = await files.write('chapter.narration', payload, null);
  assert.deepEqual(saved, { path: 'chapter.narration', sha256: secondHash });
  await files.write('chapter.narration', payload, saved.sha256);
  assert.deepEqual(calls.map(x => x.revision), [null, secondHash]);
  assert.ok(calls.every(x => x.signal === controller.signal));
});

test('an account switch during a read and a disposed view cannot accept results', async () => {
  let start, finish;
  const reading = new Promise(resolve => { start = resolve; });
  const reply = new Promise(resolve => { finish = resolve; });
  const { files, account, controller } = fixture({ async read() { start(); return reply; } });
  const result = files.read('chapter.narration', firstHash);
  await reading;
  account.owner = 'second-account';
  finish({ data: new Blob([JSON.stringify(initialDocument)]), sha256: firstHash });
  await assert.rejects(result, /account changed/i);
  controller.abort();
  await assert.rejects(files.write('chapter.narration', new Blob(), firstHash), { name: 'AbortError' });
});
