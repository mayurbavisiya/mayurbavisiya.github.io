(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  /* Header sign: next stop and time left on the two-minute tour */
  const TOUR_SECONDS = 120;
  const sign = $('.sign');
  const nextEl = $('[data-next]');
  const timeEl = $('[data-time]');
  const bar = $('.bar');
  const stops = $$('[data-stop]');
  sign.hidden = false;

  const timeLeft = (p) => {
    const s = Math.round((TOUR_SECONDS * (1 - p)) / 10) * 10;
    if (s <= 0) return 'Last stop';
    const m = Math.floor(s / 60);
    const rest = s % 60;
    return [m && `${m} min`, rest && `${rest} s`].filter(Boolean).join(' ') + ' left';
  };

  let queued = false;
  const updateSign = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    bar.style.setProperty('--p', p.toFixed(4));
    timeEl.textContent = timeLeft(p);
    const next = window.deck ? window.deck.next() : stops.find((el) => el.getBoundingClientRect().top > innerHeight * 0.4);
    nextEl.textContent = (next || stops[stops.length - 1]).dataset.stop;
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(updateSign); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  document.addEventListener('toggle', queue, true);
  document.addEventListener('sheetchange', queue);
  updateSign();

  /* How it works: send a question down the line */
  const flow = $('.flow');
  const rider = $('.f-rider');
  const run = $('.f-run');
  const outcome = $('[data-outcome]');
  const stages = $$('[data-stage]', flow);
  const ROUTES = {
    answer: {
      d: 'M-900 100H970', to: ['1', '2', '3', '4', 'answer'], at: [12, 262, 512, 762, 970],
      text: 'Three passages found and they agree, so confidence is high. The answer goes back with links to its sources.',
    },
    person: {
      d: 'M-900 100H790L866 24H970', to: ['1', '2', '3', '4', 'person'], at: [12, 262, 512, 762, 970],
      text: 'Two contracts disagree, so confidence is low. A person gets the question with both clauses attached.',
    },
    blocked: {
      d: 'M-900 100H12', to: ['1'], at: [12],
      text: 'Stopped at the first check. The request never reaches your data or the model.',
    },
  };
  let runId = 0;

  const mark = (route, count) => {
    stages.forEach((li) => {
      const i = route.to.indexOf(li.dataset.stage);
      li.classList.toggle('on', i > -1 && i < count);
      li.classList.toggle('here', i > -1 && i === count - 1);
    });
  };

  const send = (name) => {
    const id = ++runId;
    const route = ROUTES[name];
    run.setAttribute('d', route.d);
    const length = run.getTotalLength();
    run.style.strokeDasharray = `${length} ${length}`;
    flow.classList.add('is-running');
    const lead = 820; // the line comes in from off screen; the rider starts just before the first stop
    const place = (t) => {
      const along = lead + (length - lead) * t;
      const pt = run.getPointAtLength(along);
      rider.setAttribute('cx', pt.x);
      rider.setAttribute('cy', pt.y);
      run.style.strokeDashoffset = length - along;
      mark(route, route.at.filter((x) => pt.x >= x - 1).length);
    };
    if (still.matches) {
      place(1);
      outcome.textContent = route.text;
      return;
    }
    outcome.textContent = 'On its way…';
    const total = name === 'blocked' ? 700 : 3000;
    const start = performance.now();
    const tick = (now) => {
      if (id !== runId) return;
      const t = Math.min(1, Math.max(0, (now - start) / total));
      place(t);
      if (t < 1) requestAnimationFrame(tick);
      else outcome.textContent = route.text;
    };
    requestAnimationFrame(tick);
  };

  $('.ask').hidden = false;
  $('.outcome').hidden = false;
  const buttons = $$('.ask button');
  buttons.forEach((b) => b.addEventListener('click', () => {
    buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    send(b.dataset.run);
  }));

  /* Agent Office video: plays while on screen unless paused or motion is reduced */
  const video = $('.office video');
  const toggle = $('.playpause');
  video.removeAttribute('controls');
  toggle.hidden = false;
  let wanted = !still.matches;
  const label = () => { toggle.textContent = video.paused ? 'Play' : 'Pause'; };
  const play = () => video.play().catch(label);
  video.addEventListener('play', label);
  video.addEventListener('pause', label);
  toggle.addEventListener('click', () => {
    wanted = video.paused;
    if (wanted) play(); else video.pause();
  });
  new IntersectionObserver(([e]) => {
    if (window.deck) return;
    if (e.isIntersecting && wanted) play();
    else if (!e.isIntersecting) video.pause();
  }, { threshold: 0.35 }).observe(video);
  document.addEventListener('sheetchange', (e) => {
    if (e.detail.sheet.contains(video) && wanted) play(); else video.pause();
  });
  label();

  /* Day and night colours */
  const root = document.documentElement;
  const theme = $('.theme');
  const setTheme = (night) => {
    if (night) root.dataset.theme = 'night'; else delete root.dataset.theme;
    theme.setAttribute('aria-pressed', String(night));
  };
  theme.hidden = false;
  setTheme(root.dataset.theme === 'night');
  theme.addEventListener('click', () => {
    const night = root.dataset.theme !== 'night';
    setTheme(night);
    try { localStorage.setItem('theme', night ? 'night' : 'day'); } catch (e) { /* private mode: the choice lasts for this visit */ }
  });

  /* The time in Dubai, for anyone about to call */
  const dubai = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' });
  const showTime = () => $$('[data-clock]').forEach((el) => { el.textContent = dubai.format(new Date()); });
  showTime();
  setInterval(showTime, 20000);
  $$('.clock').forEach((el) => { el.hidden = false; });

  /* Copy the email address */
  const copy = $('.copy');
  if (navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy);
        copy.textContent = 'Email copied';
      } catch (e) {
        copy.textContent = 'Not copied. Select the address above.';
      }
      setTimeout(() => { copy.textContent = 'Copy email'; }, 2500);
    });
  }

  /* The short version: cards rise in once, and a soft light follows the pointer */
  const cells = $$('.cell');
  cells.forEach((cell, i) => {
    cell.style.setProperty('--i', i);
    cell.addEventListener('pointermove', (e) => {
      const box = cell.getBoundingClientRect();
      cell.style.setProperty('--mx', `${e.clientX - box.left}px`);
      cell.style.setProperty('--my', `${e.clientY - box.top}px`);
    });
  });
  const rise = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); rise.unobserve(e.target); }
  }), { threshold: 0.15 });
  cells.forEach((cell) => rise.observe(cell));
  root.classList.add('reveal');

  /* Experience: the station you are reading lights up */
  const here = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('here', e.isIntersecting)), { rootMargin: '-45% 0px -45% 0px' });
  $$('.stop').forEach((stop) => here.observe(stop));
})();
