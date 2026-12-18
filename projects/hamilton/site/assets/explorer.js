'use strict';
const $ = (id) => document.getElementById(id);
const el = (type, text, cls) => {
  const node = document.createElement(type);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const fmt = (n) => n.toLocaleString('en-US');
const pad = (n) => String(n).padStart(2, '0');
const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dayText = (d) => monthDay.format(d * 86400000);
const clock = (t) => new Date(t * 1000).toISOString().slice(11, 19);
const icon = (paused, size = 21) =>
  '<svg viewBox="0 0 20 20" fill="currentColor" width="' +
  size +
  '" height="' +
  size +
  '" aria-hidden="true"><path d="' +
  (paused ? 'M5 2L18 10L5 18Z' : 'M4 3H8V17H4ZM12 3H16V17H12Z') +
  '"/></svg>';
const page = document.body.dataset.page || 'day',
  stream = $('stream');
const chapters = [
  [
    'Eastern Screech Owl',
    'Oct 14',
    '22:19:41',
    'An owl in the dark',
    'A small voice in the dark. Can you pick out the owl?',
    19,
    49,
  ],
  [
    'Great Horned Owl',
    'Nov 24',
    '18:47:08',
    'Low notes at dusk',
    'A rising note gives way to a string of low pulses.',
    47,
    80,
  ],
  [
    'Northern Cardinal',
    'Nov 19',
    '08:54:09',
    'A bright morning pulse',
    'Short, high notes cut through a steady hum.',
    77,
    105,
  ],
  [
    'Canada Goose',
    'Nov 21',
    '12:25:05',
    'A flurry at midday',
    'Eighty-three goose detections in just 17 minutes.',
    40,
    76,
  ],
];
let feature = 0,
  heroPlayer;
function chapter(i, meta) {
  feature = i;
  const [name, date, time, title, intro, a, b] = chapters[i];
  $('chapterImage').src =
    '/projects/hamilton/assets/' + ['dusk', 'dusk', 'morning', 'noon'][i] + '.jpg';
  $('chapterStamp').textContent = name + ' · ' + date + ' · ' + time;
  $('dayHeading').textContent = title;
  $('hook').textContent = intro;

  $('visitHour').href =
    '/projects/hamilton/explore/?hour=' +
    ['2026-10-14', '2026-11-24', '2026-11-19', '2026-11-21'][i] +
    'T' +
    time.slice(0, 2) +
    '#window';
  [...$('chapters').children].forEach((button, j) => button.setAttribute('aria-pressed', i === j));
  const [h, m, s] = time.split(':').map(Number);
  heroPlayer.load(i, h * 3600 + m * 60 + s, a, b, meta[i]);

  if (archive) selectRidge(i, chapterBin(i));
}
function findDate(date) {
  return days.findIndex((d) => dayText(d) === date);
}
async function startAudio() {
  const meta = await fetch('/projects/hamilton/assets/reels.json').then((r) => r.json());
  heroPlayer = makePlayer($('mainPlayer'));
  chapters.forEach(([name, date, time], i) => {
    const b = el('button', undefined, 'chapter'),
      text = el('div');
    text.append(el('strong', name), el('small', date + ' · ' + time.slice(0, 5)));
    b.append(el('i', pad(i + 1)), text);
    b.onclick = () => chapter(i, meta);
    $('chapters').append(b);
  });
  chapter(0, meta);
}
// Build the station clock and effort once per snapshot.
let archive,
  days,
  effort,
  labels,
  byName,
  mode = 'hour',
  selected = 'Eastern Screech Owl',
  cursor = null,
  active = 0;
const baseVoices = chapters.map((c) => c[0]).concat(['Blue Jay', 'American Woodcock']);
const studyVoices = ['Cedar Waxwing', 'Swamp Sparrow', 'Golden-crowned Kinglet', 'Common Starling'];
let voices = baseVoices;
const palette = [
  '#f2ba79',
  '#c8acd9',
  '#ed8d7b',
  '#9ad6d2',
  '#80b4e8',
  '#b3c783',
  '#ffda70',
  '#5cd7c1',
  '#eca5ce',
  '#ada9ff',
];
const pretty = (t) => dayText(Math.floor(t / 86400)) + ' ' + clock(t);
let stamp, day, hour, minute;
// The two charts can refresh independently while new recordings arrive.
function recordingView(data) {
  const stamp = (r) => data.files[r[0]].epoch + r[1];
  const day = (r) => Math.floor(stamp(r) / 86400);
  const hour = (r) => Math.floor(stamp(r) / 3600) % 24;
  const minute = (r) => Math.floor(stamp(r) / 60);
  const low = Date.parse(data.scope.start) / 1000,
    high = Date.parse(data.scope.stop) / 1000;
  let seconds = 0;
  for (const [fid, f] of Object.entries(data.files)) {
    f.id = fid;
    f.epoch = Date.parse(f[0] + 'Z') / 1000;
    seconds += f[1];
  }
  if (!seconds) throw Error('No recordings');
  const first = Math.floor(low / 86400);
  const days = Array.from({ length: Math.ceil(high / 86400) - first }, (_, i) => first + i);
  const effort = days.map(() => Array(24).fill(0));
  for (const f of Object.values(data.files)) {
    const end = f.epoch + f[1];
    for (let t = f.epoch; t < end;) {
      const next = Math.min(end, (Math.floor(t / 3600) + 1) * 3600);
      effort[Math.floor(t / 86400) - first][Math.floor(t / 3600) % 24] += (next - t) / 60;
      t = next;
    }
  }
  const labels = data.labels
    .filter((a) => a[2] === 'Aves')
    .map(([name, sci, taxon, rows, hist]) => ({ name, sci, taxon, rows, hist }));
  const byName = new Map(labels.map((a) => [a.name, a]));
  return {
    archive: data,
    stamp,
    day,
    hour,
    minute,
    days,
    effort,
    labels,
    byName,
    low,
    high,
    seconds,
    first,
  };
}
function prepare(data) {
  const view = recordingView(data);
  const { first, low, high, seconds } = view;
  if (mode === 'day' && cursor !== null && days) cursor += (days[0] - first) * 24;
  ({ archive, stamp, day, hour, minute, days, effort, labels, byName } = view);
  $('updated').textContent = '';
  if (page === 'day') {
    refreshVoices();
    prepareMornings();
    window.archiveMotion?.charts();
    return;
  }
  window.station?.update(data.scope);
  $('period').textContent =
    dayText(first) +
    ' – ' +
    dayText(days.at(-1)) +
    ', 2026 · ' +
    (seconds / 3600).toFixed(1) +
    ' hours recorded';
  setupTools(low, high);
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
// Clock profiles pool the same five minutes across dates. The archive view
// keeps each recorded hour separate, including gaps within a partial day.
let ridges,
  rawView = false;
const binSize = () => (mode === 'hour' ? 5 : 60);
const binOf = (m) => (mode === 'hour' ? Math.floor((m % 1440) / 5) : Math.floor(m / 60) - days[0] * 24);
function binLabel(j, clockOnly = mode === 'hour') {
  const minuteOfDay = (j * binSize()) % 1440;
  const hm = (t) => (t === 1440 ? '24:00' : pad(Math.floor(t / 60)) + ':' + pad(t % 60));
  return (
    (clockOnly ? '' : dayText(days[Math.floor(j / 24)]) + ' · ') +
    hm(minuteOfDay) +
    '–' +
    hm(minuteOfDay + binSize())
  );
}
function chapterBin(i) {
  const [, date, time] = chapters[i],
    [h, m] = time.split(':').map(Number);
  return mode === 'hour' ? h * 12 + Math.floor(m / 5) : Math.max(0, findDate(date)) * 24 + h;
}
function ridgeData() {
  const clock = mode === 'hour',
    n = clock ? 288 : days.length * 24,
    step = binSize() * 60;
  const minutes = Array(n).fill(0);
  if (clock) {
    for (const f of Object.values(archive.files)) {
      const end = f.epoch + f[1];
      for (let t = f.epoch; t < end;) {
        const next = Math.min(end, (Math.floor(t / step) + 1) * step);
        minutes[binOf(Math.floor(t / 60))] += (next - t) / 60;
        t = next;
      }
    }
  } else effort.flat().forEach((v, j) => (minutes[j] = v));
  const usable = minutes.map((v) => v >= (clock ? 5 : 55));
  // Smooth the counts and effort together. Never borrow across a missing
  // hour. Only the clock profile is periodic at midnight.
  // A 3-minute width gives the adjacent five-minute bins less weight,
  // preserving short peaks without changing the observation intervals.
  const sigma = clock ? 3 / binSize() : 12;
  const weights = Array.from({ length: Math.ceil(3 * sigma) + 1 }, (_, d) =>
    Math.exp(-0.5 * (d / sigma) ** 2),
  );
  function rate(counts, j) {
    if (!usable[j]) return null;
    let hits = counts[j],
      time = minutes[j];
    if (!rawView)
      for (const direction of [-1, 1]) {
        for (let d = 1; d < weights.length; d++) {
          let k = j + direction * d;
          if (clock) k = (k + n) % n;
          if (!usable[k]) break;
          hits += weights[d] * counts[k];
          time += weights[d] * minutes[k];
        }
      }
    return (hits * 60) / time;
  }
  const rows = voices.map((name) => {
    const counts = archive.profiles?.[name]?.[clock ? 0 : 1] || Array(n).fill(0);
    if (!archive.profiles) {
      const distinct = new Set((byName.get(name)?.rows || []).filter((r) => r[2] >= 65000).map(minute));
      for (const m of distinct) counts[binOf(m)]++;
    }
    const values = counts.map((_, j) => rate(counts, j));
    const max = Math.max(0, ...values);
    return { counts, values, max, peak: values.indexOf(max) };
  });
  return { rows, n, minutes, usable };
}
// Reuse the four raw/smoothed day/year charts until the next archive refresh.
const ridgeViews = new Map();
let ridgeLocked = false,
  ridgeFrame = 0,
  ridgeControls = [];
function cancelRidgeMove() {
  if (ridgeFrame) cancelAnimationFrame(ridgeFrame);
  ridgeFrame = 0;
}
function refreshVoices() {
  const previous = voices[active];
  voices = baseVoices.concat(studyVoices.filter((name) => archive.profiles?.[name]));
  active = Math.max(0, voices.indexOf(previous));
  document.querySelector('#patterns .eyebrow').textContent = voices.length + ' voices · 2026';
  ridgeViews.clear();
  drawRidges();
}
function drawRidges() {
  const key = mode + ':' + rawView;
  const cached = ridgeViews.get(key);
  cancelRidgeMove();
  ridgeLocked = false;
  if (cached && cached.narrow === innerWidth < 640) {
    ridges = cached.ridges;
    ridgeControls = cached.controls;
    $('ridges').replaceChildren(...cached.nodes);
    for (const [id, value] of cached.text) $(id).textContent = value;
    $('hourly').setAttribute('aria-pressed', mode === 'hour');
    $('daily').setAttribute('aria-pressed', mode === 'day');
    $('rawView').setAttribute('aria-pressed', rawView);
    selectRidge(active, cursor ?? chapterBin(feature));
    return;
  }
  const isHour = mode === 'hour';
  $('hourly').setAttribute('aria-pressed', isHour);
  $('daily').setAttribute('aria-pressed', !isHour);
  $('chartTitle').textContent = isHour ? 'A day in the forest' : 'Across 2026';
  ridges = ridgeData();
  const { n, rows, usable } = ridges;
  const when = (i) => {
    const j = rows[i].peak;
    return isHour ? binLabel(j).slice(0, 5) : dayText(days[Math.floor(j / 24)]);
  };
  const [a, b] = isHour ? [0, 2] : [1, 3];
  $('summary').textContent =
    rows[a].max && rows[b].max
      ? voices[a] +
        ' matches peak ' +
        (isHour ? 'around ' : 'on ') +
        when(a) +
        '. ' +
        voices[b] +
        ' matches peak ' +
        (isHour ? 'around ' : 'on ') +
        when(b) +
        '.'
      : 'Select a row to inspect a recording interval.';
  $('rawView').setAttribute('aria-pressed', rawView);
  $('resolution').textContent =
    (isHour ? '5 min · 2026' : '1 hour · each date') + (rawView ? ' · observed' : ' · smoothed');
  $('legend').textContent =
    'Ticks below the line mark intervals with matches. Each row has its own scale. Numbers show minutes with a BirdNET match per recorded hour. Each minute counts once at a score of 0.65 or higher. ' +
    (isHour
      ? 'We pool the same five minutes across dates and smooth around the clock, including across midnight, with a 3-minute Gaussian width.'
      : 'We smooth successive hours with a 12-hour Gaussian width. Stripes mark hours with less than 55 minutes of audio. The line stops at gaps.') +
    ' Nearby observations carry more weight. Select Raw to see the unsmoothed rates.';
  const axis = el('div', undefined, 'axis'),
    ticks = el('div');
  const step = isHour
    ? innerWidth < 640
      ? 72
      : 36
    : 24 * Math.ceil(days.length / (innerWidth < 640 ? 3 : 7));
  for (let j = 0; j < n; j += step) {
    if (j > 0 && n - j < step * 0.46) break;
    const tick = el(
      'span',
      isHour ? pad(j / 12) + (innerWidth < 640 ? '' : ':00') : dayText(days[j / 24]),
    );
    tick.style.left = (j / n) * 100 + '%';
    ticks.append(tick);
  }
  axis.append(el('div', isHour ? 'Clock' : 'Date'), ticks, el('b', 'min/h'));
  $('ridges').replaceChildren(axis);
  ridgeControls = [];
  $('ridges').onpointerleave = () => {
    ridgeLocked = false;
    cancelRidgeMove();
  };
  rows.forEach(({ values, counts, max, peak }, i) => {
    const b = el('button', undefined, 'ridge'),
      color = palette[i];
    const x = (j) => ((j + 0.5) * 1000) / n,
      y = (v) => 55 - (v / (max || 1)) * 48;
    let lines = '',
      areas = '',
      line = '',
      start = 0,
      marks = '',
      gaps = '';
    // Connect actual estimates by straight segments. No spline-generated peaks.
    values.forEach((v, j) => {
      const left = (1000 * j) / n;
      if (!usable[j]) {
        if (j && !usable[j - 1]) return;
        let end = j + 1;
        while (end < n && !usable[end]) end++;
        gaps +=
          '<rect x="' +
          left +
          '" width="' +
          (1000 * (end - j)) / n +
          '" height="60" fill="url(#h' +
          i +
          ')"/>';
        return;
      }
      if (!rawView && counts[j]) marks += 'M' + x(j).toFixed(2) + ' 60v-3';
      if (rawView) {
        if (v) areas += 'M' + left + ' 55V' + y(v) + 'h' + 1000 / n + 'V55Z';
        return;
      }
      if (!line) {
        start = left;
        line = 'M' + left + ' ' + y(v);
      }
      line += ' L' + x(j).toFixed(2) + ' ' + y(v).toFixed(2);
      if (!usable[j + 1]) {
        const end = ((j + 1) * 1000) / n;
        line += ' H' + end;
        areas += line + ' V55 H' + start + ' Z ';
        lines += line + ' ';
        line = '';
      }
    });
    b.innerHTML =
      '<span>' +
      voices[i] +
      '</span><span class="ridgePlot"><svg viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true">' +
      '<defs><linearGradient id="g' +
      i +
      '" x2="0%" y2="100%"><stop stop-color="' +
      color +
      '" stop-opacity=".7"/><stop offset="1" stop-color="' +
      color +
      '" stop-opacity=".07"/></linearGradient><pattern id="h' +
      i +
      '" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="#36505a"/></pattern></defs>' +
      (isHour ? '<path fill="#10232e" d="M0 0H291.67V55H0ZM708.33 0H1000V55H708.33Z"/>' : '') +
      gaps +
      '<path d="M0 55H1000" stroke="#33434a"/><path d="' +
      areas +
      '" fill="' +
      (rawView ? color : 'url(#g' + i + ')') +
      '"/>' +
      '<path d="' +
      lines +
      '" fill="none" stroke="' +
      color +
      '" stroke-width="1.9" vector-effect="non-scaling-stroke"/>' +
      '<path d="' +
      marks +
      '" stroke="' +
      color +
      '" opacity=".66" vector-effect="non-scaling-stroke"/></svg>' +
      '<span class="ridgeCursor" aria-hidden="true"><i style="background:' +
      color +
      '"></i></span></span><span class="tag"></span>';
    const plot = b.querySelector('.ridgePlot'),
      band = b.querySelector('.ridgeCursor');
    ridgeControls.push({ b, band, dot: band.firstChild, tag: b.querySelector('.tag') });
    function locate(x) {
      const box = plot.getBoundingClientRect();
      if (x < box.left || x > box.right) return Math.max(0, peak);
      return Math.min(n - 1, Math.floor((n * (x - box.left)) / box.width));
    }
    // A fast pointer may cross multiple rows before the next screen refresh.
    b.onpointermove = (e) => {
      if (e.pointerType !== 'mouse' || (ridgeLocked && !(e.buttons & 1))) return;
      cancelRidgeMove();
      const x = e.clientX;
      ridgeFrame = requestAnimationFrame(() => {
        ridgeFrame = 0;
        const j = locate(x);
        if (i !== active || j !== cursor) selectRidge(i, j);
      });
    };
    b.onclick = (e) => {
      ridgeLocked = true;
      selectRidge(i, e.detail ? locate(e.clientX) : cursor);
    };
    b.onkeydown = (e) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        selectRidge(i, cursor + (e.key === 'ArrowLeft' ? -1 : 1));
      }
    };
    $('ridges').append(b);
  });
  ridgeViews.set(key, {
    ridges,
    controls: ridgeControls,
    narrow: innerWidth < 640,
    nodes: [...$('ridges').children],
    text: ['chartTitle', 'summary', 'resolution', 'legend'].map((id) => [id, $(id).textContent]),
  });
  selectRidge(active, cursor ?? chapterBin(feature));
}
function selectRidge(i, j) {
  if (!ridges) return;
  const { rows, n, minutes, usable } = ridges;
  active = i;
  cursor = Math.max(0, Math.min(n - 1, j));
  cancelRidgeMove();
  const left = ((cursor + 0.5) * 100) / n + '%';
  ridgeControls.forEach(({ b, band, dot, tag }, k) => {
    const { values, max } = rows[k],
      v = values[cursor];
    if (b.classList.contains('active') !== (k === i) || !b.hasAttribute('aria-pressed')) {
      b.classList.toggle('active', k === i);
      b.setAttribute('aria-pressed', i === k);
    }
    band.style.left = left;
    dot.hidden = v === null;
    if (v !== null) dot.style.top = ((55 - (48 * v) / (max || 1)) * 100) / 60 + '%';
    const text = v === null ? '—' : v === 0 ? '0' : v < 0.1 ? '<0.1' : v.toFixed(1);
    if (tag.textContent !== text) tag.textContent = text;
  });
  const count = rows[i].counts[cursor];
  $('point').textContent = binLabel(cursor) + ' · ' + voices[i];
  $('detailCount').textContent = usable[cursor]
    ? count + ' of ' + Math.round(minutes[cursor]) + ' recorded minutes had a match'
    : 'Incomplete recording';
  const canJump = !!(count && usable[cursor]);
  const jump = $('jump'),
    label = canJump ? 'Open recordings →' : 'No clips here';
  if (jump.disabled === canJump) jump.disabled = !canJump;
  if (jump.textContent !== label) jump.textContent = label;
  $('backBin').disabled = cursor === 0;
  $('nextBin').disabled = cursor === n - 1;
}
if (page === 'day') {
  function redraw() {
    if (archive) {
      drawRidges();
      window.archiveMotion?.charts('ridges');
    }
  }
  for (const [button, kind] of [
    ['hourly', 'hour'],
    ['daily', 'day'],
  ])
    $(button).onclick = () => {
      if (mode === kind) return;
      const previous = cursor;
      mode = kind;
      cursor = active === feature ? chapterBin(feature) : kind === 'hour' ? (previous % 24) * 12 : null;
      redraw();
      if (kind === 'day' && feature !== active && ridges) selectRidge(active, ridges.rows[active].peak);
    };
  $('rawView').onclick = () => {
    rawView = !rawView;
    redraw();
  };
  $('nextBin').onclick = () => selectRidge(active, cursor + 1);
  $('backBin').onclick = () => selectRidge(active, cursor - 1);
  $('jump').onclick = () => {
    if (!ridges || $('jump').disabled) return;
    const lo = mode === 'hour' ? cursor * 5 : days[0] * 1440 + cursor * 60,
      hi = lo + binSize();
    // Capture the interval, so switching views cannot alter the library filter.
    const absolute = mode === 'day';
    const query = new URLSearchParams({
      bird: voices[active],
      lo,
      hi,
      absolute: +absolute,
      label: binLabel(cursor),
    });
    location.href = '/projects/hamilton/explore/?' + query + '#library';
  };
}
let timeFilter = null,
  visible = [],
  clipRequest;
