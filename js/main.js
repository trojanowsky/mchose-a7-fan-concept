// Sterowanie stroną: przewijanie → kamera, panele, punkty, okna, dostępność, wersja bez 3D. (szablon skilla scroll-3d-site)
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const store = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };

const body = document.body;
const LANG = document.documentElement.lang || 'pl';   // en/index.html: <html lang="en"> → etykiety label_en z HOTSPOTS
const sections = $$('.scene');
const panels = sections.map(s => $('.panel', s));
const roomLinks = $$('.rooms a');
const mqMobile = matchMedia('(max-width: 820px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- ustawienia dostępności ---------- */
const prefs = { large: store.get('site-large') === '1', hc: store.get('site-hc') === '1', flat: store.get('site-flat') === '1' };
document.documentElement.classList.toggle('large', prefs.large);
body.classList.toggle('hc', prefs.hc);
const a11yBtn = $('#a11y-btn'), a11yPanel = $('#a11y-panel');
a11yBtn.addEventListener('click', () => { const open = a11yPanel.hidden; a11yPanel.hidden = !open; a11yBtn.setAttribute('aria-expanded', open); });
document.addEventListener('click', e => { if (!a11yPanel.hidden && !a11yPanel.contains(e.target) && !a11yBtn.contains(e.target)) { a11yPanel.hidden = true; a11yBtn.setAttribute('aria-expanded', false); } });
$$('.a11y-opt').forEach(b => {
  const k = b.dataset.a11y; b.setAttribute('aria-pressed', prefs[k]);
  b.addEventListener('click', () => {
    prefs[k] = !prefs[k]; b.setAttribute('aria-pressed', prefs[k]); store.set('site-' + k, prefs[k] ? '1' : '0');
    if (k === 'large') { document.documentElement.classList.toggle('large', prefs.large); layout(); }
    if (k === 'hc') body.classList.toggle('hc', prefs.hc);
    if (k === 'flat') prefs.flat ? goFlat() : go3D();
  });
});

/* ---------- okna (dialog) ---------- */
const modal = $('#modal'), modalBody = $('#modal-body');
// okna z historią: szczegóły otwierane z wnętrza okna mają przycisk „Wróć”
let modalStack = [];
function openModal(id, { back = false } = {}) {
  const tpl = document.getElementById(id); if (!tpl) return;
  if (!back) { if (modal.open && modalStack.length && modalStack[modalStack.length - 1] !== id) modalStack.push(id); else if (!modal.open) modalStack = [id]; }
  modalBody.replaceChildren(tpl.content.cloneNode(true));
  if (modalStack.length > 1) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'm-back'; b.textContent = LANG === 'en' ? '← Back' : '← Wróć';
    b.addEventListener('click', () => { modalStack.pop(); openModal(modalStack[modalStack.length - 1], { back: true }); });
    modalBody.prepend(b);
  }
  modalBody.scrollTop = 0;
  if (!modal.open) modal.showModal();
  const h = $('#modal-title', modalBody); if (h && modalStack.length > 1) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}
modal.addEventListener('close', () => { modalStack = []; });
// pozycje-karty otwierane klawiaturą (Enter/Spacja)
document.addEventListener('keydown', e => { const o = e.target.closest && e.target.closest('[data-open][role="button"]'); if (o && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openModal(o.dataset.open); } });
modal.addEventListener('click', e => {
  if (e.target === modal) modal.close();
  const c = e.target.closest('[data-close]'); if (c) modal.close();
});
document.addEventListener('click', e => {
  const o = e.target.closest('[data-open]'); const inner = e.target.closest('a,button');
  if (o && !(inner && inner !== o && o.contains(inner))) { e.preventDefault(); openModal(o.dataset.open); }
  const t = e.target.closest('[data-topic]'); if (t) prefillTopic(t.dataset.topic);
});
function prefillTopic(topic) {
  const sel = $('#contact select[name=topic]'); if (!sel) return;
  const opt = [...sel.options].find(o => o.text === topic); if (opt) sel.value = opt.value;
  setTimeout(() => $('#contact input[name=name]').focus({ preventScroll: true }), 900);
}

/* ---------- odliczanie ---------- */
$$('.countdown').forEach(cd => {
  const target = new Date(cd.dataset.date).getTime();
  const put = (u, v) => { cd.querySelector(`[data-u="${u}"]`).textContent = String(v).padStart(2, '0'); };
  const run = () => { let s = Math.max(0, Math.floor((target - Date.now()) / 1000)); put('d', Math.floor(s / 86400)); s %= 86400; put('h', Math.floor(s / 3600)); s %= 3600; put('m', Math.floor(s / 60)); put('s', s % 60); };
  run(); setInterval(run, 1000);
});

