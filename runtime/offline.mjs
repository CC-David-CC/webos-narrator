const scope = new URL('../', import.meta.url);

export async function prepareOffline() {
  const workers = navigator.serviceWorker;
  if (!workers) throw new Error('Offline installation requires localhost or HTTPS.');
  let registration;
  try {
    registration = await workers.register(new URL('sw.js', scope), { scope: scope.href, updateViaCache: 'none' });
  } catch (error) {
    // A previous installation remains usable when the static host is gone.
    const existing = await workers.getRegistration(scope.href);
    if (existing?.scope === scope.href && existing.active?.state === 'activated') return;
    throw error;
  }
  if (registration.active?.state === 'activated') return;
  const worker = registration.installing || registration.waiting || registration.active;
  const failure = () => new Error('Offline installation failed. Check free space and reopen while the app is reachable.');
  if (!worker) throw failure();
  await new Promise((resolve, reject) => {
    function changed() {
      if (worker.state === 'activated') {
        worker.removeEventListener('statechange', changed);
        resolve();
      } else if (worker.state === 'redundant') {
        worker.removeEventListener('statechange', changed);
        reject(failure());
      }
    }
    worker.addEventListener('statechange', changed);
    changed();
  });
}
