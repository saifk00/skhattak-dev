// All publication-specific reads stay within the same versioned package.
const forestArchive = (() => {
  const root = '/projects/hamilton/';
  let files,
    worker,
    serial = 0;
  const waiting = new Map();
  async function read(key) {
    const r = await fetch(root + 'data/' + key + '.json');
    if (!r.ok) throw Error('Cannot load ' + key);
    return r.json();
  }
  async function view(key) {
    const [data, table] = await Promise.all([
      read(key),
      (files ??= read('files').catch((e) => {
        files = null;
        throw e;
      })),
    ]);
    return { ...data, files: table };
  }
  function query(kind, params, signal) {
    if (!worker) {
      worker = new Worker(root + 'assets/query-worker.js', { type: 'module' });
      worker.onmessage = ({ data: { id, result, error } }) =>
        waiting.get(id)?.(error ? new Error(error) : null, result);
      worker.onerror = () => {
        worker.terminate();
        worker = null;
        for (const done of waiting.values()) done(Error('Archive worker unavailable'));
      };
    }
    return new Promise((resolve, reject) => {
      const id = ++serial;
      const abort = () => done(new DOMException('Cancelled', 'AbortError'));
      const done = (error, result) => {
        waiting.delete(id);
        signal?.removeEventListener('abort', abort);
        if (error) reject(error);
        else resolve(result);
      };
      if (signal?.aborted) return abort();
      waiting.set(id, done);
      signal?.addEventListener('abort', abort, { once: true });
      worker.postMessage({ id, kind, params });
    });
  }
  return { query, view, read };
})();