if (page === 'explorer') {
  for (let i = 10; i <= 95; i += 5)
    $('threshold').append(new Option((i / 100).toFixed(2), i, false, i === 65));
}
function choose(name, range = null) {
  selected = name;
  timeFilter = range;
  $('threshold').value = '65';
  $('geo').value = 'any';
  $('rank').checked = false;
  $('search').value = '';
  filter();
}
// Keep the search index and response cache scoped to the current live snapshot.
let indexedLabels, searchIndex, ranked, rankKey, listFrame, calendarDays, calendarCells;
const clipPages = new Map();
let activePage = null;
function filter() {
  if (!archive) return;
  const base = (+$('threshold').value / 5) * 6,
    geo = $('geo').value,
    top = $('rank').checked,
    q = $('search').value.toLowerCase().trim();
  if (indexedLabels !== labels) {
    indexedLabels = labels;
    searchIndex = labels.map((a) => ({ ...a, query: (a.name + ' ' + a.sci).toLowerCase(), count: 0 }));
    rankKey = null;
    activePage = null;
    clipPages.clear();
  }
  const key = base + ':' + geo + ':' + top;
  if (key !== rankKey) {
    rankKey = key;
    ranked = [];
    for (const a of searchIndex) {
      let count = 0;
      for (let i = 0; i < (top ? 3 : 6); i++) {
        if (geo === 'any' || ['local', 'rare', 'unknown'][i % 3] === geo) count += a.hist[base + i];
      }
      a.count = count;
      if (count) ranked.push(a);
    }
    ranked.sort((a, b) => b.count - a.count);
  }
  visible = q ? ranked.filter((a) => a.query.includes(q)) : ranked;
  $('count').textContent =
    fmt(visible.length) + ' bird labels · ' + fmt(sum(visible.map((a) => a.count))) + ' detections';
  $('empty').hidden = !!visible.length;
  document.querySelector('.librarygrid').hidden = !visible.length;
  cancelAnimationFrame(listFrame);
  if (!visible.length) {
    clipRequest?.abort();
    activePage = null;
    return;
  }
  let index = visible.findIndex((a) => a.name === selected);
  if (index === -1) {
    selected = visible[0].name;
    timeFilter = null;
    index = 0;
  }

  // Render the viewport and selection first. Fill the remaining native buttons
  // between frames, cancelling obsolete work on the next keystroke.
  const list = $('names');
  let cursor = 0;
  function append(end) {
    const frag = document.createDocumentFragment();
    for (; cursor < Math.min(end, visible.length); cursor++) {
      const a = visible[cursor];
      let button = a.button;
      if (!button) {
        a.button = button = el('button');
        button.append(el('span', a.name), el('small'));
        button.onclick = () => {
          selected = a.name;
          timeFilter = null;
          focusLabel();
        };
      }
      button.setAttribute('aria-pressed', false);
      if (a.renderedCount !== a.count) {
        button.lastChild.textContent = fmt(a.count);
        a.renderedCount = a.count;
      }
      frag.append(button);
    }
    list.append(frag);
    if (cursor < visible.length) listFrame = requestAnimationFrame(() => append(cursor + 96));
  }
  list.replaceChildren();
  append(index + 24);
  focusLabel();
}
function focusLabel() {
  const index = visible.findIndex((a) => a.name === selected);
  if (index < 0) return;
  const a = visible[index],
    list = $('names');
  const current = list.querySelector('[aria-pressed="true"]');
  const button = list.children[index];
  if (button !== current) {
    current?.setAttribute('aria-pressed', false);
    button.setAttribute('aria-pressed', true);
    if (!index) {
      list.scrollTop = 0;
      list.scrollLeft = 0;
    } else {
      const box = list.getBoundingClientRect(),
        rect = button.getBoundingClientRect();
      if (rect.top < box.top || rect.bottom > box.bottom) list.scrollTop += rect.top - box.top;
      if (rect.left < box.left || rect.right > box.right) list.scrollLeft += rect.left - box.left;
    }
  }
  if ($('species').textContent !== a.name) {
    $('species').textContent = a.name;
    $('sci').textContent = [a.sci, a.taxon].filter(Boolean).join(' · ');
  }
  showClips();
}
function calendar(t) {
  const daily = t.daily.slice(days[0] - t.first);
  const max = Math.max(...daily, 1);
  $('fact').textContent =
    fmt(t.total) +
    ' active minutes across ' +
    daily.filter(Boolean).length +
    ' dates. Striped bars mark days with less than 22 hours recorded.';
  // Dates and recording effort change only when a new archive arrives.
  if (calendarDays !== days) {
    calendarDays = days;
    $('first').textContent = dayText(days[0]);
    $('last').textContent = dayText(days.at(-1));
    calendarCells = days.map((d, i) => {
      const hours = sum(effort[i]) / 60;
      const button = el('button', undefined, hours < 22 ? 'partial' : ''),
        bar = el('span');
      button.append(bar);
      button.disabled = !hours;
      button.onclick = () => {
        timeFilter =
          timeFilter?.mode === 'day' && timeFilter.value === d ? null : { mode: 'day', value: d };
        focusLabel();
      };
      return { button, bar, day: dayText(d), hours: hours ? hours.toFixed(1) : null };
    });
    $('calendar').replaceChildren(...calendarCells.map((cell) => cell.button));
  }
  const picked = timeFilter?.mode === 'day' ? timeFilter.value : null;
  calendarCells.forEach((cell, i) => {
    const n = daily[i],
      pressed = days[i] === picked;
    if (cell.pressed !== pressed) {
      cell.pressed = pressed;
      cell.button.setAttribute('aria-pressed', pressed);
    }
    if (cell.minutes === n && (!n || cell.max === max)) return;
    cell.bar.style.height = (n ? Math.max(3, (n / max) * 100) : 0) + '%';
    if (cell.minutes !== n) {
      cell.button.title =
        cell.day +
        (cell.hours
          ? ' · ' + n + ' active min · ' + cell.hours + ' h recorded'
          : ' · No audio analyzed');
      cell.button.setAttribute('aria-label', cell.button.title);
    }
    cell.minutes = n;
    cell.max = max;
  });
}
async function showClips(append = false) {
  const a = visible.find((a) => a.name === selected);
  if (!a) return;
  const params = new URLSearchParams({
    name: a.name,
    maxFile: archive.maxFile,
    score: $('threshold').value,
    geo: $('geo').value,
    top: +$('rank').checked,
    sort: $('sort').value,
    offset: append ? a.hits.length : 0,
    size: append ? 12 : 8,
  });
  if (timeFilter?.mode === 'day') params.set('day', timeFilter.value);
  if (timeFilter?.mode === 'interval') {
    params.set('lo', timeFilter.lo);
    params.set('hi', timeFilter.hi);
    params.set('absolute', +timeFilter.absolute);
  }
  const key = params.toString();
  // A narrower name query often leaves the same bird selected. Keep its
  // existing clips and pending request instead of restarting on every key.
  if (!append && key === activePage) return;
  activePage = append ? null : key;
  clipRequest?.abort();
  const controller = (clipRequest = new AbortController());
  let t = clipPages.get(key);
  $('clear').hidden = !timeFilter;
  $('more').disabled = true;
  if (!append && !t) {
    $('clips').replaceChildren();
    $('matches').textContent = 'Finding recordings…';
    $('fact').textContent = '';
    $('calendar').inert = true;
  }
  try {
    if (!t) {
      t = await forestArchive.query('library', Object.fromEntries(params), controller.signal);
      if (controller.signal.aborted) return;
      if (clipPages.size >= 32) clipPages.delete(clipPages.keys().next().value);
      clipPages.set(key, t);
    }
    if (!append) {
      $('clips').replaceChildren();
      calendar(t);
    }
    a.hits = append ? a.hits.concat(t.hits) : t.hits;
    $('matches').textContent =
      fmt(t.matched) +
      ' windows' +
      (timeFilter
        ? ' · ' + (timeFilter.mode === 'day' ? dayText(timeFilter.value) : timeFilter.label)
        : '');
    $('more').hidden = t.matched <= a.hits.length;
    $('clips').append(...t.hits.map((r) => clipElement(a, r)));
  } catch (error) {
    if (!controller.signal.aborted) {
      activePage = null;
      $('matches').textContent = 'Could not load clips. Select a bird to retry.';
    }
  } finally {
    if (!controller.signal.aborted) {
      $('more').disabled = false;
      $('calendar').inert = false;
    }
  }
}
function clipElement(a, r) {
  const f = archive.files[r[0]],
    box = el('div', undefined, 'clip'),
    b = el('button', undefined, 'listen'),
    when = dayText(day(r)) + ' · ' + clock(stamp(r));
  b.innerHTML = icon(true, 15);
  b.setAttribute('aria-label', 'Play ' + a.name + ' ' + when);
  b.onclick = () => playWindow(f, r, a.name, when);
  const info = el('div', when);
  info.append(
    el(
      'div',
      'Rank ' + r[3] + ' · ' + (r[4] === null ? 'No range model' : 'Geo ' + (r[4] / 10000).toFixed(3)),
      'time',
    ),
  );
  const link = el('a', 'Archive ↗');
  link.target = '_blank';
  link.rel = 'noopener';
  link.href = f[3];
  box.append(b, info, el('span', (r[2] / 100000).toFixed(3), 'score'));
  if (f[8] && r[2] >= 65000 && r[1] + 3 <= f[1]) {
    const similar = el('button', 'Similar', 'echoLink');
    similar.setAttribute('aria-label', 'Find sounds similar to ' + a.name + ' ' + when);
    similar.onclick = () => openEcho(r[0], r[1]);
    box.append(similar);
  }
  box.append(link);
  return box;
}
let clipEnd = 0,
  playerGeneration = 0;
