/* The deck: each section is a sheet on a desk, and scrolling turns the sheets.
   Without this file (or with reduced motion) the page is a normal column. */
(() => {
  const main = document.getElementById('main');
  const sheets = main ? [...main.querySelectorAll(':scope > section')] : [];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  if (still.matches || sheets.length < 2 || !CSS.supports('height', '100svh')) return;

  const root = document.documentElement;
  const N = sheets.length;
  root.classList.add('deck');
  const space = document.createElement('div');
  space.className = 'deck-space';
  main.after(space);
  const foot = document.querySelector('.foot');
  if (foot) sheets[N - 1].append(foot);

  const HOLD = 0.2;   // share of a screen you scroll before a sheet starts to lift
  const TURN = 0.85;  // share of a screen the lift itself takes
  let vh = 0, width = 0, avail = 0, total = 0, cur = -1, queued = false;
  const extra = [], start = [];

  const measure = () => {
    vh = main.clientHeight;
    width = innerWidth;
    const edge = parseFloat(getComputedStyle(sheets[0]).top) || 0;
    avail = vh - 2 * edge;
    let at = 0;
    sheets.forEach((sheet, k) => {
      extra[k] = Math.max(0, sheet.offsetHeight - avail);
      start[k] = at;
      at += extra[k] + (k < N - 1 ? (HOLD + TURN) * vh : 0);
      sheet.style.zIndex = N - k;
    });
    total = at;
    space.style.height = `${Math.ceil(total + vh)}px`;
  };

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

  const update = () => {
    queued = false;
    const s = Math.min(Math.max(scrollY, 0), total);
    let i = N - 1;
    for (let k = 0; k < N - 1; k++) if (s < start[k + 1]) { i = k; break; }
    const local = s - start[i];
    const y = Math.min(local, extra[i]);
    const f = i < N - 1 ? Math.min(1, Math.max(0, (local - extra[i] - HOLD * vh) / (TURN * vh))) : 0;
    const e = ease(f);

    sheets.forEach((sheet, k) => {
      const live = k === i || (k === i + 1 && f > 0);
      sheet.classList.toggle('is-live', live);
      if (k === i) {
        sheet.style.visibility = 'visible';
        sheet.style.transformOrigin = `50% ${y.toFixed(1)}px`;
        sheet.style.transform = `translate3d(0,${(-y).toFixed(1)}px,0) rotateX(${(e * 91).toFixed(2)}deg)`;
        sheet.style.setProperty('--shade', (e * 0.3).toFixed(3));
      } else if (k === i + 1) {
        sheet.style.visibility = 'visible';
        sheet.style.transformOrigin = '50% 0';
        sheet.style.transform = `scale(${(0.955 + 0.045 * e).toFixed(4)})`;
        sheet.style.setProperty('--shade', ((1 - e) * 0.5).toFixed(3));
      } else {
        sheet.style.visibility = 'hidden';
      }
    });

    if (i !== cur) {
      if (cur > -1) sheets[cur].classList.remove('is-current');
      cur = i;
      sheets[cur].classList.add('is-current');
      document.dispatchEvent(new CustomEvent('sheetchange', { detail: { index: cur, sheet: sheets[cur] } }));
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

  /* Where a sheet, or something inside one, sits in the scroll */
  const offsetFor = (el) => {
    const k = sheets.findIndex((sheet) => sheet.contains(el));
    if (k < 0) return null;
    let top = 0;
    for (let node = el; node && node !== sheets[k]; node = node.offsetParent) top += node.offsetTop || 0;
    if (el instanceof SVGElement) { const svg = el.closest('svg'); top = 0; for (let node = svg; node && node !== sheets[k]; node = node.offsetParent) top += node.offsetTop || 0; }
    return start[k] + (el === sheets[k] ? 0 : Math.min(extra[k], Math.max(0, top - 96)));
  };
  const go = (el, smooth) => {
    const to = offsetFor(el);
    if (to === null) return false;
    scrollTo({ top: to, behavior: smooth ? 'smooth' : 'instant' });
    return true;
  };

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    const href = link && link.getAttribute('href');
    if (!href || href[0] !== '#' || href.length < 2) return;
    const target = document.getElementById(href.slice(1));
    if (target && go(target, true)) { event.preventDefault(); history.pushState(null, '', href); }
  });
  /* Tabbing into the next sheet brings that sheet up */
  document.addEventListener('focusin', (event) => {
    const k = sheets.findIndex((sheet) => sheet.contains(event.target));
    if (k > -1 && k !== cur) go(sheets[k], false);
  });

  const remeasure = () => {
    const before = cur > -1 ? (scrollY - start[cur]) / Math.max(1, extra[cur] + (HOLD + TURN) * vh) : 0;
    const resized = innerWidth !== width || main.clientHeight !== vh;
    measure();
    if (resized && cur > -1) scrollTo({ top: start[cur] + before * (extra[cur] + (HOLD + TURN) * vh), behavior: 'instant' });
    queue();
  };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', remeasure);
  addEventListener('load', remeasure);
  document.addEventListener('toggle', remeasure, true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);

  window.deck = { current: () => sheets[Math.max(cur, 0)], next: () => sheets[Math.min(cur + 1, N - 1)], start, go };
  measure();
  const hashed = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (hashed) go(hashed, false);
  update();
})();
