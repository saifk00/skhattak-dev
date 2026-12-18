'use strict';
{
  const $ = (id) => document.getElementById(id);
  const live = /^https?:$/.test(location.protocol) && document.body.dataset.server === 'yes';
  document.querySelectorAll(live ? '.offline' : '.live').forEach((el) => (el.hidden = true));
  const audio = $('audio'),
    seek = $('seek');
  let frame;
  function progress() {
    const t = audio.currentTime || 0;
    seek.value = t;
    globalThis.archiveMotion?.elapsed(t, Number(seek.max));
    $('cursor').style.left = (100 * t) / Number(seek.max) + '%';
    $('time').textContent = t.toFixed(1) + ' / ' + seek.max + ' s';
  }
  function tick() {
    progress();
    if (!audio.paused) frame = requestAnimationFrame(tick);
  }
  function playState() {
    const play = audio.paused;
    globalThis.archiveMotion?.listening(!play);
    $('play').setAttribute('aria-label', play ? 'Play recording' : 'Pause recording');
    $('play').innerHTML =
      '<svg viewBox="0 0 20 20" width="21" height="21" fill="currentColor" aria-hidden="true"><path d="' +
      (play ? 'M5 2L18 10L5 18Z' : 'M4 3H8V17H4ZM12 3H16V17H12Z') +
      '"/></svg>';
    cancelAnimationFrame(frame);
    tick();
  }
  audio.onpause = audio.onended = playState;
  audio.onplay = () => {
    window.stopBirdAudio?.();
    playState();
  };
  $('play').onclick = async () => {
    if (!audio.paused) return audio.pause();
    if (audio.ended) audio.currentTime = 0;
    try {
      await audio.play();
    } catch {
      $('time').textContent = 'Playback unavailable';
    }
  };
  seek.oninput = () => {
    audio.currentTime = Number(seek.value);
    progress();
  };
  $('speed').onclick = () => {
    audio.playbackRate = audio.playbackRate === 1 ? 0.5 : 1;
    $('speed').textContent = audio.playbackRate + '× speed';
  };
  $('stamp').textContent = 'HNCSW7  /  01:53:56';
  $('sonogram').alt =
    'Several arcs overlap between 500 and 2,000 Hz, growing denser after the first two seconds.';
  const spectrogram = $('sonogram');
  function loadSpectrogram() {
    if ($('stories').open && !spectrogram.hasAttribute('src'))
      spectrogram.src = '/projects/hamilton/assets/coyote.webp';
  }
  $('stories').addEventListener('toggle', loadSpectrogram);
  loadSpectrogram();
  $('freq').innerHTML = ['3 kHz', '2', '1', '0'].map((x) => '<span>' + x + '</span>').join('');
  $('ticks').innerHTML = ['0', '3', '6', '9', '12 s'].map((x) => '<span>' + x + '</span>').join('');
  audio.src = '/projects/hamilton/assets/coyote.wav';
  audio.load();
  seek.max = 12;
  playState();
  // Compute shared date coverage once per snapshot and keep each voice's
  // SVG subtree off-DOM while another voice is active.
  let voice = 'All birds',
    focusMonth,
    yearSnapshot,
    yearDays,
    indexedDates;
  const monthNames = Array.from({ length: 12 }, (_, i) =>
    new Date(Date.UTC(2026, i, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' }),
  );
  const yearCache = new Map();
  const rate = (v) => (v === 0 ? '0' : v < 0.05 ? '<0.1' : v.toFixed(1));

  function prepareYear() {
    yearCache.clear();
    yearSnapshot = data;
    const { scope } = data,
      start = Date.parse(scope.start);
    indexedDates = new Set(scope.index);
    yearDays = data.trends['All birds'].minutes.map((_, i) => {
      const date = new Date(start + i * 86400000).toISOString().slice(0, 10);
      const hours = (scope.recorded[date] || []).reduce((a, b) => a + b, 0) / 3600;
      return { date, hours, month: Number(date.slice(5, 7)) - 1 };
    });
    const recorded = yearDays.filter((d) => d.hours > 0);
    const through = recorded.at(-1);
    const label = (d) => monthNames[d.month] + ' ' + Number(d.date.slice(-2));
    if (through) {
      $('throughDate').textContent = 'Recordings through ' + label(through) + ', 2026';
      let longest = [],
        run = [];
      for (const d of yearDays) {
        if (d === through) break;
        if (d.hours || indexedDates.has(d.date)) run = [];
        else run.push(d);
        if (run.length > longest.length) longest = run;
      }
      $('coverageNote').textContent =
        recorded.length +
        ' days recorded · ' +
        recorded.filter((d) => d.hours >= 22).length +
        ' with at least 22 hours for comparison. ' +
        (longest.length > 1
          ? 'The longest gap in the catalogue runs from ' +
            label(longest[0]) +
            ' to ' +
            label(longest.at(-1)) +
            '.'
          : '');
    }
    const warbler = 'American Yellow Warbler',
      sparrow = 'Field Sparrow';
    function monthly(name, month) {
      let minutes = 0,
        hours = 0;
      yearDays.forEach((d, i) => {
        if (d.month === month && d.hours >= 22) {
          minutes += data.trends[name]?.minutes[i] ?? 0;
          hours += d.hours;
        }
      });
      return minutes / hours;
    }
    const june = monthly(warbler, 5),
      july = monthly(warbler, 6),
      field = monthly(sparrow, 6);
    $('summer').hidden = !(june > july && field > july && monthly(sparrow, 5) < field);
    $('summerText').textContent =
      'Yellow Warbler matches fell from ' +
      rate(june) +
      ' minutes per hour in June to ' +
      rate(july) +
      ' in July. By then, Field Sparrow matches accounted for ' +
      rate(field) +
      ' minutes of each recorded hour on average.';
    for (const [id, key, m] of [
      ['warblerJune', warbler, 5],
      ['fieldJuly', sparrow, 6],
    ]) {
      $(id).onclick = () => {
        voice = key;
        focusMonth = m;
        drawYear();
        $('yearHear').focus({ preventScroll: true });
        $('yearFinding').scrollIntoView({ block: 'start' });
      };
    }
    const buttons = Object.keys(data.trends).map((key) => {
      const b = document.createElement('button');
      b.textContent = key;
      b.onclick = () => {
        voice = key;
        focusMonth = null;
        drawYear();
      };
      return b;
    });
    const group = $('voices');
    if (
      buttons.map((b) => b.textContent).join('|') !==
      [...group.children].map((b) => b.textContent).join('|')
    )
      group.replaceChildren(...buttons);
    if (!Object.hasOwn(data.trends, voice)) voice = 'All birds';
  }

  function buildYear() {
    const series = data.trends[voice];
    const months = monthNames.map((name) => ({ name, days: 0, partial: 0, used: [], pending: 0 }));
    const days = series.minutes.map((minutes, i) => {
      const { date, hours, month } = yearDays[i],
        m = months[month];
      const d = { date, i, minutes, hours, rate: hours >= 22 ? minutes / hours : null };
      m.days++;
      if (d.rate !== null) m.used.push(d);
      else if (hours) m.partial++;
      else if (indexedDates.has(date)) m.pending++;
      return d;
    });
    for (const m of months) {
      const sum = (k) => m.used.reduce((s, d) => s + d[k], 0);
      m.rate = m.used.length ? sum('minutes') / sum('hours') : null;
      m.best = m.used.reduce(
        (a, d) =>
          !a ||
          series.peak[d.i] > series.peak[a.i] ||
          (series.peak[d.i] === series.peak[a.i] && d.minutes > a.minutes)
            ? d
            : a,
        null,
      );
    }
    const ranked = months.filter((m) => m.used.length >= 14).sort((a, b) => b.rate - a.rate);
    const peak = ranked[0],
      low = ranked.at(-1);
    const story =
      voice === 'All birds' ? 'BirdNET picked up bird calls' : 'BirdNET matched the ' + voice;
    const finding =
      ranked.length > 1
        ? story +
          ' most often in ' +
          peak.name +
          ', with ' +
          rate(peak.rate) +
          ' minutes per recorded hour versus ' +
          rate(low.rate) +
          ' in ' +
          low.name +
          '.'
        : 'Choose a voice to see how often BirdNET picked it up.';
    const max = Math.max(...days.map((d) => d.rate));
    const top = [1, 2, 5, 10, 20, 30, 45, 60, 65].find((v) => v >= max) || 70;
    const y = (v) => +(240 * (1 - v / top)).toFixed(2);
    let bars = '',
      curves = '',
      line = '',
      start;
    function end() {
      if (line)
        curves +=
          '<path fill="url(#wash)" d="' +
          line +
          'V240H' +
          start +
          'Z"/><path class="average" d="' +
          line +
          '"/>';
      line = '';
    }
    for (const d of days) {
      const x = d.i * 3 + 1.5;
      if (d.rate === null) {
        end();
        continue;
      }
      bars += 'M' + x + ' 240V' + y(d.rate);
      let n = 1,
        total = d.rate;
      for (const dir of [-1, 1]) {
        for (let j = 1; j <= 3; j++) {
          const r = days[d.i + dir * j]?.rate;
          if (r == null) break;
          total += r;
          n++;
        }
      }
      if (!line) start = x;
      line += (line ? 'L' : 'M') + x + ' ' + y(total / n);
    }
    end();
    const plot = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    plot.innerHTML =
      '<path stroke="#81c4b5" stroke-width="2" opacity=".52" d="' + bars + '"/>' + curves;
    return { plot, top, months, finding, peakIndex: Math.max(0, months.indexOf(peak)) };
  }

  function inspectMonth(i) {
    // Read the current voice here so the original month's click handlers cannot
    // keep showing the all-birds summary after changing labels or refreshing.
    focusMonth = i;
    const m = yearCache.get(voice).months[i],
      n = m.used.length;
    const group = $('yearMonths'),
      hear = $('yearHear');
    group.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', false);
    group.children[i].setAttribute('aria-pressed', true);
    const detail = n
      ? rate(m.rate) +
        ' min / hour · ' +
        n +
        ' of ' +
        m.days +
        ' days used' +
        (m.partial ? ' · ' + m.partial + ' partial' : '') +
        (n < 14 ? ' · Small sample' : '')
      : m.pending
        ? m.pending + ' dates awaiting analysis'
        : m.partial
          ? 'Only partial dates available'
          : 'No recordings indexed';
    $('yearRead').innerHTML = '<strong>' + m.name + '</strong> ' + detail;
    hear.hidden = !live || !n || !m.rate;
    if (!hear.hidden) {
      const day = m.best,
        h = String(data.trends[voice].hour[day.i]).padStart(2, '0');
      const when = day.date + 'T' + h,
        lo = Date.parse(when + ':00Z') / 60000;
      const label = m.name.slice(0, 3) + ' ' + Number(day.date.slice(-2)) + ' at ' + h + ':00';
      const params = new URLSearchParams({ bird: voice, lo, hi: lo + 60, absolute: 1, label });
      hear.href =
        voice === 'All birds'
          ? '/projects/hamilton/explore/?hour=' + when + '#window'
          : '/projects/hamilton/explore/?' + params + '#library';
      hear.textContent = (voice === 'All birds' ? 'Explore ' : 'Hear matches from ') + label + ' →';
    } else hear.removeAttribute('href');
  }

  function drawYear() {
    const trace = $('trace');
    if (yearSnapshot !== data) {
      prepareYear();
      const gaps = yearDays.map((d, i) => (!d.hours ? 'M' + i * 3 + ' 0h3v240h-3Z' : '')).join('');
      const partial = yearDays
        .map((d, i) => (d.hours && d.hours < 22 ? 'M' + i * 3 + ' 0h3v240h-3Z' : ''))
        .join('');
      trace.innerHTML =
        '<defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#7adcca" stop-opacity=".56"/><stop offset="1" stop-color="#68b3b6" stop-opacity=".05"/></linearGradient>' +
        '<pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="#c6dfdf" opacity=".16"/></pattern></defs>' +
        '<path fill="url(#hatch)" d="' +
        gaps +
        '"/><path fill="#edbb76" opacity=".52" d="' +
        partial +
        '"/><g/>';
    }
    if (!yearCache.has(voice)) yearCache.set(voice, buildYear());
    const { plot, top, months, finding, peakIndex } = yearCache.get(voice);
    if (trace.lastElementChild !== plot) trace.lastElementChild.replaceWith(plot);
    $('yearFinding').textContent = finding;
    for (const b of $('voices').children) b.setAttribute('aria-pressed', b.textContent === voice);
    const axis = $('yearAxis');
    if (axis.dataset.top !== String(top)) {
      axis.dataset.top = top;
      axis.innerHTML = '<span>' + top + '</span><span>' + top / 2 + '</span><span>0</span>';
    }
    const group = $('yearMonths');
    if (!group.children.length) {
      months.forEach((m, i) => {
        const b = document.createElement('button');
        b.style.flex = m.days;
        b.innerHTML = '<span>' + m.name.slice(0, 3) + '</span>';
        b.setAttribute('aria-label', m.name);
        b.setAttribute('aria-pressed', false);
        b.onclick = () => inspectMonth(i);
        b.onkeydown = (e) => {
          const j = i + ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0);
          if (i !== j && group.children[j]) {
            e.preventDefault();
            inspectMonth(j);
            group.children[j].focus({ preventScroll: true });
          }
        };
        group.append(b);
      });
    }
    inspectMonth(focusMonth ?? peakIndex);
  }
  function populate() {
    globalThis.station?.update(data.scope);
    if (typeof window !== 'undefined') drawYear();
  }

  populate();
  // The journal only needs the point positions. Keep the map below the fold lazy.
  if (live) {
    const card = document.querySelector('.mapCall'),
      canvas = card.querySelector('canvas');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false,
      loading = false,
      render,
      frame,
      angle = 0,
      target = 0;
    function move() {
      frame = 0;
      if (!visible || !render) return;
      angle += 0.085 * (target - angle);
      if (Math.abs(angle - target) < 0.001 || reduced.matches) angle = target;
      render(angle);
      if (angle !== target) frame = requestAnimationFrame(move);
    }
    function tilt(value) {
      target = reduced.matches ? 0 : value;
      if (!frame) frame = requestAnimationFrame(move);
    }
    card.addEventListener('pointermove', (e) => {
      if (reduced.matches || e.pointerType !== 'mouse') return;
      const box = card.getBoundingClientRect();
      tilt(0.55 * ((e.clientX - box.left) / box.width - 0.5));
    });
    card.addEventListener('pointerleave', () => tilt(0));
    reduced.addEventListener('change', () => tilt(0));
    new IntersectionObserver(
      async ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) return;
        if (render) return tilt(target);
        if (loading) return;
        loading = true;
        try {
          const response = await fetch('/projects/hamilton/data/map-preview.bin');
          if (!response.ok) throw Error('Map unavailable');
          const view = new DataView(await response.arrayBuffer());
          const pointCount = view.byteLength / 7;
          const colors = [
            '#83e4d0',
            '#ff866f',
            '#d0a5ff',
            '#7ab9ff',
            '#ffda70',
            '#ffa7cc',
            '#efa663',
            '#b7e268',
            '#5cd7f6',
            '#9894ff',
            '#d9d4b4',
            '#e580bc',
            '#f7f496',
            '#ff9946',
            '#cde8ff',
            '#6ac88c',
            '#e9b98b',
          ];
          card.querySelector('.mapTotals').textContent =
            pointCount.toLocaleString('en-US') + ' clips · ' + colors.length + ' species';
          const groups = colors.map(() => []);
          // Start at the same orientation as the interactive map.
          let left = Infinity,
            right = -Infinity,
            top = Infinity,
            bottom = -Infinity;
          for (let offset = 0; offset < view.byteLength; offset += 7) {
            const bird = view.getUint8(offset);
            const x = view.getInt16(offset + 1, true) / 32767;
            const y = view.getInt16(offset + 3, true) / 32767;
            const z = view.getInt16(offset + 5, true) / 32767;
            const u = x * Math.cos(1.594) + z * Math.sin(1.594),
              w = z * Math.cos(1.594) - x * Math.sin(1.594);
            const v = y * Math.cos(-1.502) - w * Math.sin(-1.502),
              depth = y * Math.sin(-1.502) + w * Math.cos(-1.502);
            const px = u * Math.cos(0.45) - v * Math.sin(0.45),
              py = u * Math.sin(0.45) + v * Math.cos(0.45);
            left = Math.min(left, px);
            right = Math.max(right, px);
            top = Math.min(top, py);
            bottom = Math.max(bottom, py);
            groups[bird].push([px, py, depth]);
          }
          const ctx = canvas.getContext('2d');
          let width, height;
          render = (yaw) => {
            if (!width || !height) return;
            const scale = 0.83 * Math.min(width / (right - left), height / (bottom - top));
            const size = Math.max(1.1, Math.min(1.8, width / 265));
            const c = Math.cos(yaw),
              s = Math.sin(yaw);
            ctx.clearRect(0, 0, width, height);
            groups.forEach((group, i) => {
              ctx.fillStyle = colors[i] + 'd9';
              for (const [x, y, z] of group) {
                const u = x - (left + right) / 2,
                  v = y - (top + bottom) / 2;
                const k = (scale * 8) / (8 - z * c + u * s);
                ctx.fillRect(width / 2 + (u * c + z * s) * k, height * 0.53 + v * k, size, size);
              }
            });
          };
          new ResizeObserver(([{ contentRect: box }]) => {
            width = box.width;
            height = box.height;
            const ratio = Math.min(2, devicePixelRatio || 1);
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            render(angle);
          }).observe(canvas);
        } catch {
          canvas.hidden = true;
          card.classList.add('noMap');
        }
      },
      { rootMargin: '300px' },
    ).observe(card);
  }
}
