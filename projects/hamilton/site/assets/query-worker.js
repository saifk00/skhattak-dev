import { columnReader, first, previewSize, defaults, scanLibrary } from './library.mjs';
// Wire format in export_data.py. Integers are little endian, with equal byte
// positions adjacent across rows so gzip can compress repeated high bytes.

const root = '../data/';
const cache = new Map();

const weekSeconds = 604800;
let metadata;

async function decompress(filename) {
  const response = await fetch(root + filename);
  if (!response.ok) throw Error('Missing ' + filename);
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Cache in-flight requests as well as completed blocks. Retain the eight
// most recently used blocks, with a byte limit for unusually large ones.
const pending = new Map();
let cachedBytes = 0;
function unpack(file) {
  if (cache.has(file)) {
    const bytes = cache.get(file);
    cache.delete(file);
    cache.set(file, bytes);
    return bytes;
  }
  if (!pending.has(file)) {
    pending.set(
      file,
      decompress(file)
        .then((bytes) => {
          cache.set(file, bytes);
          cachedBytes += bytes.byteLength;
          while (cache.size > 8 || cachedBytes > 12 * 1024 * 1024) {
            const oldest = cache.keys().next().value;
            cachedBytes -= cache.get(oldest).byteLength;
            cache.delete(oldest);
          }
          return bytes;
        })
        .finally(() => pending.delete(file)),
    );
  }
  return pending.get(file);
}

async function searchLibrary(index, filters, limit) {
  const preset = index.previews?.[filters.name];
  const usePreset =
    preset &&
    limit <= previewSize &&
    filters.day === undefined &&
    filters.lo === undefined &&
    Object.entries(defaults).every(([key, value]) => String(filters[key] ?? value) === value);
  if (usePreset) {
    const response = await fetch(root + preset);
    if (response.ok) return response.json();
  }
  return scanLibrary(index, filters, limit, unpack);
}

let lastSearch;
async function library(index, { offset = '0', size = '8', ...filters }) {
  const start = Math.max(0, +offset),
    end = start + Math.min(64, Math.max(1, +size));
  const key = JSON.stringify(filters);
  if (lastSearch?.key !== key || end > lastSearch.limit) {
    const limit = Math.max(previewSize, 2 ** Math.ceil(Math.log2(end)));
    const search = { key, limit, result: searchLibrary(index, filters, limit) };
    lastSearch = search;
    search.result.catch(() => {
      if (lastSearch === search) lastSearch = null;
    });
  }
  const result = await lastSearch.result;
  return { ...result, hits: result.hits.slice(start, end) };
}

let recentWeek;
async function weekData(file) {
  if (recentWeek?.file === file) return recentWeek;
  const bytes = await unpack(file),
    n = bytes.length / 11,
    read = columnReader(bytes, n);
  recentWeek = {
    file,
    n,
    ids: read(2),
    files: read(2),
    starts: read(2),
    scores: read(2),
    ranks: read(1),
    geo: read(2),
  };
  return recentWeek;
}
async function interval(index, { from, to }) {
  const found = new Map();
  for (const [week, file] of Object.entries(index.weeks)) {
    const start = first * 86400 + week * weekSeconds;
    if (start >= to || start + weekSeconds <= from) continue;
    const { n, ids, files, starts, scores, ranks, geo } = await weekData(file);
    for (let i = 0; i < n; i++) {
      const fid = files[i],
        sec = starts[i] * 3,
        t = index.clocks[fid] + sec;
      if (t < from || t >= to) continue;
      const id = ids[i],
        score = scores[i] + 65000;
      if (!found.has(id)) found.set(id, { id, t, minutes: new Set() });
      const row = found.get(id);
      row.minutes.add(Math.floor(t / 60));
      if (!row.peak || score > row.peak[2] || (score === row.peak[2] && t < row.t)) {
        row.t = t;
        row.peak = [fid, sec, score, ranks[i], geo[i] ? geo[i] - 1 : null];
      }
    }
  }
  const rows = Array.from(found.values())
    .sort((a, b) => b.minutes.size - a.minutes.size || a.id - b.id)
    .slice(0, 6)
    .map(({ id, minutes, peak }) => ({ name: index.names[id], count: minutes.size, peak }));
  return { total: found.size, rows };
}

// The seed header has three byte-plane columns. The sparse matches
// follow it, in seed order. Decode only the starting clip's match list.
function readComparisons(bytes, n, key) {
  const header = columnReader(bytes, n);
  const deltas = header(4);
  const labels = header(2);
  const counts = header(1);
  const pairs = bytes.subarray(7 * n);
  let position = 0;
  let offset = 0;
  for (let i = 0; i < n; i++) {
    position += deltas[i];
    if (position === key) {
      const read = columnReader(pairs, pairs.length / 3);
      return {
        label: labels[i],
        ids: read(1, offset, counts[i]),
        scores: read(2, offset, counts[i]),
      };
    }
    offset += counts[i];
  }
  throw Error('Unknown starting clip');
}

async function echo(index, { fid, start }) {
  const chunk = Math.floor(fid / 64);
  const n = index.echo[chunk];
  if (!n) throw Error('No starting clip');
  const bytes = await unpack('echo-' + chunk + '.bin');
  const { label, ids, scores } = readComparisons(bytes, n, fid * 2048 + start / 3);
  const day = (f) => new Date(index.clocks[f] * 1000).toISOString().slice(0, 10);
  const source = day(fid),
    name = index.names[label],
    nearest = {},
    different = {};
  for (let j = 0; j < ids.length; j++) {
    const p = index.picks[ids[j]],
      date = day(p.fid),
      score = 0.5 + scores[j] / 100000;
    if (date === source) continue;
    const hit = { fid: p.fid, start: p.start, name: p.name, score };
    if (!nearest[date] || nearest[date].score < score) nearest[date] = hit;
    if (p.name !== name && (!different[date] || different[date].score < score)) different[date] = hit;
  }
  return {
    reviewed: true,
    seed: { fid: +fid, start: +start, name },
    nearest,
    different,
    count: index.picks.filter((p) => day(p.fid) !== source).length,
  };
}

self.onmessage = async ({ data: { id, kind, params } }) => {
  try {
    const index = await (metadata ??= fetch(root + 'index.json')
      .then((r) => r.json())
      .catch((e) => {
        metadata = null;
        throw e;
      }));
    const result = await { library, interval, echo }[kind](index, params);
    postMessage({ id, result });
  } catch (error) {
    postMessage({ id, error: error.message });
  }
};
