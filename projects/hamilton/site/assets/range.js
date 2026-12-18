let viewStart, viewEnd, from, to, fullStart, fullEnd, lastLevels, brushRange;
function listenAcross(low, high, { runs, rms }) {
  const whole = !viewStart || (viewStart === fullStart && viewEnd === fullEnd);
  fullStart = low;
  fullEnd = Math.floor(high);
  if (whole) {
    viewStart = low;
    viewEnd = fullEnd;
  }
  // One timestamp per contiguous run. Missing minutes stay missing at every zoom.

  const binary = atob(rms),
    n = binary.length / 2;
  const times = new Float64Array(n),
    prefix = new Float64Array(n + 1);
  let t = 0,
    k = 0;
  for (let j = 0; j < n; j++) {
    if (k < runs.length && j === runs[k][0]) t = runs[k++][1];
    times[j] = t;
    t += 60;
    const value = binary.charCodeAt(j * 2) + 256 * binary.charCodeAt(j * 2 + 1);
    prefix[j + 1] = prefix[j] + (value >= 32768 ? value - 65536 : value);
  }
  lastLevels = { times, prefix };
  const tape = $('panorama');
  if (!brushRange) {
    from = Date.parse('2026-11-24T18:00:00Z') / 1000;
    to = from + 3600 * 24;
    if (from < low || to > high) {
      from = low;
      to = Math.min(low + 86400, fullEnd);
    }
    brushRange = brush(
      tape,
      (a, b) => {
        from = Math.round(viewStart + a * (viewEnd - viewStart));
        to = Math.round(viewStart + b * (viewEnd - viewStart));
        showBounds();
      },
      rangeSamples,
    );
    $('zoomIn').onclick = () => {
      if (to - from < 20) return;
      zoomTimeline(from, to);
    };
    $('zoomOut').onclick = () => zoomTimeline(fullStart, fullEnd);
    $('sample').disabled = false;
    $('sample').onclick = randomListen;
    tape.addEventListener('pointerdown', finishZoom, true);
    tape.addEventListener('keydown', finishZoom, true);
    $('listenFrom').onclick = () => listenAt(from, to);
    new ResizeObserver(drawTimeline).observe(tape);
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2})$/.exec(
      new URLSearchParams(location.search).get('hour'),
    );
    if (match && archive.scope.recorded[match[1]]?.[Number(match[2])]) {
      window.inspectHour(match[1], Number(match[2]));
      return;
    }
  }
  drawTimeline();
  rangeSamples();
}
// Field notes can start playback without ever opening the timeline.
let fileIndex;
function indexRecordings() {
  const files = Object.values(archive.files).sort((a, b) => a.epoch - b.epoch);
  // File ends can overlap. Prefix maxima let us find the first intersecting
  // file with one binary search even while the selection is being dragged.
  const ends = new Float64Array(files.length);
  files.forEach((f, i) => {
    ends[i] = Math.max(i ? ends[i - 1] : 0, f.epoch + f[1]);
  });
  return { files, ends, source: archive.files };
}
function firstRecording(start, end) {
  if (fileIndex?.source !== archive.files) fileIndex = indexRecordings();
  const { files, ends } = fileIndex;
  let lo = 0,
    hi = files.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ends[mid] <= start) lo = mid + 1;
    else hi = mid;
  }
  return files[lo]?.epoch < end ? files[lo] : null;
}
function showBounds() {
  $('bounds').textContent = pretty(from) + ' → ' + (to === fullEnd ? 'Dec 31 24:00:00' : pretty(to));
  $('zoomIn').disabled = to - from < 20 || (viewStart === from && viewEnd === to);
  $('zoomOut').disabled = viewStart === fullStart && viewEnd === fullEnd;
  const covered = !!firstRecording(from, to);
  $('listenFrom').disabled = !covered;
  $('listenFrom').textContent = covered ? '▶ Play interval' : 'No audio here';
}
let zoomFrame, zoomGoal;
function stopZoom() {
  cancelAnimationFrame(zoomFrame);
  zoomGoal = null;
}
function finishZoom() {
  if (!zoomGoal) return;
  [viewStart, viewEnd] = zoomGoal;
  stopZoom();
  drawTimeline();
}
function zoomTimeline(a, b) {
  stopZoom();
  const left = viewStart,
    right = viewEnd,
    started = performance.now();
  if (
    document.documentElement.classList.contains('still') ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    viewStart = a;
    viewEnd = b;
    drawTimeline();
    return;
  }
  zoomGoal = [a, b];
  const tick = (now) => {
    const t = Math.min(1, Math.max(0, (now - started) / 520));
    const u = 1 - (1 - t) ** 4;
    viewStart = t === 1 ? a : left + (a - left) * u;
    viewEnd = t === 1 ? b : right + (b - right) * u;
    drawTimeline();
    if (t < 1) zoomFrame = requestAnimationFrame(tick);
    else zoomGoal = null;
  };
  zoomFrame = requestAnimationFrame(tick);
}
function drawTimeline() {
  const span = viewEnd - viewStart;
  if (viewStart === fullStart && viewEnd === fullEnd) {
    $('period').textContent =
      dayText(days[0]) +
      ' – ' +
      dayText(days.at(-1)) +
      ', 2026 · ' +
      Object.keys(archive.scope.recorded).length +
      ' days analyzed';
  } else {
    const d = Math.floor(viewStart / 86400),
      last = Math.floor((viewEnd - 0.001) / 86400);
    const size =
      span >= 3600
        ? Number((span / 3600).toFixed(1)) + ' h'
        : span >= 60
          ? Math.round(span / 60) + ' min'
          : Math.round(span) + ' s';
    $('period').textContent =
      dayText(d) + (last === d ? '' : ' – ' + dayText(last)) + ', 2026 · ' + size + ' view';
  }
  const canvas = $('panorama').querySelector('canvas'),
    ctx = canvas.getContext('2d');
  const w = (canvas.width = Math.ceil(canvas.offsetWidth * 2)),
    h = (canvas.height = canvas.offsetHeight * 2);
  if (!w) return;
  const n = Math.min(700, Math.ceil(span / 60)),
    { times, prefix } = lastLevels;
  function lower(t) {
    let lo = 0,
      hi = times.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (times[mid] < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  const v = Array.from({ length: n }, (_, i) => {
    const a = lower(Math.floor(viewStart + (i * span) / n) - 59),
      b = lower(viewStart + ((i + 1) * span) / n);
    return b > a ? (prefix[b] - prefix[a]) / 100 / (b - a) : null;
  });
  const fill = ctx.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, '#ffd899');
  fill.addColorStop(0.45, '#8bcabd');
  fill.addColorStop(1, '#215263');
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#a0dccb';
  ctx.lineWidth = 2;
  let active = false;
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * w;
    if (i === n || v[i] === null) {
      if (active) {
        ctx.lineTo(x, h);
        ctx.closePath();
        ctx.fill();
        active = false;
      }
      continue;
    }
    const near = v.slice(Math.max(i - 1, 0), i + 2).filter((q) => q !== null);
    const value = (v[i] * 2 + sum(near)) / (near.length + 2);
    const y = h * (1 - Math.max(0.05, Math.min(0.98, (value + 48) / 18)));
    if (!active) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x, y);
      active = true;
    }
    ctx.quadraticCurveTo(x, y, x + w / n, y);
  }
  $('rangeAxis').replaceChildren(
    ...[0, 0.25, 0.5, 0.75, 1].map((u) => {
      const t = viewStart + span * u;
      return el(
        'span',
        span > 172800
          ? dayText(Math.floor((t - (u === 1 ? 1 : 0)) / 86400))
          : u === 1 && t % 86400 === 0
            ? '24:00:00'
            : clock(t),
      );
    }),
  );
  brushRange((from - viewStart) / span, (to - viewStart) / span, Math.min(0.5, 2 / span));
  showBounds();
}
function listenAt(t, until) {
  const file = firstRecording(t, until);
  if (!file) {
    if ($('bounds')) $('bounds').textContent = 'No recorded audio in this interval';
    return;
  }
  const begin = Math.max(t, file.epoch),
    end = Math.min(until, file.epoch + file[1]);
  const next = end < until ? () => listenAt(end, until) : null;
  playWindow(file, [0, begin - file.epoch], 'Forest recording', pretty(begin), end - begin, next);
}
let intervalRequest;
async function rangeSamples() {
  const panel = $('breakdown');
  intervalRequest?.abort();
  const controller = (intervalRequest = new AbortController());
  const start = from,
    end = to;
  panel.replaceChildren();
  if ($('listenFrom').disabled) {
    panel.append(el('p', 'No analyzed audio in this interval. Choose another stretch.', 'caption'));
    return;
  }
  let result;
  try {
    result = await forestArchive.query('interval', { from: start, to: end }, controller.signal);
  } catch (error) {
    if (!controller.signal.aborted)
      panel.textContent = 'Could not load examples. Adjust the selection to retry.';
    return;
  }
  if (controller.signal.aborted || start !== from || end !== to) return;
  panel.replaceChildren(
    el(
      'p',
      result.total
        ? fmt(result.total) + ' labels in this selection · play a high-scoring example'
        : 'No labels at 0.65 here. You can still listen to the background.',
      'caption',
    ),
  );
  for (const row of result.rows) {
    const b = el('button', '▶  ' + row.name + '  ·  ' + row.count + ' min');
    const t = stamp(row.peak);
    b.onclick = () =>
      playWindow(archive.files[row.peak[0]], row.peak, row.name, pretty(t), Math.min(10, end - t));
    panel.append(b);
  }
}