function stopStream() {
  playerGeneration++;
  stream.onpause = stream.onended = stream.ontimeupdate = stream.onerror = null;
  stream.pause();
  stream.removeAttribute('src');
  stream.load();
  $('dock').hidden = true;
}
function playWindow(f, r, name, when, length = 3, next = null, copy = null) {
  silence();
  const gen = playerGeneration;
  $('dock').hidden = false;
  $('playing').textContent = name;
  $('now').textContent = 'Loading · ' + when;
  const original = f[2] + '#t=' + r[1];
  let start = copy ? 0 : r[1];
  let epoch = f.epoch + (copy ? r[1] : 0);
  const end = Math.min(f[1], r[1] + length);
  clipEnd = copy ? end - r[1] : end;
  $('source').href = f[2] + '#t=' + r[1] + ',' + end;
  const fail = () => {
    if (gen === playerGeneration) $('now').textContent = 'Audio unavailable · open source';
  };
  stream.onerror = fail;
  stream.onplaying = () => {
    $('pauseStream').textContent = 'Pause';
    $('now').textContent = when + ' · playing';
  };
  stream.onpause = () => {
    $('pauseStream').textContent = 'Resume';
    $('now').textContent = when;
  };
  const seek = $('streamSeek');
  seek.value = 0;
  seek.max = clipEnd - start;
  seek.oninput = () => {
    stream.currentTime = start + Number(seek.value);
  };
  let advanced = false;
  function finish() {
    if (gen !== playerGeneration || advanced) return;
    advanced = true;
    stream.pause();
    if (next) next();
  }
  stream.onended = finish;
  stream.ontimeupdate = () => {
    if (gen !== playerGeneration || stream.readyState < 1) return;
    seek.value = stream.currentTime - start;
    if (stream.currentTime >= clipEnd - 0.015) finish();
    else if (!stream.paused) $('now').textContent = pretty(epoch + stream.currentTime) + ' · playing';
  };
  stream.src = copy || original;
  $('pauseStream').textContent = 'Pause';
  stream.play().catch(() => {
    if (gen === playerGeneration) fail();
  });
  $('replay').onclick = () => playWindow(f, r, name, when, length, next, copy);
  $('pauseStream').onclick = () => {
    if (!stream.paused) return stream.pause();
    if (stream.currentTime >= clipEnd - 0.1) return $('replay').click();
    stream.play().catch(fail);
  };
}
$('close').onclick = stopStream;
if (page === 'explorer') {
  $('reset').onclick = () => choose(chapters[feature][0]);
  $('clear').onclick = () => {
    timeFilter = null;
    focusLabel();
  };
  $('sort').onchange = () => showClips();
  $('more').onclick = () => showClips(true);
  for (const key of ['threshold', 'geo', 'rank']) $(key).onchange = filter;
  $('search').oninput = () => {
    timeFilter = null;
    filter();
  };
}
let loading = false;
async function update() {
  if (archive || loading) return;
  loading = true;
  try {
    const snapshot = await forestArchive.view(page);
    prepare(snapshot);
    document.dispatchEvent(new Event('archive-ready'));
  } catch (error) {
    console.error(error);
    $('updated').textContent = 'Could not load all archive data. Refresh to try again.';
  } finally {
    loading = false;
  }
}
// Defer chart data until the reader approaches each section. A direct
// link must also work before the browser has laid out the rows above it.
function whenNear(id, start) {
  const section = $(id);
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) run();
    },
    { rootMargin: '800px' },
  );
  function run() {
    observer.disconnect();
    window.removeEventListener('hashchange', follow);
    start();
  }
  function follow() {
    const target = $(location.hash.slice(1));
    if (target && section.contains(target)) run();
  }
  observer.observe(section);
  window.addEventListener('hashchange', follow);
  follow();
}
// Rows above the requested chapter can appear after native fragment scrolling.
// Keep the target in view only until the reader takes control.
function followLandingAnchor() {
  if (location.hash === '#hero') history.replaceState(null, '', '#day');
  const target = $(location.hash.slice(1));
  if (!target || !target.closest('#day,#migration')) return;
  if (target.closest('#dailyMigration')) $('dailyMigration').open = true;
  const controller = new AbortController();
  const observer = new ResizeObserver(() =>
    target.scrollIntoView({ behavior: 'instant', block: 'start' }),
  );
  observer.observe($('top'));
  const timer = setTimeout(stop, 8000);
  function stop() {
    clearTimeout(timer);
    observer.disconnect();
    controller.abort();
  }
  for (const event of ['hashchange', 'pointerdown', 'touchstart', 'wheel', 'keydown']) {
    window.addEventListener(event, stop, { signal: controller.signal, passive: true, capture: true });
  }
}
document.addEventListener('DOMContentLoaded', async () => {
  if (page === 'day') {
    followLandingAnchor();
    window.addEventListener('hashchange', followLandingAnchor);
    whenNear('day', () => {
      startAudio().catch(() => {
        $('mainPlayer').textContent = 'Recording unavailable';
      });
      update();
    });
    whenNear('migration', () => {
      $('migrationImage').src = '/projects/hamilton/assets/noon.jpg';
      updateMigration();
    });
    return;
  }
  if (currentTool === 'map') await showSoundMap();
  else update();
});

