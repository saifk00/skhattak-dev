import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { columnReader, defaults, previewSize, scanLibrary } from './site/assets/library.mjs';

const read = (file) => readFileSync(new URL('./site/data/' + file, import.meta.url));
const index = JSON.parse(read('index.json'));
const unpack = (file) => gunzipSync(read(file));

test('a column slice skips adjacent labels and preserves the next column', () => {
  const next = columnReader(Uint8Array.of(1, 2, 3, 0, 1, 2, 4, 5, 6), 3);
  assert.deepEqual([...next(2, 1, 1)], [258]);
  assert.deepEqual([...next(1)], [4, 5, 6]);
  assert.throws(() => next(1), /Incomplete/);
});

test('previews and deep pages preserve ranking and total counts across blocks', async () => {
  const name = 'Northern Cardinal';
  assert(index.library[name].length > 1);
  for (const sort of ['best', 'old', 'new']) {
    const params = { ...defaults, name, sort };
    const small = await scanLibrary(index, params, previewSize, unpack);
    const large = await scanLibrary(index, params, 1024, unpack);
    assert.deepEqual(small, { ...large, hits: large.hits.slice(0, previewSize) });
    assert.equal(
      small.total,
      small.daily.reduce((sum, n) => sum + n, 0),
    );
    const time = (r) => index.clocks[r[0]] + r[1];
    for (const [i, row] of large.hits.entries()) {
      if (!i) continue;
      const prev = large.hits[i - 1];
      if (sort === 'best' && prev[2] !== row[2]) assert(prev[2] > row[2]);
      else assert(sort === 'old' ? time(prev) <= time(row) : time(prev) >= time(row));
    }
  }
});

test('restricting the time range keeps the whole-year calendar', async () => {
  const params = { ...defaults, name: 'Fox Sparrow', geo: 'local', top: '1' };
  const all = await scanLibrary(index, params, previewSize, unpack);
  const day = Math.floor((index.clocks[all.hits[0][0]] + all.hits[0][1]) / 86400);
  const one = await scanLibrary(index, { ...params, day }, previewSize, unpack);
  assert.deepEqual(one.daily, all.daily);
  assert(one.matched > 0 && one.matched < all.matched);
  for (const [id, start, score, rank, geo] of one.hits) {
    assert.equal(Math.floor((index.clocks[id] + start) / 86400), day);
    assert(score >= 65000 && rank === 1 && geo >= 300);
  }
});