// The calendar opens the selected hour in its day, keeping its scale visible.
window.inspectHour = (date, hour) => {
  const midnight = Date.parse(date + 'T00:00:00Z') / 1000;
  const begin = midnight + hour * 3600;
  if (!brushRange || !archive?.scope.recorded[date]?.[hour]) return;
  stopZoom();
  viewStart = midnight;
  viewEnd = midnight + 86400;
  from = begin;
  to = Math.min(fullEnd, begin + 3600);
  drawTimeline();
  rangeSamples();
  window.station?.locate(date, hour);
  requestAnimationFrame(() => {
    $('window').scrollIntoView({
      behavior: document.documentElement.classList.contains('still') ? 'instant' : 'smooth',
    });
    window.archiveMotion?.refresh('#panorama canvas');
  });
};

// Sample a labeled bird window, preserving a little surrounding sound.
function randomListen() {
  const length = 15;
  const pool = archive.samples;
  if (pool.length <= 8 && !pool.loading) {
    pool.loading = true;
    forestArchive
      .read('samples')
      .then((p) => pool.unshift(...p.filter((r) => archive.files[r[1]])))
      .catch(() => {})
      .finally(() => (pool.loading = false));
  }
  if (!pool.length) return;
  const [name, fid, at] = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
  const f = archive.files[fid];
  const offset = Math.max(0, Math.min(at - 5, Math.floor(f[1]) - length));
  stopZoom();
  const t = f.epoch + offset;
  from = t;
  to = t + length;
  viewStart = Math.max(fullStart, Math.min(Math.floor(t - 142), fullEnd - 300));
  viewEnd = viewStart + 300;
  drawTimeline();
  rangeSamples();
  window.station?.locate(new Date(t * 1000).toISOString().slice(0, 10), Math.floor(t / 3600) % 24);
  playWindow(f, [0, offset], name, pretty(t), length);
  window.archiveMotion?.refresh('#panorama canvas');
}