// The device clock stays on Eastern Standard Time. All solar and weather
// dates use that same UTC−5 clock, even during civil daylight saving time.
let pickedMorning,
  relativeDawn = false;
const dawnChoices = [
  'Blue Jay',
  'Cedar Waxwing',
  'Golden-crowned Kinglet',
  'Swamp Sparrow',
  'Great Horned Owl',
];
const morningData = new Map();
function prepareMornings() {
  const picker = $('dawnBird'),
    previous = picker.value;
  morningData.clear();
  const covered = days.filter((d, i) => effort[i].slice(3, 11).every((n) => n >= 59));
  // Compare first qualifying minutes only on dates shared by both birds.
  for (const name of ['Northern Cardinal', ...dawnChoices]) {
    const rows = archive.dawnRows?.[name] || byName.get(name)?.rows || [];
    const counts = new Map(),
      first = new Map(),
      single = new Map(),
      best = new Map();
    for (const r of rows) {
      if (r[2] < 65000 || hour(r) < 3 || hour(r) >= 11) continue;
      const m = minute(r),
        d = day(r);
      single.set(d, Math.min(single.get(d) ?? Infinity, m));
      counts.set(m, (counts.get(m) || 0) + 1);
      if (counts.get(m) === 2) first.set(d, Math.min(first.get(d) ?? Infinity, m));
      if (!best.has(m) || best.get(m)[2] < r[2]) best.set(m, r);
    }
    morningData.set(name, { first, single, best });
  }
  const cardinal = morningData.get('Northern Cardinal');
  const options = [];
  for (const name of dawnChoices) {
    const other = morningData.get(name);
    other.pairs = covered
      .filter((d) => cardinal.first.has(d) && other.first.has(d))
      .map((d) => {
        const conditions = archive.conditions?.[new Date(d * 86400000).toISOString().slice(0, 10)];
        return {
          d,
          c: cardinal.first.get(d) % 1440,
          j: other.first.get(d) % 1440,
          sun: conditions?.sunrise,
          weather: conditions?.hours[8],
        };
      });
    if (other.pairs.length) options.push(new Option(name, name));
  }
  picker.replaceChildren(...options);
  picker.parentElement.hidden = options.length < 2;
  $('dawn').hidden = !options.length;
  if (!options.length) return;
  if (options.some((o) => o.value === previous)) picker.value = previous;
  picker.onchange = () => drawMorning();
  drawMorning();
}
function drawMorning() {
  const other = $('dawnBird').value,
    names = ['Northern Cardinal', other];
  const times = names.map((name) => morningData.get(name)),
    pairs = times[1].pairs;
  const jay = other === 'Blue Jay';
  document.querySelector('#dawn .key span:nth-child(2)').textContent = other;
  $('jayReferences').hidden = !jay;
  document.querySelector('#dawn .reason h3').textContent = jay
    ? 'Why might the jay come later?'
    : 'How often did each bird register first?';
  document.querySelector('#dawn .reason div p').hidden = !jay;
  const median = (values) => {
    const sorted = values.slice().sort((a, b) => a - b);
    return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
  };
  const earlier = (g, k) => g.filter((p) => (k === 'j' ? p.j < p.c : p.c < p.j)).length;
  const sunny = pairs.filter((p) => p.sun != null);
  $('fromSun').disabled = !sunny.length;
  if (!sunny.length) relativeDawn = false;
  const shown = relativeDawn ? sunny : pairs;
  const offset = (n) => (n === 0 ? 'at sunrise' : Math.abs(n) + ' min ' + (n < 0 ? 'before' : 'after'));
  const gap = median(pairs.map((p) => p.j - p.c));
  const month = (p) => new Date(p.d * 86400000).getUTCMonth() + 1;
  const spring = pairs.filter((p) => month(p) >= 3 && month(p) <= 7);
  const fall = pairs.filter((p) => month(p) === 9);
  const reversal =
    jay &&
    spring.length &&
    fall.length &&
    earlier(spring, 'c') > spring.length / 2 &&
    earlier(fall, 'j') > fall.length / 2;
  document.querySelector('#dawn h2').textContent = reversal
    ? 'September belongs to the Blue Jay'
    : 'Who calls first?';
  $('finding').textContent = reversal
    ? 'From March through July, BirdNET picked up the cardinal first on ' +
      earlier(spring, 'c') +
      ' of ' +
      spring.length +
      ' mornings with both birds. In September the Blue Jay came first on ' +
      earlier(fall, 'j') +
      ' of ' +
      fall.length +
      ', with a median lead of ' +
      median(fall.map((p) => p.c - p.j)) +
      ' minutes.'
    : jay
      ? 'The cardinal registered first on ' +
        earlier(pairs, 'c') +
        ' of ' +
        pairs.length +
        ' mornings with both birds. Switch to minutes from sunrise to see how closely each call follows the light.'
      : 'Across ' +
        pairs.length +
        ' paired mornings, BirdNET first picked up the ' +
        other +
        (gap
          ? ' a median of ' +
            Math.abs(gap) +
            ' minutes ' +
            (gap > 0 ? 'later' : 'earlier') +
            ' than the cardinal.'
          : ' and the cardinal in the same minute at the median.') +
        (other === 'Great Horned Owl'
          ? ' The count starts at 03:00, so an owl may already have been calling overnight.'
          : ' Only mornings with repeated matches for both species count.');
  const ties = pairs.filter((p) => p.c === p.j).length;
  $('variation').textContent =
    'The cardinal registered first on ' +
    earlier(pairs, 'c') +
    ' mornings and the ' +
    other +
    ' on ' +
    earlier(pairs, 'j') +
    '.' +
    (ties ? ' Both registered in the same minute on ' + ties + ' mornings.' : '') +
    (jay
      ? ' The median gap was ' + median(pairs.map((p) => Math.abs(p.j - p.c))) + ' minutes.'
      : ' The chart compares the first qualifying minute each morning, regardless of how many calls followed.');
  const single = pairs.map((p) => times[1].single.get(p.d) - times[0].single.get(p.d));
  $('singleCheck').textContent =
    'If we accept one matching window, the cardinal comes first on ' +
    single.filter((v) => v > 0).length +
    ' of those mornings. The median gap is ' +
    median(single.map(Math.abs)) +
    ' minutes.';
  const fmtTime = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  const at = (p, k) => p[k] - (relativeDawn ? p.sun : 0);
  const marks = shown.flatMap((p) => [at(p, 'j'), at(p, 'c'), p.sun == null ? p.c : at(p, 'sun')]);
  const yearSun = days.map(
    (d) => archive.conditions?.[new Date(d * 86400000).toISOString().slice(0, 10)]?.sunrise,
  );
  if (!relativeDawn) marks.push(...yearSun.filter(Number.isFinite));
  const lo = Math.floor((Math.min(...marks) - 8) / 30) * 30,
    hi = Math.ceil((Math.max(...marks) + 8) / 30) * 30;
  const percent = (m) => (100 * (m - lo)) / (hi - lo);
  const plot = $('dawnPlot'),
    track = $('weatherTrack'),
    count = shown.length;
  plot.replaceChildren();
  track.replaceChildren();
  $('recTime').setAttribute('aria-pressed', !relativeDawn);
  $('fromSun').setAttribute('aria-pressed', relativeDawn);
  $('recTime').onclick = $('fromSun').onclick = (e) => {
    relativeDawn = e.currentTarget.id === 'fromSun';
    drawMorning();
    window.archiveMotion?.refresh('#dawnPlot');
  };
  for (let m = lo; m <= hi; m += hi - lo > 225 ? 60 : 30) {
    const line = el('div', undefined, 'gridline');
    line.append(el('small', relativeDawn ? (m > 0 ? '+' : '') + m : fmtTime(m)));
    line.style.top = percent(m) + '%';
    plot.append(line);
  }
  for (let m = 0; m < 12; m++) {
    const tick = el(
      'span',
      new Date(Date.UTC(2026, m, 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
      'yearTick',
    );
    tick.style.left = ((m + 0.5) * 100) / 12 + '%';
    plot.append(tick);
  }
  const solar = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  solar.setAttribute('viewBox', '0 0 1000 100');
  solar.setAttribute('preserveAspectRatio', 'none');
  solar.setAttribute('aria-hidden', 'true');
  let path = '';
  yearSun.forEach((sun, i) => {
    if (sun == null) return;
    path +=
      (yearSun[i - 1] == null ? 'M' : 'L') +
      ((i + 0.5) * 1000) / days.length +
      ' ' +
      percent(relativeDawn ? 0 : sun) +
      ' ';
  });
  solar.innerHTML =
    '<path d="' +
    path +
    '" fill="none" stroke="#fff2ad" stroke-width="2" vector-effect="non-scaling-stroke"/>';
  plot.append(solar);
  const field = +$('weatherField').value;
  const units = ['°C', ' km/h', ' mm', '%'];
  const value = (p) => p.weather?.[field];
  const numeric = shown.map(value).filter(Number.isFinite);
  const low = Math.floor(Math.min(0, ...numeric)),
    high = Math.ceil(Math.max(1, ...numeric));
  const scale = (v) => (100 * v) / (high - low);
  const baseline = scale(-low);
  if (numeric.length) {
    for (const n of [high, 0]) {
      const axis = el('div', undefined, 'weatherAxis');
      axis.style.bottom = baseline + scale(n) + '%';
      axis.append(el('small', String(n)));
      track.append(axis);
    }
  }
  const describe = (p) => (value(p) == null ? 'No reading' : value(p) + units[field]);
  $('weatherField').onchange = () => {
    drawMorning();
    window.archiveMotion?.refresh('#weatherTrack');
  };
  $('weatherCoverage').textContent =
    numeric.length +
    ' of ' +
    count +
    ' readings' +
    (numeric.length < count ? ' · stripes mark gaps' : '');
  const controls = [[], []];
  let last = -1;
  function select(i) {
    if (last === i) return;
    const p = shown[i];
    pickedMorning = p.d;
    $('earlierMorning').disabled = i === 0;
    $('laterMorning').disabled = i === count - 1;
    $('earlierMorning').onclick = () => select(i - 1);
    $('laterMorning').onclick = () => select(i + 1);
    for (const group of controls) {
      if (last >= 0) {
        group[last].setAttribute('aria-pressed', false);
        group[last].tabIndex = -1;
      }
      group[i].setAttribute('aria-pressed', true);
      group[i].tabIndex = 0;
    }
    last = i;
    $('weatherRead').textContent = dayText(p.d) + ' · ' + describe(p);
    $('morning').textContent = dayText(p.d) + (p.sun == null ? '' : ' · Sunrise ' + fmtTime(p.sun));
    for (const [index, id] of ['cardinal', 'jay'].entries()) {
      const m = index ? p.j : p.c;
      const label = index ? other : 'Cardinal';
      const b = $(id);
      b.replaceChildren(
        el('span', '▶ ' + label),
        el('b', fmtTime(m)),
        el('small', p.sun == null ? '' : offset(m - p.sun)),
      );
      b.onclick = () => {
        const r = times[index].best.get(p.d * 1440 + m);
        window.station?.locate(new Date(stamp(r) * 1000).toISOString().slice(0, 10), hour(r));
        playWindow(archive.files[r[0]], r, names[index], pretty(stamp(r)), 8);
      };
    }
  }
  for (const group of [plot, track]) {
    let locked = false;
    group.onpointerleave = () => {
      locked = false;
    };
    shown.forEach((p, i) => {
      const b = el('button', undefined, group === plot ? 'dawnDay' : 'weatherDay');
      controls[group === plot ? 0 : 1].push(b);
      b.tabIndex = -1;
      b.setAttribute('aria-pressed', false);
      b.dataset.day = p.d;
      b.style.width = 100 / days.length + '%';
      b.style.left = ((p.d - days[0]) * 100) / days.length + '%';
      if (group === plot) {
        b.style.setProperty('--c', percent(at(p, 'c')) + '%');
        b.style.setProperty('--j', percent(at(p, 'j')) + '%');
        b.append(el('b'), el('i'), el('i'));
      } else if (value(p) == null) b.classList.add('absent');
      else {
        const bar = el('i');
        bar.style.height = scale(Math.abs(value(p))) + '%';
        bar.style.bottom = baseline + scale(Math.min(0, value(p))) + '%';
        bar.classList.toggle('below', value(p) < 0);
        b.append(bar);
      }
      b.setAttribute(
        'aria-label',
        dayText(p.d) +
          ', Cardinal ' +
          fmtTime(p.c) +
          ', ' +
          other +
          ' ' +
          fmtTime(p.j) +
          ', ' +
          describe(p),
      );
      b.onclick = b.onfocus = () => {
        locked = true;
        select(i);
      };
      b.onpointerenter = (e) => {
        if (!locked && e.pointerType === 'mouse') select(i);
      };
      b.onkeydown = (e) => {
        const j = i + ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0);
        if (j !== i && shown[j]) {
          e.preventDefault();
          group.querySelectorAll('button')[j].focus({ preventScroll: true });
        }
      };
      group.append(b);
    });
  }
  const previous = shown.findIndex((p) => p.d === pickedMorning);
  const example = reversal ? shown.findIndex((p) => month(p) === 9 && p.j < p.c) : -1;
  select(previous >= 0 ? previous : example >= 0 ? example : count - 1);
}
