// A single recording workspace. Preserve each tool's selection when moving between them.
const tools = ['map', 'window', 'library', 'echoes'];
let currentTool,
  periodBounds,
  libraryReady = false,
  timelineLoad;
const requestedTool = () => (tools.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'map');
function selectTool(id, push = true) {
  if (!tools.includes(id)) return;
  if (push && id !== currentTool) history.pushState(null, '', '/projects/hamilton/explore/#' + id);
  const changed = currentTool !== id;
  currentTool = id;
  for (const link of document.querySelectorAll('.toolRail a')) {
    if (link.hash === '#' + id) {
      link.setAttribute('aria-current', 'page');
      document.title = link.textContent + ' · Hamilton Sound Archive';
    } else link.removeAttribute('aria-current');
  }
  for (const key of tools) $(key).hidden = key !== id;
  if (id === 'echoes') document.title = 'Similar calls · Hamilton Sound Archive';
  if (changed && push) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    const heading = $(id).querySelector('h1');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      $(id).animate(
        [
          { opacity: 0.2, transform: 'translateY(7px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 320, easing: 'ease-out' },
      );
  }
  if (!archive) {
    if (id !== 'map') update();
    return;
  }
  if (id === 'window') loadTimeline();
  if (id === 'library' && !libraryReady) {
    libraryReady = true;
    const params = new URLSearchParams(location.search);
    const name = params.get('bird'),
      lo = Number(params.get('lo')),
      hi = Number(params.get('hi'));
    const interval =
      hi > lo
        ? {
            mode: 'interval',
            lo,
            hi,
            absolute: params.get('absolute') === '1',
            label: params.get('label') || 'Selected interval',
          }
        : null;
    if (name && byName.has(name)) choose(name, interval);
    else filter();
  }
  if (id === 'map') showSoundMap();
}
function loadTimeline() {
  if (timelineLoad) return;
  const panel = $('breakdown');
  panel.textContent = 'Loading the recording timeline…';
  timelineLoad = forestArchive
    .read('levels')
    .then((levels) => {
      listenAcross(...periodBounds, levels);
    })
    .catch(() => {
      timelineLoad = null;
      const retry = el('button', 'Retry');
      retry.onclick = loadTimeline;
      panel.replaceChildren('Timeline unavailable. ', retry);
    });
}
function setupTools(low, high) {
  periodBounds = [low, high];
  initEchoes();

  if (libraryReady) filter();
  selectTool(currentTool || requestedTool(), false);
}
for (const link of document.querySelectorAll('.toolRail a,#echoes a[href="#library"]')) {
  link.onclick = (e) => {
    if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    selectTool(link.hash.slice(1));
  };
}
function followAddress() {
  if (['#patterns', '#dawn', '#listening', '#hero'].includes(location.hash)) {
    location.replace('/projects/hamilton/' + location.hash);
    return;
  }
  if (location.hash === '#finds') {
    location.replace('/projects/hamilton/#day');
    return;
  }
  if (location.hash === '#top') return;
  selectTool(requestedTool(), false);
}
window.addEventListener('hashchange', followAddress);
followAddress();