/* ---------- asystent AI Act ---------- */
let world = null, worldMod = null, anchors = [], keyIdx = [], hsEls = {}, started = false;
const loader = $('#loader');
const hideLoader = () => { loader.classList.add('done'); window.SITE_READY = Math.round(performance.now()); setTimeout(() => body.classList.add('ready'), 250); };

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(window.WebGL2RenderingContext && c.getContext('webgl2')); } catch (_) { return false; }
}

function layout() {
  const vh = window.innerHeight;
  anchors = sections.map(s => s.offsetTop + s.offsetHeight / 2 - vh / 2);
  anchors[0] = 0;
  anchors[anchors.length - 1] = Math.max(anchors[anchors.length - 2] + vh, document.documentElement.scrollHeight - vh);
  if (world) {
    world.resize();
    if (mqMobile.matches) world.setShift(0, vh * 0.2);
    else world.setShift(Math.min(340, window.innerWidth * 0.19), 0);
  }
  onScroll();
}

function onScroll() {
  const y = window.scrollY, vh = window.innerHeight;
  let near = 0, best = Infinity;
  anchors.forEach((a, i) => {
    const d = Math.abs(y - a) / vh;
    if (d < best) { best = d; near = i; }
    if (body.classList.contains('flat')) return;
    const o = i === 0 ? 1 - smooth(0.12, 0.42, y / vh) : 1 - smooth(0.22, 0.48, d);
    panels[i].style.setProperty('--o', o.toFixed(3));
    o < 0.05 ? panels[i].setAttribute('data-off', '') : panels[i].removeAttribute('data-off');
  });
  roomLinks.forEach((l, i) => l.classList.toggle('on', i === near));
  // pasek postępu przewijania
  document.documentElement.style.setProperty('--prog', (y / Math.max(1, document.documentElement.scrollHeight - vh)).toFixed(4));
  // kinowe pasy: w intro i w napisach końcowych
  const last = anchors[anchors.length - 1] || 1;
  const bar = Math.max(1 - smooth(0.05, 0.55, y / vh), smooth(last - vh * 0.6, last, y));
  document.documentElement.style.setProperty('--bar', mqMobile.matches ? (bar * 0.5).toFixed(3) : bar.toFixed(3));
  if (world && keyIdx.length) {
    let u = keyIdx[0];
    if (y >= anchors[anchors.length - 1]) u = keyIdx[keyIdx.length - 1];
    else for (let i = 0; i < anchors.length - 1; i++) {
      if (y >= anchors[i] && y < anchors[i + 1]) {
        const f = (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
        u = keyIdx[i] + (keyIdx[i + 1] - keyIdx[i]) * smooth(0.18, 0.86, f);
        break;
      }
    }
    if (reduced) u = keyIdx[near];
    world.setProgress(u);
  }
}

/* ---------- callouty: linie z myszy do kart z parametrami (dane i pozycje z world.js: CALLOUTS) ---------- */
const coLayer = $('#hotspots');
const SVGNS = 'http://www.w3.org/2000/svg';
const coSvg = document.createElementNS(SVGNS, 'svg'); coSvg.setAttribute('class', 'co-svg'); coLayer.appendChild(coSvg);
const coEls = {};
const fmt = n => n.toLocaleString(LANG === 'en' ? 'en-US' : 'pl-PL').replace(/,/g, LANG === 'en' ? ',' : ' ');
function countUp(el, to) {
  const t0 = performance.now(), dur = 1100;
  const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Number.isInteger(to) ? fmt(Math.round(to * e)) : (to * e).toFixed(1).replace('.', ','); if (k < 1 && el._run) requestAnimationFrame(step); };
  el._run = true; requestAnimationFrame(step);
}
function coBuild(c) {
  const g = document.createElementNS(SVGNS, 'g'); coSvg.appendChild(g);
  const path = document.createElementNS(SVGNS, 'path'); path.setAttribute('pathLength', '1'); path.setAttribute('class', c.type === 'dim' ? 'co-dim' : 'co-line'); g.appendChild(path);
  const dot = document.createElementNS(SVGNS, 'circle'); dot.setAttribute('r', '4'); dot.setAttribute('class', 'co-dot'); g.appendChild(dot);
  const ring = document.createElementNS(SVGNS, 'circle'); ring.setAttribute('r', '9'); ring.setAttribute('class', 'co-ring'); g.appendChild(ring);
  const card = document.createElement(c.open ? 'button' : 'div'); card.className = c.type === 'dim' ? 'co co-dimlab' : 'co';
  if (c.type === 'dim') card.textContent = c.label;
  else card.innerHTML = `<span class="co-l"></span><span class="co-v"><b></b><small></small></span>`;
  if (c.type !== 'dim') { card.querySelector('.co-l').textContent = c['label_' + LANG] || c.label; card.querySelector('small').textContent = c.unit || ''; card.querySelector('b').textContent = c.num != null ? '0' : c.value; }
  if (c.open) { card.type = 'button'; card.tabIndex = -1; card.addEventListener('click', () => { const k = inspList().findIndex(p => p.id === c.id); if (k >= 0) inspOpen(k); else openModal(c.open); }); }
  card.addEventListener('mouseenter', () => { world?.setFocus?.(c.id); g.classList.add('hot'); });
  card.addEventListener('mouseleave', () => { world?.setFocus?.(null); g.classList.remove('hot'); });
  coLayer.appendChild(card);
  return coEls[c.id] = { c, g, path, dot, ring, card, num: card.querySelector('b'), counted: false };
}
function renderCallouts(list) {
  const CALL = worldMod?.CALLOUTS || [];
  const W = window.innerWidth, H = window.innerHeight, mob = mqMobile.matches;
  coSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  for (const s of list) {
    const c = CALL.find(x => x.id === s.id); if (!c) continue;
    const e = coEls[c.id] || coBuild(c);
    let w = s.w || 0;
    if (mob && c.type !== 'dim' && !c.m) w = 0;
    if (w <= 0.002) { e.g.style.display = 'none'; e.card.style.opacity = 0; e.card.style.pointerEvents = 'none'; if (e.counted && e.num) { e.counted = false; e.num._run = false; e.num.textContent = '0'; } continue; }
    e.g.style.display = '';
    const draw = Math.min(1, w * 1.6), show = Math.max(0, (w - 0.45) / 0.55);
    if (c.type === 'dim') {
      // linia wymiarowa: odsunięta prostopadle o off px, z kreskami na końcach i podpisem pośrodku
      const dx = s.x2 - s.x, dy = s.y2 - s.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L * c.off, ny = dx / L * c.off;
      const ax = s.x + nx, ay = s.y + ny, bx = s.x2 + nx, by = s.y2 + ny, tx = -dy / L * 6, ty = dx / L * 6;
      e.path.setAttribute('d', `M${ax + tx} ${ay + ty}L${ax - tx} ${ay - ty}M${ax} ${ay}L${bx} ${by}M${bx + tx} ${by + ty}L${bx - tx} ${by - ty}`);
      e.path.style.strokeDashoffset = 1 - draw; e.dot.style.display = e.ring.style.display = 'none';
      e.card.style.transform = `translate(${(ax + bx) / 2}px, ${(ay + by) / 2}px) translate(-50%, -50%)`;
    } else {
      const P = mob ? c.m : c.pos, cw = e.card.offsetWidth || 160, ch = e.card.offsetHeight || 56;
      const padR = mob ? 40 : 150, cx = Math.min(W - padR - cw / 2, Math.max(cw / 2 + 12, P[0] * W)), cy = Math.min(H - ch / 2 - 16, Math.max(ch / 2 + (mob ? 96 : 84), P[1] * H)), right = cx >= s.x;
      if (Math.abs(cx - s.x) < cw / 2 + 24) {   // karta nad/pod kotwicą: linia pionowa do krawędzi karty
        const ex = Math.min(cx + cw / 2 - 14, Math.max(cx - cw / 2 + 14, s.x)), ey = s.y > cy ? cy + ch / 2 : cy - ch / 2;
        e.path.setAttribute('d', `M${s.x} ${s.y}L${ex} ${ey}`);
      } else {
        const ex = right ? cx - cw / 2 : cx + cw / 2, ey = cy;           // punkt wejścia linii (krawędź karty)
        const kx = ex + (right ? -26 : 26);                                // kolanko: poziomy odcinek przy karcie
        e.path.setAttribute('d', `M${s.x} ${s.y}L${kx} ${ey}L${ex} ${ey}`);
      }
      e.path.style.strokeDashoffset = 1 - draw;
      e.dot.setAttribute('cx', s.x); e.dot.setAttribute('cy', s.y); e.ring.setAttribute('cx', s.x); e.ring.setAttribute('cy', s.y);
      e.dot.style.opacity = Math.min(1, w * 3); e.ring.style.opacity = Math.min(1, w * 3);
      e.card.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%) translateY(${(1 - show) * 10}px)`;
      if (e.num && c.num != null && show > 0.2 && !e.counted) { e.counted = true; countUp(e.num, c.num); }
    }
    e.card.style.opacity = show; e.card.style.pointerEvents = show > 0.6 ? 'auto' : 'none';
  }
}

async function go3D() {
  if (!webglOK()) return goFlat('webgl');
  body.classList.remove('flat');
  showNotice(null);
  if (world) { world.resume(); layout(); return; }
  loader.classList.remove('done');
  try {
    worldMod = await import('./world.js?v=' + (window.SITE_V || 1));
    await Promise.race([worldMod.loadScreenFonts(), new Promise(r => setTimeout(r, 1500))]);
    keyIdx = sections.map(s => worldMod.KEY_INDEX[s.dataset.key]);
    world = await worldMod.createWorld($('#scene3d'), {
      mobile: mqMobile.matches,
      onHotspots: renderCallouts,
      onState: ({ inside }) => body.classList.toggle('light-ui', inside),
    });
    world.setFlashEl($('#flash'));
    if (reduced) world.setStill(true);
    showNotice(null);
    layout();
    world.jump(keyIdx[0] + 0);
    onScroll();
    setTimeout(hideLoader, 350);
  } catch (err) {
    console.error('3D niedostępne, przechodzę na wersję płaską:', err);
    goFlat('error');
  }
}

function goFlat(reason) {
  body.classList.add('flat');
  world?.pause();
  panels.forEach(p => { p.style.removeProperty('--o'); p.removeAttribute('data-off'); });
  hideLoader();
  $('[data-a11y="flat"]').setAttribute('aria-pressed', 'true');
  showNotice(reason || 'manual');
}

const NOTICES = {
  webgl: ['Ta przeglądarka nie wyświetla grafiki 3D (WebGL 2), dlatego widzisz wersję bez makiety.', 'Zwykle pomaga włączenie akceleracji sprzętowej w ustawieniach przeglądarki (Ustawienia → System) i ponowne uruchomienie przeglądarki.', null],
  error: ['Nie udało się wczytać makiety 3D, dlatego widzisz wersję bez makiety.', 'Spróbuj odświeżyć stronę.', 'Spróbuj ponownie'],
  manual: ['Oglądasz wersję bez 3D i animacji.', '', 'Włącz makietę 3D'],
};
const NOTICES_EN = {
  webgl: ['This browser cannot display 3D graphics (WebGL 2), so you are seeing the version without the 3D scene.', 'Turning on hardware acceleration in the browser settings usually helps.', null],
  error: ['The 3D scene could not be loaded, so you are seeing the version without it.', 'Try refreshing the page.', 'Try again'],
  manual: ['You are viewing the version without 3D and animation.', '', 'Turn on the 3D scene'],
};
function showNotice(kind) {
  let n = $('#notice');
  if (!kind) { n?.remove(); return; }
  if (!n) { n = document.createElement('div'); n.id = 'notice'; n.className = 'notice'; n.setAttribute('role', 'status'); document.body.appendChild(n); }
  const [title, help, action] = (LANG === 'en' ? NOTICES_EN : NOTICES)[kind];
  n.replaceChildren();
  const t = document.createElement('p'); t.innerHTML = '<b></b>'; t.firstChild.textContent = title; if (help) t.append(' ' + help); n.append(t);
  if (action) { const b = document.createElement('button'); b.className = 'btn btn-navy btn-sm'; b.textContent = action; b.addEventListener('click', () => { if (kind === 'error') return location.reload(); prefs.flat = false; store.set('site-flat', '0'); $('[data-a11y="flat"]').setAttribute('aria-pressed', 'false'); go3D(); }); n.append(b); }
  const x = document.createElement('button'); x.className = 'notice-x'; x.setAttribute('aria-label', 'Zamknij komunikat'); x.textContent = '×'; x.addEventListener('click', () => n.remove()); n.append(x);
}

/* ---------- kolory myszy ---------- */
let lastColClick = 0;
const pickColor = (b, user) => {
  $$('.sw').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
  world?.setColorway?.(b.dataset.col); if (user) lastColClick = performance.now();
};
$$('.sw').forEach(b => b.addEventListener('click', () => pickColor(b, true)));
/* ---------- przybliżenie części (Wnętrze): przelot kamery, orbita, zoom ---------- */
const insp = $('#insp'), inspCard = insp.querySelector('.insp-card');
let inspIdx = -1, inspTimer = 0, inspPrevFocus = null;
const inspList = () => world?.inspectList || [];
function inspShow(i) {
  const L = inspList(); if (!L.length) return;
  inspIdx = ((i % L.length) + L.length) % L.length; const p = L[inspIdx];
  world.inspect(inspIdx);
  insp.classList.add('swap'); clearTimeout(inspTimer);
  inspTimer = setTimeout(() => {
    insp.querySelector('.insp-n').textContent = String(inspIdx + 1).padStart(2, '0') + ' / ' + String(L.length).padStart(2, '0');
    insp.querySelector('.insp-l').textContent = p.label; insp.querySelector('.insp-v').textContent = p.value; insp.querySelector('.insp-t').textContent = p.text;
    insp.querySelectorAll('.insp-dots button').forEach((d, k) => { d.classList.toggle('on', k === inspIdx); d.setAttribute('aria-current', k === inspIdx ? 'true' : 'false'); });
    requestAnimationFrame(() => insp.classList.remove('swap'));
  }, 260);
}
function inspOpen(i = 0) {
  if (!world || !inspList().length) return;
  const dots = insp.querySelector('.insp-dots'); if (!dots.children.length) inspList().forEach((p, k) => { const d = document.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', p.label); d.addEventListener('click', () => inspShow(k)); dots.append(d); });
  inspPrevFocus = document.activeElement;
  insp.hidden = false; body.classList.add('inspecting', 'insp-anim'); document.documentElement.style.overflow = 'hidden';
  inspShow(i); setTimeout(() => insp.querySelector('.insp-x').focus({ preventScroll: true }), 50);
}
function inspClose() {
  if (insp.hidden) return;
  world?.inspect(null); inspIdx = -1; insp.hidden = true; body.classList.remove('inspecting'); document.documentElement.style.overflow = '';
  setTimeout(() => body.classList.remove('insp-anim'), 1000); inspPrevFocus?.focus?.({ preventScroll: true });
}
$$('.insp-go').forEach(b => b.addEventListener('click', () => inspOpen(0)));
insp.querySelector('.insp-x').addEventListener('click', inspClose);
insp.querySelector('.insp-prev').addEventListener('click', () => inspShow(inspIdx - 1));
insp.querySelector('.insp-next').addEventListener('click', () => inspShow(inspIdx + 1));
document.addEventListener('keydown', e => { if (insp.hidden) return; if (e.key === 'Escape') { e.preventDefault(); inspClose(); } else if (e.key === 'ArrowRight') inspShow(inspIdx + 1); else if (e.key === 'ArrowLeft') inspShow(inspIdx - 1); });
{ // przeciąganie = obrót, kółko / szczypnięcie = zoom
  const tz = insp.querySelector('.insp-touch'), pts = new Map(); let pinch0 = 0;
  tz.addEventListener('pointerdown', e => { tz.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  tz.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 1) world?.inspectDrag(e.clientX - p[0], e.clientY - p[1]);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0) world?.inspectZoom(pinch0 / d); pinch0 = d; } });
  const up = e => { pts.delete(e.pointerId); pinch0 = 0; };
  tz.addEventListener('pointerup', up); tz.addEventListener('pointercancel', up);
  insp.addEventListener('wheel', e => { e.preventDefault(); world?.inspectZoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
}
$$('.grip-t').forEach(b => b.addEventListener('click', () => { const on = !b.classList.contains('on'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (world) world.setGrips(on); }));
// w sekcji kolorów, gdy nikt nie klika: co 4,5 s kolejny kolor (pokaz „na wystawie”)
setInterval(() => {
  if (!world || reduced || document.hidden || body.classList.contains('flat')) return;
  const sec = $('#kolory'), y = window.scrollY, vh = window.innerHeight;
  const active = Math.abs(y - (sec.offsetTop + sec.offsetHeight / 2 - vh / 2)) < vh * 0.35;
  if (!active || performance.now() - lastColClick < 9000) return;
  const sws = $$('.sw'), i = sws.findIndex(x => x.classList.contains('on'));
  pickColor(sws[(i + 1) % sws.length], false);
}, 4500);

/* ---------- start ---------- */
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => requestAnimationFrame(layout));
addEventListener('pointermove', e => { if (world && e.pointerType === 'mouse') world.setPointer((e.clientX / innerWidth - 0.5) * 2, -(e.clientY / innerHeight - 0.5) * 2); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (!world || body.classList.contains('flat')) return; document.hidden ? world.pause() : world.resume(); });

if (prefs.flat) goFlat(); else go3D();
layout();
