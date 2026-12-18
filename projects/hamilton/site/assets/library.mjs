// Shared by the static build and browser worker. The same filters, order
// and tie-breaking apply to precomputed pages and interactive searches.
export const first = Date.UTC(2026, 0, 1) / 86400000;
export const previewSize = 128;
export const defaults = { score: '65', sort: 'best', geo: 'any', top: '0' };

// Decode each byte plane only for the selected slice of a shared block.
export function columnReader(bytes, rows) {
  let position = 0;
  return (width, offset = 0, length = rows) => {
    if (position + rows * width > bytes.length || offset + length > rows)
      throw Error('Incomplete archive block');
    const values =
      width === 1
        ? new Uint8Array(length)
        : width === 2
          ? new Uint16Array(length)
          : new Uint32Array(length);
    for (let plane = 0; plane < width; plane++) {
      const start = position + offset;
      for (let i = 0; i < length; i++) values[i] |= bytes[start + i] << (8 * plane);
      position += rows;
    }
    return values;
  };
}

// The backend orders ties by input order. Keep just a short sorted prefix,
// including a few pages ahead, instead of sorting every matching clip.
function compareHits(sort) {
  if (sort === 'best') return (a, b) => b.score - a.score || b.time - a.time;
  if (sort === 'old') return (a, b) => a.time - b.time;
  return (a, b) => b.time - a.time;
}
function insertHit(hits, hit, limit, compare) {
  let low = 0,
    high = hits.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (compare(hit, hits[middle]) < 0) high = middle;
    else low = middle + 1;
  }
  if (low >= limit) return;
  hits.splice(low, 0, hit);
  if (hits.length > limit) hits.pop();
}
function matchesGeo(filter, value) {
  if (filter === 'local') return value >= 300;
  if (filter === 'rare') return value >= 0 && value < 300;
  if (filter === 'unknown') return value < 0;
  return true;
}

export async function scanLibrary(index, filters, limit, unpack) {
  const blocks = index.library[filters.name];
  if (!Array.isArray(blocks)) throw Error('Unknown species');
  const compare = compareHits(filters.sort);
  const cutoff = Number(filters.score) * 1000;
  const daily = Array(365).fill(0),
    minutes = new Uint8Array(365 * 1440),
    hits = [];
  let total = 0,
    matched = 0;
  // For deep pages, merge sorted batches and discard rows beyond the requested page.
  const deep = limit > 512;
  const hit = {};
  for (let batch = 0; batch < blocks.length; batch += 4) {
    const slices = blocks.slice(batch, batch + 4);
    const bodies = await Promise.all(slices.map(([file]) => unpack(file)));
    for (const [block, [, offset, count]] of slices.entries()) {
      const bytes = bodies[block];
      const read = columnReader(bytes, bytes.length / 10);
      const positions = read(4, offset, count),
        scores = read(3, offset, count);
      const ranks = read(1, offset, count),
        geography = read(2, offset, count);
      let key = 0;
      for (let i = 0; i < count; i++) {
        key += positions[i];
        if (scores[i] < cutoff || (filters.top === '1' && ranks[i] !== 1)) continue;
        const geo = geography[i] - 1;
        if (!matchesGeo(filters.geo, geo)) continue;
        const fid = key >>> 11,
          start = (key % 2048) * 3;
        const time = index.clocks[fid] + start;
        const minute = Math.floor(time / 60),
          day = Math.floor(minute / 1440);
        const m = minute - first * 1440;
        if (!minutes[m]) {
          minutes[m] = 1;
          daily[day - first]++;
          total++;
        }
        const x = filters.absolute === '1' ? minute : minute % 1440;
        if (
          filters.day !== undefined
            ? day !== +filters.day
            : filters.lo !== undefined && (x < +filters.lo || x >= +filters.hi)
        )
          continue;
        matched++;
        hit.time = time;
        hit.score = scores[i];
        if (!deep && hits.length === limit && compare(hit, hits[limit - 1]) >= 0) continue;
        const candidate = { time, score: scores[i], fid, start, rank: ranks[i], geo };
        if (!deep) {
          insertHit(hits, candidate, limit, compare);
        } else {
          hits.push(candidate);
          if (hits.length >= 2 * limit) {
            hits.sort(compare);
            hits.length = limit;
          }
        }
      }
    }
  }
  if (deep) hits.sort(compare);
  return {
    first,
    daily,
    total,
    matched,
    hits: hits.slice(0, limit).map((h) => [h.fid, h.start, h.score, h.rank, h.geo < 0 ? null : h.geo]),
  };
}
