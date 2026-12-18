// Derived views are identical in dev and the production build. Keep the source
// snapshots immutable so the integrity manifest always covers the inputs.
import { gunzipSync } from 'node:zlib';
import { scanLibrary, defaults, previewSize } from './site/assets/library.mjs';
import { readFileSync } from 'node:fs';

const studyVoices = new Set([
  'Cedar Waxwing',
  'Swamp Sparrow',
  'Golden-crowned Kinglet',
  'Common Starling',
]);
const dawnVoices = new Set([
  'Blue Jay',
  'Cedar Waxwing',
  'Golden-crowned Kinglet',
  'Swamp Sparrow',
  'Great Horned Owl',
]);

function addProfiles(day, studies, files) {
  const start = Date.parse(day.scope.start) / 60000;
  const hours = (Date.parse(day.scope.stop) / 60000 - start) / 60;
  const clocks = Object.fromEntries(
    Object.entries(files).map(([id, file]) => [id, Date.parse(file[0] + 'Z') / 1000]),
  );
  day.dawnRows = {};
  for (const [name, , group, rows] of studies.labels) {
    if (group !== 'Aves' || (!studyVoices.has(name) && !dawnVoices.has(name))) continue;
    const minutes = new Set();
    const dawn = [];
    for (const row of rows) {
      const [id, offset, score] = row;
      if (score < 65000) continue;
      const minute = Math.floor((clocks[id] + offset) / 60);
      if (!(minute >= start && minute < start + hours * 60))
        throw Error('Inconsistent highlight timestamp');
      minutes.add(minute);
      const hour = Math.floor(minute / 60) % 24;
      if (hour >= 3 && hour < 11) dawn.push(row);
    }
    if (dawnVoices.has(name)) day.dawnRows[name] = dawn;
    if (!studyVoices.has(name) || !minutes.size) continue;
    const clock = Array(288).fill(0),
      year = Array(hours).fill(0);
    for (const minute of minutes) {
      clock[Math.floor((minute % 1440) / 5)]++;
      year[Math.floor((minute - start) / 60)]++;
    }
    day.profiles[name] = [clock, year];
  }
}

// The small animated card needs only label and position, not scores, dates
// or neighbours. Signed 16-bit coordinates give subpixel accuracy.
function mapPreview({ points }) {
  const buffer = Buffer.alloc(points.length * 7);
  points.forEach((point, i) => {
    buffer.writeUInt8(point[2], i * 7);
    for (let axis = 0; axis < 3; axis++)
      buffer.writeInt16LE(Math.round(point[5 + axis] * 32767), i * 7 + 1 + 2 * axis);
  });
  return buffer;
}

export async function prepare(files) {
  const read = (key) => JSON.parse(readFileSync(files.get(key).path));
  const json = (key, value) =>
    files.set(key, { type: 'application/json', body: JSON.stringify(value) });
  // Store one short default page for birds which would otherwise need
  // multiple requests just to draw the calendar and first eight results.
  const index = read('data/index.json');
  const unpack = (file) => gunzipSync(readFileSync(files.get('data/' + file).path));
  index.previews = {};
  for (const [name, blocks] of Object.entries(index.library)) {
    if (blocks.length < 2) continue;
    const key = 'preview-' + Object.keys(index.previews).length + '.json';
    json('data/' + key, await scanLibrary(index, { name, ...defaults }, previewSize, unpack));
    index.previews[name] = key;
  }
  json('data/index.json', index);
  const { levels, ...explorer } = read('data/explorer.json');
  json('data/explorer.json', explorer);
  json('data/levels.json', levels);
  const day = read('data/day.json');
  addProfiles(day, read('data/highlights.json'), read('data/files.json'));
  json('data/day.json', day);
  files.delete('data/highlights.json');
  files.delete('data/journal.json');
  files.set('data/map-preview.bin', {
    type: 'application/octet-stream',
    body: mapPreview(read('assets/soundmap.json')),
  });
  return files;
}
