// Parametryczny model MCHOSE A7 V2 Pro (jednostki: cm; przód = +Z, góra = +Y, lewa strona użytkownika = +X, spód na y ≈ 0).
// Kształt z pomiarów (references.md): profil boczny i obrys z góry z EloShapes, detale ze zdjęć producenta.
// Skorupa liczona z P(s, a): s = 0 tył … 1 przód; a = 0 dolna krawędź lewego boku … 0.5 grzbiet … 1 dolna krawędź prawego boku.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
// gładka interpolacja (Hermite) przez punkty [[x, v], …] rosnące w x; styczne skalowane do nierównych odstępów
function spline(pts) {
  return x => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
    let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const t = (x - p1[0]) / (p2[0] - p1[0]), t2 = t * t, t3 = t2 * t, dx = p2[0] - p1[0];
    const m1 = p1 === p0 ? (p2[1] - p1[1]) : (p2[1] - p0[1]) / (p2[0] - p0[0]) * dx;
    const m2 = p3 === p2 ? (p2[1] - p1[1]) : (p3[1] - p1[1]) / (p3[0] - p1[0]) * dx;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
}

// d = mm od przodu
export const SHAPE = {
  L: 125.8,
  // połowa szerokości w rzucie z góry
  HW: [[0, 0], [0.6, 5.6], [1.2, 8.2], [2.3, 11.7], [3.8, 15.8], [5.7, 19.6], [7.9, 23], [10.7, 26], [14.3, 28], [18, 29.75], [22, 30.4], [30, 30.7], [40, 30.75], [50, 30.75], [60, 30.78], [70, 30.8], [78, 30.95], [85, 31.5], [89, 31.62], [95, 31.25], [100, 30.5], [105, 28.6], [110, 26.6], [115, 23.7], [120, 18.6], [123, 14.2], [124.6, 10.3], [125.4, 6.2], [125.8, 0]],
  // górny profil (środek)
  TOP: [[0, 13.4], [0.9, 14.85], [5.3, 17.9], [9.8, 20.8], [14.3, 23.6], [17, 25.4], [20, 27.2], [24, 29.3], [28, 31.1], [32, 32.9], [35.3, 34.27], [38.7, 35.48], [42.1, 36.54], [45.5, 37.46], [49, 38.24], [52.5, 38.88], [56, 39.25], [60.6, 39.75], [66, 39.8], [71.35, 39.66], [74.9, 39.41], [78.5, 39.02], [82, 38.48], [85.5, 37.79], [89, 36.93], [92.4, 35.91], [95.7, 34.72], [99, 33.37], [102.3, 31.85], [105.4, 30.15], [108.4, 28.23], [111.3, 26.13], [114, 23.85], [116.6, 21.39], [119, 18.75], [121.2, 15.92], [123.1, 12.89], [124.6, 9.66], [125.4, 7.4], [125.8, 6.0]],
  // dolna krawędź (przód i tył podcięte); 0.8 mm = wysokość ślizgaczy
  BOT: [[0, 13.4], [0.84, 11.82], [2.79, 8.8], [4.92, 6.0], [7.19, 3.2], [9.61, 1.2], [11.3, 0.8], [122.5, 0.8], [124.2, 1.6], [125.2, 3.0], [125.8, 4.6]],
  // przekrój (skan EloShapes z tyłu/przodu): płaska góra, eliptyczne ramiona, pionowe boki, skos przy spodzie
  topF: 0.54, topN: 2.7, topM: 2.0, chH: 3.0, chIn: 2.5,   // łuk: 54% wysokości, superelipsa (płaska góra, okrągłe ramiona)
  band: 3.0,          // ciemny pas płyty spodniej widoczny z boku (mm)
  lip: 10.0,          // z przodu: pozioma krawędź przycisków (mm nad podłogą); pod nią ciemny, skośny spód z portem
  dB: 56.6,           // tylny szew przycisków
  dSide: 12.5,        // tu kończy się boczny korpus z przodu (dalej przyciski schodzą do krawędzi)
  seamInset: 4.9,     // boczny szew przycisków: odległość od krawędzi w rzucie z góry
  gap: 0.1,           // szczelina (mm): włosowa linia, nie rowek
  wheel: { d0: 10.7, d1: 35.7, half: 4.9, dC: 24, r: 9.8, w: 7.8, y: 23.3 },
  // boczne (tylko lewa = +X): środek d i wysokość y (mm), długość, pochylenie (przód niżej)
  side: [{ d: 47.5, y: 20.5, len: 17.6, tilt: 12 }, { d: 68.7, y: 23.0, len: 17.7, tilt: 4 }],
  sideH: 5.8,
};

export function buildMouse(opts = {}) {
  const S = SHAPE, Lmm = S.L, L = Lmm / 10;
  const cm = v => v / 10;
  const HWf = spline(S.HW), TOPf = spline(S.TOP), BOTf = spline(S.BOT);
  const dOf = s => (1 - s) * Lmm;              // mm od przodu
  const sOf = d => 1 - d / Lmm;
  const zOf = s => (s - 0.5) * L;
  const zd = d => zOf(sOf(d));
  const hw = s => cm(Math.max(0, HWf(dOf(s))));
  const top = s => cm(TOPf(dOf(s)));
  const bot = s => cm(BOTf(dOf(s)));

  // przekrój w s (wg skanu): skos przy spodzie → pionowy bok → eliptyczne ramię → lekko wypukła, płaska góra;
  // próbkowany gęsto i przeparametryzowany długością łuku. Indeks 0 = dolna krawędź +X, NT/2 = środek grzbietu.
  const NT = 160, H2 = NT / 2, secCache = new Map();
  function section(s) {
    const key = Math.round(s * 20000); if (secCache.has(key)) return secCache.get(key);
    const w = Math.max(hw(s), 1e-4), h = top(s), b = Math.min(bot(s), h - 1e-4), H = h - b, xs = [], ys = [], len = [0];
    const ch = Math.min(cm(S.chH), 0.12 * H), ci = Math.min(cm(S.chIn), 0.08 * w);
    // grzbiet i ramiona: JEDNA wypukła superelipsa od pionowego boku (wys. cy) do szczytu (b+H) — bez załamań i wgłębień
    const RY = Math.max(1e-4, Math.min(S.topF * H, H - ch)), cy = b + H - RY;
    const half = [];
    const nC = 10, nW = 14, nTop = H2 - nC - nW + 1;   // punkty: skos, bok, łuk (razem H2 + 1)
    for (let i = 0; i < nC; i++) { const t = i / nC, a = t * Math.PI / 2; half.push([w - ci + ci * Math.sin(a), b + ch * (1 - Math.cos(a))]); }
    for (let i = 0; i < nW; i++) { const t = i / nW; half.push([w, b + ch + (cy - b - ch) * t]); }
    for (let i = 0; i < nTop; i++) { const th = (i / (nTop - 1)) * Math.PI / 2; half.push([w * Math.pow(Math.cos(th), 2 / S.topN), cy + RY * Math.pow(Math.sin(th), 2 / S.topM)]); }
    for (let k = 0; k <= NT; k++) { const q = k <= H2 ? half[k] : half[NT - k]; xs.push(k <= H2 ? q[0] : -q[0]); ys.push(q[1]); if (k) len.push(len[k - 1] + Math.hypot(xs[k] - xs[k - 1], ys[k] - ys[k - 1])); }
    const sec = { xs, ys, len, P: Math.max(len[NT], 1e-6), b, h, w };
    secCache.set(key, sec); return sec;
  }
  function P(s, a, out = new THREE.Vector3()) {
    s = clamp(s); a = clamp(a);
    const sec = section(s), target = a * sec.P;
    let lo = 0, hi = NT; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sec.len[m] < target) lo = m; else hi = m; }
    const f = clamp((target - sec.len[lo]) / Math.max(1e-9, sec.len[hi] - sec.len[lo]));
    return out.set(lerp(sec.xs[lo], sec.xs[hi], f), lerp(sec.ys[lo], sec.ys[hi], f), zOf(s));
  }
  const perim = s => section(clamp(s)).P;
  // a (lewa połowa, a < 0.5) na wysokości y
  function aAtY(s, y) {
    const sec = section(s); if (y <= sec.ys[0]) return 0;
    for (let k = 1; k <= NT / 2; k++) if (sec.ys[k] >= y) { const f = (y - sec.ys[k - 1]) / Math.max(1e-9, sec.ys[k] - sec.ys[k - 1]); return lerp(sec.len[k - 1], sec.len[k], f) / sec.P; }
    return 0.5;
  }
  // a (lewa połowa) bocznego szwu: tam, gdzie x = maks. szerokość − inset (idąc od grzbietu na zewnątrz)
  function aAtInset(s, inset) {
    const sec = section(s); let xm = 0; for (let k = 0; k <= NT / 2; k++) xm = Math.max(xm, sec.xs[k]);
    const xt = xm - inset;
    for (let k = NT / 2; k > 0; k--) if (sec.xs[k - 1] >= xt) { const f = (xt - sec.xs[k]) / Math.max(1e-9, sec.xs[k - 1] - sec.xs[k]); return lerp(sec.len[k], sec.len[k - 1], f) / sec.P; }
    return 0;
  }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
  function normalAt(s, a, out = new THREE.Vector3()) {
    const e = 0.002;
    P(Math.min(1, s + e), a, _a); P(Math.max(0, s - e), a, _b); const ts = _a.sub(_b);
    P(s, Math.min(1, a + e), _c); P(s, Math.max(0, a - e), _d); const ta = _c.sub(_d);
    out.crossVectors(ta, ts).normalize();
    if (out.lengthSq() < 0.5) { P(s, a, out); out.z = 0; out.y -= bot(s); out.normalize(); }
    return out;
  }
  function tangentS(s, a, out = new THREE.Vector3()) { const e = 0.002; P(Math.min(1, s + e), a, out); P(Math.max(0, s - e), a, _b); return out.sub(_b).normalize(); }

  /* ---------- granice łat ---------- */
  const g = cm(S.gap), W = S.wheel, gs = S.gap / Lmm;
  const sB = sOf(S.dB), sSide = sOf(S.dSide), sTip = sOf(0.25);
  // górna granica ciemnego pasa: zwykle 3 mm nad spodem; z przodu sięga poziomej krawędzi przycisków (lip)
  const aSk = s => { const sec = section(s), d = dOf(s), band = Math.min(cm(S.band), (sec.h - sec.b) * 0.22), f = 1 - sstep(13, 22, d);
    const y = Math.min(Math.max(sec.b + band, lerp(sec.b + band, cm(S.lip), f)), sec.b + (sec.h - sec.b) * 0.8); return aAtY(s, y); };
  // boczny szew: na ramieniu w środku długości, z przodu schodzi do pasa płyty (przyciski tworzą cały przód)
  const aSeam = s => { const d = dOf(s), shoulder = aAtInset(s, cm(S.seamInset)), low = aSk(s) + g / perim(s); return lerp(low, Math.max(low, shoulder), sstep(S.dSide - 1, S.dSide + 5, d)); };
  const cGap = s => { const d = dOf(s); return cm(0.06 + (W.half - 0.06) * sstep(W.d0 - 1.2, W.d0 + 0.6, d) * (1 - sstep(W.d1 - 0.6, W.d1 + 1.2, d))); };

  // łata: siatka (s, t) z zagęszczeniem przy krawędziach i zaokrągleniem krawędzi
  const grade = x => 0.5 * x + 0.5 * (0.5 - 0.5 * Math.cos(Math.PI * x));
  function patch(s0, s1, aLo, aHi, ns, na, bevel = {}, r = 0.018, sink = 0) {
    const pos = new Float32Array((ns + 1) * (na + 1) * 3), uv = new Float32Array((ns + 1) * (na + 1) * 2), idx = [], p = new THREE.Vector3(), n = new THREE.Vector3();
    const bv = (k, s, a) => { const b = bevel[k]; return typeof b === 'function' ? b(s, a) : (b || 0); };
    for (let i = 0; i <= ns; i++) {
      const s = lerp(s0, s1, grade(i / ns)), lo = aLo(s), hi = Math.max(lo, aHi(s)), Pm = perim(s);
      for (let j = 0; j <= na; j++) {
        const a = lerp(lo, hi, grade(j / na));
        P(s, a, p);
        let inset = 0;
        const dist = { s0: (s - s0) * L, s1: (s1 - s) * L, lo: (a - lo) * Pm, hi: (hi - a) * Pm };
        for (const k in dist) {
          const m = bv(k, s, a); if (m <= 0) continue;
          const x = 1 - clamp(dist[k] / r); inset = Math.max(inset, m * r * (1 - Math.sqrt(Math.max(0, 1 - x * x))));
        }
        if (inset > 0 || sink) { normalAt(s, a, n); p.addScaledVector(n, -(inset + sink)); }
        pos.set([p.x, p.y, p.z], (i * (na + 1) + j) * 3);
        uv.set([j / na, i / ns], (i * (na + 1) + j) * 2);
      }
    }
    for (let i = 0; i < ns; i++) for (let j = 0; j < na; j++) { const A = i * (na + 1) + j, B = A + na + 1; idx.push(A, A + 1, B, A + 1, B + 1, B); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  const q = opts.lite ? 0.65 : 1, Q = n => Math.max(6, Math.round(n * q));
  const one = () => 1;
  const geoBody = mergeGeometries([
    // tył: od czubka do tylnego szwu przycisków
    patch(0, sB - gs, aSk, s => 1 - aSk(s), Q(80), Q(130), { s1: (s, a) => sstep(aSeam(s) - 0.02, aSeam(s) + 0.01, a) * (1 - sstep(1 - aSeam(s) - 0.01, 1 - aSeam(s) + 0.02, a)), lo: one, hi: one }),
    // boki (lewy, prawy) między pasem płyty a bocznym szwem
    patch(sB - gs, sSide, aSk, s => aSeam(s) - g / perim(s), Q(70), Q(36), { hi: one, lo: one }),
    patch(sB - gs, sSide, s => 1 - aSeam(s) + g / perim(s), s => 1 - aSk(s), Q(70), Q(36), { lo: one, hi: one }),
  ]);
  const btnBevel = { s0: one, s1: one, lo: one, hi: one };
  const geoBtnL = patch(sB + gs, sTip, s => aSeam(s) + g / perim(s), s => 0.5 - cGap(s) / perim(s), Q(90), Q(44), btnBevel, 0.018);
  const geoBtnR = patch(sB + gs, sTip, s => 0.5 + cGap(s) / perim(s), s => 1 - aSeam(s) - g / perim(s), Q(90), Q(44), btnBevel, 0.018);
  const geoInner = patch(0.004, 0.996, s => aSk(s), s => 1 - aSk(s), Q(70), Q(90), {}, 0, 0.045);
  // pas płyty spodniej (ciemny) po obu stronach + płaski spód między dolnymi krawędziami
  const geoSkirt = mergeGeometries([
    patch(0, 1, () => 0, s => aSk(s) - g / perim(s), Q(110), 4, { hi: one }, 0.015),
    patch(0, 1, s => 1 - aSk(s) + g / perim(s), () => 1, Q(110), 4, { lo: one }, 0.015),
  ]);
  const geoBottom = (() => {
    const ns = Q(110), na = 12, pos = [], idx = [], p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
    for (let i = 0; i <= ns; i++) { const s = grade(i / ns); P(s, 0, p0); P(s, 1, p1); for (let j = 0; j <= na; j++) { const t = j / na; pos.push(lerp(p0.x, p1.x, t), lerp(p0.y, p1.y, t), p0.z); } }
    for (let i = 0; i < ns; i++) for (let j = 0; j < na; j++) { const A = i * (na + 1) + j, B = A + na + 1; idx.push(A, B, A + 1, A + 1, B, B + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
  })();

  /* ---------- materiały ---------- */
  const M = {
    shell: new THREE.MeshPhysicalMaterial({ color: 0x15161a, roughness: 0.5, metalness: 0.0, clearcoat: 0.08, clearcoatRoughness: 0.5, envMapIntensity: 0.45 }),
    inner: new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.9 }),
    base:  new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.72 }),
    feet:  new THREE.MeshPhysicalMaterial({ color: 0xeeebe4, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.82 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.22, metalness: 1 }),
    lens:  new THREE.MeshPhysicalMaterial({ color: 0x0d0d0f, roughness: 0.08, clearcoat: 1, emissive: 0xff2a1a, emissiveIntensity: 0 }),
    pcb:   new THREE.MeshStandardMaterial({ color: 0x0f1512, roughness: 0.75, metalness: 0, envMapIntensity: 0.4 }),
    chip:  new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.35 }),
    gold:  new THREE.MeshStandardMaterial({ color: 0xd9a646, roughness: 0.3, metalness: 1 }),
    sw:    new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.4 }),
    swTop: new THREE.MeshStandardMaterial({ color: 0xe8e3d8, roughness: 0.35 }),
    batt:  new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.32, metalness: 0.85 }),
    led:   new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffb55e, emissiveIntensity: 2.2 }),
    ledG:  new THREE.MeshStandardMaterial({ color: 0x0a1a0c, emissive: 0x3dff6a, emissiveIntensity: 2.4 }),
    hub:   new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.42 }),
    plast: new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.62 }),        // czarny plastik wspornika i słupków
    enc:   new THREE.MeshStandardMaterial({ color: 0x2f6fd6, roughness: 0.4 }),          // niebieski enkoder TTC
    tape:  new THREE.MeshStandardMaterial({ color: 0xe9b928, roughness: 0.35 }),         // żółta taśma Kapton na akumulatorze
    fpc:   new THREE.MeshStandardMaterial({ color: 0xf2f1ec, roughness: 0.5, side: THREE.DoubleSide }),   // biała taśma FPC
    screw: new THREE.MeshStandardMaterial({ color: 0xb9bcc2, roughness: 0.28, metalness: 1 }),
  };
  M.base.side = THREE.DoubleSide;   // od środka widać wewnętrzną stronę pasa płyty (przy rozłożeniu)

  // fala zmiany koloru: nowy kolor „przejeżdża” po skorupie od tyłu do przodu ze świecącą krawędzią
  const wipe = { uReveal: { value: 99 }, uScan: { value: -99 }, uScanOn: { value: 0 }, uWipe: { value: -99 }, uColB: { value: new THREE.Color() }, uOrigin: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(0, 0, 1) }, uEdge: { value: new THREE.Color(0x2fd496) }, uTint: { value: new THREE.Color(0x14845a) } };
  M.shell.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, wipe);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uOrigin; uniform vec3 uAxis; varying float vWZ; varying float vWY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec3 wpS = (modelMatrix * vec4(transformed, 1.0)).xyz; vWZ = dot(wpS - uOrigin, uAxis); vWY = wpS.y - uOrigin.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWipe, uScan, uScanOn, uReveal; uniform vec3 uTint; uniform vec3 uColB; uniform vec3 uEdge; varying float vWZ; varying float vWY;\nfloat gLine(float x, float w){ float f = fract(x); return 1.0 - smoothstep(0.0, w, min(f, 1.0 - f)); }')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vWY > uReveal) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(uColB, diffuseColor.rgb, smoothstep(uWipe - 0.04, uWipe + 0.04, vWZ));\n'
        + 'float tEdge = exp(-pow((vWZ - uWipe) * 7.0, 2.0)) * step(-50.0, uWipe) + (uReveal < 50.0 ? exp(-pow((vWY - uReveal) * 8.0, 2.0)) : 0.0);\n'
        + 'if (uScanOn > 0.001) { float tb = exp(-pow((vWY - uScan) * 9.0, 2.0)); float ttr = smoothstep(uScan - 1.6, uScan, vWY) * step(vWY, uScan); tEdge += (tb * 0.8 + max(gLine(vWY * 3.0, 0.04), gLine(vWZ * 1.0, 0.02)) * ttr * 0.5) * uScanOn; }\n'
        + 'diffuseColor.rgb = mix(diffuseColor.rgb, uTint, clamp(tEdge, 0.0, 0.75));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uEdge * 2.5 * exp(-pow((vWZ - uWipe) * 7.0, 2.0)) * step(-50.0, uWipe);\n'
        + '// skan: świecąca płaszczyzna jedzie w górę, za nią warstwice i linie konstrukcyjne (blueprint)\n'
        + 'if (uScanOn > 0.001) { float band = exp(-pow((vWY - uScan) * 9.0, 2.0)); float trail = smoothstep(uScan - 1.6, uScan, vWY) * step(vWY, uScan);'
        + ' float grid = max(gLine(vWY * 3.0, 0.05), gLine(vWZ * 1.0, 0.025)); totalEmissiveRadiance += uEdge * (band * 3.2 + grid * trail * 1.4) * uScanOn; }\n'
        + 'if (uReveal < 50.0) totalEmissiveRadiance += uEdge * 4.0 * exp(-pow((vWY - uReveal) * 8.0, 2.0));');
  };
  M.shell.customProgramCacheKey = () => 'shellWipeScanReveal';
  // pozostałe materiały myszy: tylko „druk” od spodu (fragmenty powyżej uReveal są odrzucane)
  const addReveal = (mat, key) => {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uReveal = wipe.uReveal; sh.uniforms.uOrigin = wipe.uOrigin;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uOrigin; varying float vWY;').replace('#include <project_vertex>', '#include <project_vertex>\nvWY = (modelMatrix * vec4(transformed, 1.0)).y - uOrigin.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uReveal; varying float vWY;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vWY > uReveal) discard;');
    };
    mat.customProgramCacheKey = () => 'reveal-' + key;
  };
  for (const k of ['inner', 'base', 'feet', 'rubber', 'metal', 'lens', 'chip', 'sw', 'ledG', 'hub']) addReveal(M[k], k);
  const root = new THREE.Group(); root.name = 'mouse';
  const shell = new THREE.Group(), btns = new THREE.Group(), guts = new THREE.Group(), base = new THREE.Group();
  const mech = new THREE.Group(), mechDet = new THREE.Group();   // mechanizm przycisków: wspornik, płytka, przełączniki, enkoder, rolka
  root.add(base, guts, mech, shell); shell.add(btns); mech.add(mechDet);
  const mesh = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
  mesh(geoBody, M.shell, shell);
  mesh(geoInner, M.inner, shell);
  const btnL = mesh(geoBtnL, M.shell, btns); mesh(geoBtnR, M.shell, btns);
  mesh(geoSkirt, M.base, base);
  mesh(geoBottom, M.base, base);

  /* ---------- rolka: guma z poprzecznym bieżnikiem, jasne brzegi ---------- */
  { const r = cm(W.r), w = cm(W.w), tw = w * 0.78, tire = new THREE.CylinderGeometry(r, r, tw, 120, 10, false);
    const p = tire.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ang = Math.atan2(z, x), rr = Math.hypot(x, z);
      if (rr < r * 0.5) continue;
      const rib = 0.028 * Math.pow(Math.max(0, Math.cos(ang * 30)), 4);
      const edge = 1 - Math.pow(Math.abs(y) / (tw / 2), 8) * 0.06;
      const k = (r * edge - 0.02 + rib) / rr; p.setX(i, x * k); p.setZ(i, z * k);
    }
    tire.computeVertexNormals(); tire.rotateZ(Math.PI / 2);
    const wheel = new THREE.Group(); mesh(tire, [M.rubber, M.hub, M.hub], wheel);
    // biała piasta TTC: boki z czterema szprychami (okna między nimi ciemne), oś
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 4; k++) { const win = new THREE.Mesh(new THREE.RingGeometry(r * 0.3, r * 0.74, 14, 1, k * Math.PI / 2 + 0.22, Math.PI / 2 - 0.44), M.inner); win.rotation.y = sx * Math.PI / 2; win.position.x = sx * (tw / 2 + 0.003); wheel.add(win); }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.16, 0.04, 20), M.hub); cap.rotation.z = Math.PI / 2; cap.position.x = sx * (tw / 2 + 0.02); wheel.add(cap);
    }
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, w + 0.5, 12), M.gold); axle.rotation.z = Math.PI / 2; wheel.add(axle);
    wheel.position.set(0, cm(W.y), zd(W.dC));
    mech.add(wheel); root.userData.wheel = wheel;
  }

  /* ---------- przyciski boczne (lewa strona = +X) i dioda ---------- */
  const onSide = (d, y) => { const s = sOf(d), a = aAtY(s, cm(y)); return { s, a, p: P(s, a), n: normalAt(s, a), t: tangentS(s, a) }; };
  for (const sb of S.side) {
    const lw = cm(sb.len) / 2, lh = cm(S.sideH) / 2, rr = Math.min(0.26, lh * 0.95), shp = new THREE.Shape();
    shp.moveTo(-lw + rr, -lh); shp.lineTo(lw - rr, -lh); shp.quadraticCurveTo(lw, -lh, lw, -lh + rr); shp.lineTo(lw, lh - rr); shp.quadraticCurveTo(lw, lh, lw - rr, lh);
    shp.lineTo(-lw + rr, lh); shp.quadraticCurveTo(-lw, lh, -lw, lh - rr); shp.lineTo(-lw, -lh + rr); shp.quadraticCurveTo(-lw, -lh, -lw + rr, -lh);
    const geo = new THREE.ExtrudeGeometry(shp, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4, curveSegments: 10 }); geo.translate(0, 0, -0.06);
    const { p, n } = onSide(sb.d, sb.y);
    // oś długa: w stronę przodu (+Z), pochylona w dół o tilt; oś krótka: w górę po boku
    const fwd = new THREE.Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize(), upv = new THREE.Vector3().crossVectors(n, fwd).normalize();
    if (upv.y < 0) upv.negate();
    const a = THREE.MathUtils.degToRad(sb.tilt), ax = fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(upv, -Math.sin(a)), ay = upv.clone().multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a));
    const m = new THREE.Mesh(geo, M.shell);
    m.matrix.makeBasis(ax, ay.clone().negate(), n); m.matrix.setPosition(p.clone().addScaledVector(n, -0.07)); m.matrixAutoUpdate = false; shell.add(m);   // wystają ~0,6 mm (obrys EloShapes)
  }
  { const { p, n } = onSide(34, 16.2); const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), M.ledG); led.position.copy(p).addScaledVector(n, -0.01); shell.add(led); }

  /* ---------- gripy z zestawu (taśma antypoślizgowa): komplet 6 naklejek ----------
     układ i faktura wg zdjęć egzemplarza (2026-12-17): czarna taśma w drobne romby; 2 na przyciski (prawie całe),
     2 boczne (dolna część boku, pod przyciskami bocznymi), pasek w poprzek grzbietu za garbem, „podkowa” na tyle */
  const grips = [];
  M.grip = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0, alphaTest: 0.5, bumpScale: 0.9 });
  addReveal(M.grip, 'grip');
  {
    const PXMM = 14;   // rozdzielczość tekstury: px na mm
    // zaokrąglony wielokąt (px)
    const roundPoly = (g, pts, rad) => { const n = pts.length; g.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2); for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; g.arcTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, rad); } g.closePath(); };
    // ścieżka w znormalizowanych (u →, v ↑) współrzędnych płótna
    const pen = (g, W, H) => { const X = u => u * W, Y = v => (1 - v) * H; return {
      M: (u, v) => g.moveTo(X(u), Y(v)), L: (u, v) => g.lineTo(X(u), Y(v)),
      Q: (cu, cv, u, v) => g.quadraticCurveTo(X(cu), Y(cv), X(u), Y(v)) }; };
    // zaokrąglony prostokąt w (u, v) z promieniem w mm
    const rrect = (u0, v0, u1, v1, rmm) => (g, W, H) => { const ru = rmm * PXMM / W, rv = rmm * PXMM / H, p = pen(g, W, H);
      p.M(u0 + ru, v0); p.L(u1 - ru, v0); p.Q(u1, v0, u1, v0 + rv); p.L(u1, v1 - rv); p.Q(u1, v1, u1 - ru, v1); p.L(u0 + ru, v1); p.Q(u0, v1, u0, v1 - rv); p.L(u0, v0 + rv); p.Q(u0, v0, u0 + ru, v0); };
    // tekstura: czarna baza, rowki w romby (kolor + bump), jaśniejsza krawędź cięcia; alpha = sylwetka
    function tapeTex(wmm, hmm, outline, alongV) {
      const W = Math.max(8, Math.round(wmm * PXMM)), H = Math.max(8, Math.round(hmm * PXMM)), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
      const col = mk(), bmp = mk(), alp = mk(), gc = col.getContext('2d'), gb = bmp.getContext('2d'), ga = alp.getContext('2d');
      gc.fillStyle = '#18191b'; gc.fillRect(0, 0, W, H); gb.fillStyle = '#fff'; gb.fillRect(0, 0, W, H);
      const th = alongV ? Math.PI / 2 - 0.6 : 0.6, sp = 1.25 * PXMM, R = Math.hypot(W, H);   // romby ~2,2 × 1,5 mm (jak na taśmie)
      for (const sg of [1, -1]) {
        const dx = Math.cos(th), dy = Math.sin(th) * sg, nx = -dy, ny = dx;
        for (let o = -R; o < R; o += sp) {
          const cx = W / 2 + nx * o, cy = H / 2 + ny * o;
          gc.strokeStyle = 'rgba(0,0,0,0.85)'; gc.lineWidth = 0.24 * PXMM; gc.beginPath(); gc.moveTo(cx - dx * R, cy - dy * R); gc.lineTo(cx + dx * R, cy + dy * R); gc.stroke();
          gc.strokeStyle = 'rgba(255,255,255,0.07)'; gc.lineWidth = 0.12 * PXMM; gc.beginPath(); gc.moveTo(cx - dx * R + nx * 3, cy - dy * R + ny * 3); gc.lineTo(cx + dx * R + nx * 3, cy + dy * R + ny * 3); gc.stroke();
          gb.strokeStyle = '#000'; gb.lineWidth = 0.3 * PXMM; gb.beginPath(); gb.moveTo(cx - dx * R, cy - dy * R); gb.lineTo(cx + dx * R, cy + dy * R); gb.stroke();
        }
      }
      gc.beginPath(); outline(gc, W, H); gc.strokeStyle = 'rgba(150,154,158,0.6)'; gc.lineWidth = 0.55 * PXMM; gc.stroke();   // krawędź cięcia łapie światło
      ga.fillStyle = '#000'; ga.fillRect(0, 0, W, H); ga.fillStyle = '#fff'; ga.beginPath(); outline(ga, W, H); ga.fill();
      const t = (c, srgb) => { const tx = new THREE.CanvasTexture(c); if (srgb) tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx; };
      return { map: t(col, true), bump: t(bmp), alpha: t(alp) };
    }
    // siatka na skorupie: map(u, v) → [s, a]; mirror = druga strona (−X)
    function gripGeo(map, nu, nv, mirror) {
      const pos = [], uv = [], idx = [], p = new THREE.Vector3(), n = new THREE.Vector3(), nav = new THREE.Vector3();
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const sa = map(i / nu, j / nv), a = mirror ? 1 - sa[1] : sa[1];
        P(sa[0], a, p); normalAt(sa[0], a, n); p.addScaledVector(n, 0.025); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); nav.add(n);
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const nn = geo.attributes.normal; let dot = 0; for (let k = 0; k < nn.count; k += 7) dot += nn.getX(k) * nav.x + nn.getY(k) * nav.y + nn.getZ(k) * nav.z;
      if (dot < 0) { geo.index.array.reverse(); geo.computeVertexNormals(); }
      return { geo, out: nav.normalize() };
    }
    const aAtX = (s, x) => { const sec = section(s); for (let k = NT / 2; k > 0; k--) if (sec.xs[k - 1] >= x) { const f = (x - sec.xs[k]) / Math.max(1e-9, sec.xs[k - 1] - sec.xs[k]); return lerp(sec.len[k], sec.len[k - 1], f) / sec.P; } return 0; };
    const hwmm = d => Math.max(0, HWf(d)), aY = (s, y) => aAtY(s, cm(y));
    // boczny szew przycisków (mm): wysokość i odległość od osi — naklejki trzymają się od niego z odstępem (jak na egzemplarzu)
    const _q = new THREE.Vector3(), seamY = d => { const s = sOf(d); return P(s, aSeam(s), _q).y * 10; }, seamX = d => { const s = sOf(d); return P(s, aSeam(s), _q).x * 10; };
    const mat = (tx) => { const m = M.grip.clone(); m.map = tx.map; m.bumpMap = tx.bump; m.alphaMap = tx.alpha; m.onBeforeCompile = M.grip.onBeforeCompile; m.customProgramCacheKey = M.grip.customProgramCacheKey; return m; };
    const add = (geo, m, parent) => { const ms = new THREE.Mesh(geo.geo, m); parent.add(ms); grips.push({ m: ms, out: geo.out }); };

    // 1–2. przyciski: d 2–55 mm (do tylnego szwu), od kanału rolki (x 5,5 mm; za rolką ~1 mm od środka) do bocznego szwu
    const BD0 = 1.5, BD1 = 55, bLo = d => 4.4 - 2.8 * sstep(37.5, 41, d), bHi = d => Math.max(bLo(d) + 4, Math.min(hwmm(d) - 4.7, seamX(d) - 1.6));
    const btnMap = (u, v) => { const d = lerp(BD0, BD1, u), s = sOf(d); return [s, aAtX(s, cm(lerp(bLo(d), bHi(d), v)))]; };
    const mBtn = mat(tapeTex(BD1 - BD0, 22, rrect(0.012, 0.03, 0.985, 0.97, 2.2)));

    // 3–4. boki: d 13–105 mm, od pasa płyty (z przodu wyżej, przy wardze) w górę; górna krawędź: z przodu pod szwem,
    //      pod przyciskami bocznymi tuż pod nimi, za nimi wyżej; tył zaokrąglony
    const SD0 = 13, SD1 = 101.5, SYT = 24.5, yLo = d => 4 + 6 * (1 - sstep(13, 22, d));
    const yTop = d => d < 37.5 ? lerp(Math.min(21, seamY(d) - 2.6), 15.3, sstep(31, 37.5, d)) : d < 78 ? lerp(15.3, 16.1, sstep(40, 70, d)) : lerp(16.1, 22.5, sstep(78.5, 86, d));
    const sideMap = (u, v) => { const d = lerp(SD0, SD1, u), s = sOf(d); return [s, aY(s, lerp(yLo(d), SYT, v))]; };
    const sideOutline = (g, W, H) => {   // sylwetka liczona w mm i przeliczana na (u, v) siatki
      const U = d => (d - SD0) / (SD1 - SD0), V = (d, y) => (y - yLo(d)) / (SYT - yLo(d)), p = pen(g, W, H), N = 90;
      let dF = SD0 + 1; while (dF < 30 && yTop(dF) - yLo(dF) < 6.5) dF += 0.25;   // przód: tam, gdzie pod szwem jest już miejsce na taśmę
      const d0 = dF + 3;
      p.M(U(d0), V(d0, yLo(d0) + 0.9));
      for (let i = 0; i <= N; i++) { const d = lerp(d0, 97.5, i / N); p.L(U(d), V(d, yLo(d) + 0.9)); }   // dolna krawędź
      p.Q(U(101.2), V(101.2, 4.9), U(101.2), V(101.2, 9)); p.L(U(101.2), V(101.2, yTop(100) - 3.5)); p.Q(U(101.2), V(101.2, yTop(100)), U(97.5), V(97.5, yTop(97.5)));
      for (let i = 0; i <= N; i++) { const d = lerp(97.5, d0, i / N); p.L(U(d), V(d, yTop(d))); }   // górna krawędź
      p.Q(U(dF), V(dF, yTop(dF)), U(dF), V(dF, (yTop(dF) + yLo(dF)) / 2)); p.Q(U(dF), V(dF, yLo(dF) + 0.9), U(d0), V(d0, yLo(d0) + 0.9)); };
    const mSide = mat(tapeTex(SD1 - SD0, 18, sideOutline));

    // 5. pasek w poprzek grzbietu za garbem (zdjęcie z góry: d 88–104): przednia krawędź prosta, tylna wybrzuszona w środku; końce na ramionach
    const bandMap = (u, v) => { const e = (2 * v - 1) ** 2, d = lerp(89 + 1 * e, 103.5 - 4 * e, u), s = sOf(d), a0 = aY(s, 24); return [s, lerp(a0, 1 - a0, v)]; };
    const mBand = mat(tapeTex(13, 72, rrect(0.03, 0.006, 0.97, 0.994, 4.5), true));

    // 6. „podkowa”: wąski półksiężyc na dole tyłu — w osi od d ~119,5 do końca, końce zwężają się i schodzą nisko na boki (do d ~103,5)
    const RD0 = 103, RD1 = 125.45;
    const rearMap = (u, v) => { const d = lerp(RD0, RD1, u), s = sOf(d), a0 = aY(s, 4); return [s, lerp(a0, 1 - a0, v)]; };
    const mRear = mat(tapeTex(RD1 - RD0, 80, (g, W, H) => { const U = d => (d - RD0) / (RD1 - RD0), px = ([d, v]) => [U(d) * W, (1 - v) * H];
      // wewnętrzna krawędź liczona z wysokości: po bokach ~12 mm nad blatem, ku tyłowi wyżej, w osi do d ~119,5
      const yE = d => 11.5 + 7.5 * Math.pow(clamp((d - 104) / 15.5), 2.2);
      const vE = d => { const s = sOf(d), a0 = aY(s, 4), sec = section(s); return yE(d) >= sec.h * 10 - 0.05 ? 0.5 : Math.min(0.5, (aY(s, yE(d)) - a0) / Math.max(1e-6, 1 - 2 * a0)); };
      const inner = []; for (let i = 0; i <= 40; i++) { const d = lerp(103.6, 121, i / 40); inner.push([d, vE(d)]); if (vE(d) >= 0.5) break; }
      const pts = [[103.6, 0.012], [125.38, 0.012], [125.38, 0.988], [103.6, 0.988], ...inner.map(([d, v]) => [d, 1 - v]), ...inner.slice(0, -1).reverse()];
      const q = pts.map(px); g.moveTo(q[0][0], q[0][1]); for (const [x, y] of q.slice(1)) g.lineTo(x, y); g.closePath(); }, true));

    for (const mirror of [false, true]) {
      add(gripGeo(sideMap, 90, 24, mirror), mSide, shell);
      add(gripGeo(btnMap, 60, 26, mirror), mBtn, mirror ? btns : btnL);
    }
    add(gripGeo(bandMap, 16, 70, false), mBand, shell);
    add(gripGeo(rearMap, 36, 80, false), mRear, shell);
    for (const g of grips) g.m.visible = false;
  }

  /* ---------- spód: ślizgacze, sensor, suwak, DPI, schowek, port ---------- */
  const yB = cm(0.8);   // płaski spód (nad ślizgaczami)
  const foot = (shape) => { const fg = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.03, bevelSegments: 3, curveSegments: 24 }); fg.rotateX(Math.PI / 2); fg.translate(0, yB - 0.018, 0); return mesh(fg, M.feet, base); };
  const xb = s => P(s, 0).x;
  { // przedni: duży prostokąt z zaokrągleniami (d 21–40, ~80% szerokości)
    const hwF = Math.min(xb(sOf(21)), xb(sOf(40))) * 0.82, z0 = zd(40), z1 = zd(21), r = 0.45, sh = new THREE.Shape();
    sh.moveTo(-hwF + r, z0); sh.lineTo(hwF - r, z0); sh.quadraticCurveTo(hwF, z0, hwF, z0 + r); sh.lineTo(hwF, z1 - r); sh.quadraticCurveTo(hwF, z1, hwF - r, z1);
    sh.quadraticCurveTo(0, z1 + 0.2, -hwF + r, z1); sh.quadraticCurveTo(-hwF, z1, -hwF, z1 - r); sh.lineTo(-hwF, z0 + r); sh.quadraticCurveTo(-hwF, z0, -hwF + r, z0); foot(sh);
  }
  const sensorZ = zd(57.5);
  { const ring = new THREE.Shape(); ring.absarc(0, sensorZ, 0.84, 0, Math.PI * 2); const h = new THREE.Path(); h.absarc(0, sensorZ, 0.5, 0, Math.PI * 2, true); ring.holes.push(h); foot(ring); }
  { // tylny: podkowa wzdłuż obrysu (d 78 → tył → d 78)
    const N = 48, inset0 = 0.3, bandW = 0.95;
    const outl = (d, side, off) => {   // punkt obrysu przesunięty do środka o off (cm), wzdłuż normalnej 2D
      const s = sOf(d), e = 0.25, a = new THREE.Vector2(xb(s) * side, zOf(s)), b = new THREE.Vector2(xb(sOf(d - e)) * side, zd(d - e)), c = new THREE.Vector2(xb(sOf(Math.min(125.8, d + e))) * side, zd(Math.min(125.8, d + e)));
      const tx = b.x - c.x, tz = b.y - c.y, l = Math.hypot(tx, tz) || 1; let nx = -tz / l, nz = tx / l; if (nx * side > 0) { nx = -nx; nz = -nz; }
      return new THREE.Vector2(a.x + nx * off, a.y + nz * off);
    };
    const dEndO = 125.8 - inset0 - 0.05, dEndI = 125.8 - inset0 - bandW - 0.2, pts = [];
    for (let i = 0; i <= N; i++) pts.push(outl(lerp(78, dEndO, i / N), 1, inset0));
    for (let i = N; i >= 0; i--) pts.push(outl(lerp(78, dEndO, i / N), -1, inset0));
    for (let i = 0; i <= N; i++) pts.push(outl(lerp(78, dEndI, i / N), -1, inset0 + bandW));
    for (let i = N; i >= 0; i--) pts.push(outl(lerp(78, dEndI, i / N), 1, inset0 + bandW));
    foot(new THREE.Shape(pts));
    // schowek na odbiornik w środku podkowy
    const lid = new THREE.Mesh(new RoundedBoxGeometry(2.1, 0.03, 1.5, 2, 0.012), new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.55 })); lid.position.set(0, yB - 0.012, zd(100.5)); base.add(lid);
    const notch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 24), M.inner); notch.position.set(0, yB - 0.02, zd(93.6)); base.add(notch);
  }
  { // sensor, suwak zasilania (prawa = −X), DPI (lewa = +X, radełkowany), nadruki
    const win = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.02, 40), M.inner); win.position.set(0, yB - 0.012, sensorZ); base.add(win);
    const lens = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.04, 0.52, 2, 0.08), M.lens); lens.position.set(0, yB - 0.02, sensorZ); base.add(lens); root.userData.lens = lens;
    const sw = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.05, 1.25, 3, 0.022), M.chip); sw.position.set(-1.25, yB - 0.02, sensorZ); base.add(sw);
    const knob = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.07, 0.42, 2, 0.05), M.sw); knob.position.set(-1.25, yB - 0.045, sensorZ + 0.25); base.add(knob);
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), M.inner); dot.position.set(-1.25, yB - 0.015, sensorZ + 1.0); base.add(dot);
    const dpi = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 32), new THREE.MeshStandardMaterial({ color: 0x1c1c1f, roughness: 0.9 })); dpi.position.set(1.25, yB - 0.03, sensorZ); base.add(dpi);
    const printTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g2 = c.getContext('2d'); g2.fillStyle = '#000'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#fff'; g2.textAlign = 'center'; draw(g2); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
    const printMat = tex => new THREE.MeshStandardMaterial({ color: 0x77736e, roughness: 0.6, transparent: true, alphaMap: tex, depthWrite: false });
    const decal = (tex, w, h, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), printMat(tex)); m.rotation.x = Math.PI / 2; m.position.set(x, yB - 0.004, z); base.add(m); };
    decal(printTex(1024, 256, g2 => { g2.font = '600 96px "Unbounded", Inter, sans-serif'; g2.fillText('A7  V2  PRO', 512, 112); g2.font = '400 34px "Unbounded", Inter, sans-serif'; g2.fillText('PAW3395 · 2.4G · BT · USB-C · 5V ⎓ 500mA', 512, 190); }), 3.2, 0.8, 0, zd(75));
    decal(printTex(256, 256, g2 => { g2.font = '600 54px "Unbounded", Inter, sans-serif'; g2.fillText('DPI', 128, 150); }), 0.5, 0.5, 1.25, sensorZ - 0.75);
    decal(printTex(256, 256, g2 => { g2.font = '600 40px "Unbounded", Inter, sans-serif'; g2.fillText('2.4G', 128, 70); g2.fillText('OFF', 128, 140); g2.fillText('BT', 128, 210); }), 0.6, 0.6, -0.6, sensorZ);
  }
  { // port USB-C na skośnym przodzie spodu (d ≈ 7)
    const mid = d => P(sOf(d), 0).lerp(P(sOf(d), 1), 0.5);
    const c = mid(7.2), t = mid(6.2).sub(mid(8.2)).normalize(), x = new THREE.Vector3(1, 0, 0), n = new THREE.Vector3().crossVectors(x, t).normalize();
    const port = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.12, 0.36, 3, 0.05), M.inner);
    port.matrix.makeBasis(x, n, new THREE.Vector3().crossVectors(x, n)); port.matrix.setPosition(c.addScaledVector(n, -0.03)); port.matrixAutoUpdate = false; base.add(port);
  }

  const traces = [];
  /* ---------- wnętrze (widok rozłożony) ----------
     wg rozbiórki TechPowerUp (A7 V2 Ultra, ta sama konstrukcja) i oficjalnego renderu MCHOSE:
     dolna skorupa z żebrami i tulejami → cienka płytka główna (rama z wycięciem na rolkę; sensor, MCU Realtek, złącza)
     + akumulator 500 mAh z tyłu → plastikowy wspornik z płytką przycisków (2× Omron, przycisk rolki, enkoder TTC, rolka)
     → górna skorupa z płytką przycisków bocznych → płyta przycisków. Układ ścieżek i drobnych elementów poglądowy. */
  const pcbG = new THREE.Group(), battG = new THREE.Group(), guideG = new THREE.Group();
  guts.add(pcbG, battG, guideG);
  const PCB_Y = 0.36, PCB_T = 0.08;                    // płytka 0,8 mm na tulejach
  const box = (w, h, d, m, x, y, z, parent, r = 0) => { const g = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; };
  const cyl = (rt, h, m, x, y, z, parent, seg = 20) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rt, h, seg), m); o.position.set(x, y, z); parent.add(o); return o; };
  const screwAt = (x, y, z, parent) => { const h = cyl(0.11, 0.05, M.screw, x, y + 0.025, z, parent, 18); const slot = box(0.13, 0.012, 0.025, M.inner, x, y + 0.052, z, parent); slot.rotation.y = 0.6; return h; };
  // wstążka (FPC) wzdłuż krzywej: płaski pas o szerokości w
  const ribbon = (pts, w, mat, parent) => {
    const curve = new THREE.CatmullRomCurve3(pts), N = 40, pos = [], idx = [], side = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= N; i++) { const p = curve.getPoint(i / N); curve.getTangent(i / N, t); side.crossVectors(t, up); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize().multiplyScalar(w / 2); pos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z); }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); parent.add(m); return m;
  };

  /* --- dolna skorupa od środka: płaskie dno, żebra, tuleje, okrągłe wybrania, podkładka akumulatora --- */
  {
    const floorY = 0.2, pts = [];
    const dLo = 7, dHi = 122;
    for (let i = 0; i <= 60; i++) { const d = lerp(dLo, dHi, i / 60); pts.push(new THREE.Vector2(xb(sOf(d)) - 0.14, -zd(d))); }
    for (let i = 60; i >= 0; i--) { const d = lerp(dLo, dHi, i / 60); pts.push(new THREE.Vector2(-(xb(sOf(d)) - 0.14), -zd(d))); }
    const fl = new THREE.ShapeGeometry(new THREE.Shape(pts), 1); fl.rotateX(-Math.PI / 2); fl.translate(0, floorY, 0);
    mesh(fl, M.base, base);
    const ribM = M.plast;
    // żebra wzdłuż i w poprzek (jak w dnie na zdjęciu)
    for (const x of [-1.05, 1.05]) box(0.06, 0.18, 6.0, ribM, x, floorY + 0.09, zd(52), base);
    for (const d of [30, 44, 74, 86]) box(3.6, 0.14, 0.06, ribM, 0, floorY + 0.07, zd(d), base);
    // okrągłe wybrania (odciążenie) w dnie
    const holeG = new THREE.CircleGeometry(0.17, 18); holeG.rotateX(-Math.PI / 2);
    const holes = new THREE.InstancedMesh(holeG, M.inner, 40), dm = new THREE.Object3D(); let k = 0;
    for (const [d0, cols, rows] of [[24, 3, 2], [36, 3, 2], [106, 4, 2]]) for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) for (const sx of [-1, 1]) {
      dm.position.set(sx * (1.45 + j * 0.42), floorY + 0.004, zd(d0 + i * 0.42 * 10 / 4)); dm.updateMatrix(); holes.setMatrixAt(k++, dm.matrix); }
    holes.count = k; base.add(holes);
    // tuleje śrub płytki (5) i skorupy (2)
    root.userData.pcbScrews = [[-1.85, 18], [1.85, 18], [-0.55, 50], [-1.95, 84], [1.95, 84]];
    for (const [x, d] of root.userData.pcbScrews) { cyl(0.2, PCB_Y - floorY, M.plast, x, (PCB_Y + floorY) / 2, zd(d), base, 18); }
    for (const [x, d] of [[-1.6, 112], [1.6, 112]]) { cyl(0.22, 0.9, M.plast, x, floorY + 0.45, zd(d), base, 18); cyl(0.1, 0.02, M.inner, x, floorY + 0.91, zd(d), base, 12); }
    // podkładka pod akumulator
    box(3.2, 0.03, 1.8, new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.95 }), 0, floorY + 0.015, zd(100), base);
    // zatrzaski wzdłuż krawędzi
    for (const d of [20, 60, 95]) for (const sx of [-1, 1]) box(0.08, 0.35, 0.5, ribM, sx * (xb(sOf(d)) - 0.2), floorY + 0.17, zd(d), base);
  }

  /* --- płytka główna: rama z wycięciem na rolkę (d 14–92), tekstura: ścieżki, opisy, pola lutownicze --- */
  {
    const hwP = d => xb(sOf(d)) - 0.32;   // obrys wewnątrz skorupy
    const sh = new THREE.Shape(), L = [];
    // przód: poprzeczka z uszami na śruby, ramiona wokół wycięcia, korpus; tył ścięty przed akumulatorem
    const P2 = (x, d) => [x, -zd(d)];
    L.push(P2(-2.1, 15.5), P2(2.1, 15.5), P2(2.1, 20.5), P2(0.95, 21.5), P2(0.95, 37), P2(Math.min(2.3, hwP(40)), 38.5));
    for (let i = 0; i <= 12; i++) { const d = lerp(40, 86, i / 12); L.push(P2(Math.min(2.45, hwP(d)), d)); }
    L.push(P2(2.2, 89), P2(0.9, 90.5), P2(-0.9, 90.5), P2(-2.2, 89));
    for (let i = 12; i >= 0; i--) { const d = lerp(40, 86, i / 12); L.push(P2(-Math.min(2.45, hwP(d)), d)); }
    L.push(P2(-Math.min(2.3, hwP(40)), 38.5), P2(-0.95, 37), P2(-0.95, 21.5), P2(-2.1, 20.5));
    sh.moveTo(...L[0]); for (const p of L.slice(1)) sh.lineTo(...p); sh.closePath();
    // otwory: wycięcie przed sensorem (soczewka) i na śruby
    const lensH = new THREE.Path(); lensH.absarc(0, -sensorZ, 0.34, 0, Math.PI * 2, true); sh.holes.push(lensH);
    for (const [x, d] of root.userData.pcbScrews) { const h = new THREE.Path(); h.absarc(x, -zd(d), 0.09, 0, Math.PI * 2, true); sh.holes.push(h); }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: PCB_T, bevelEnabled: false, curveSegments: 16 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, PCB_Y, 0);
    // UV z rzutu z góry (x, z) → tekstura płytki
    geo.computeBoundingBox(); const bb = geo.boundingBox, uv = geo.attributes.uv, ps = geo.attributes.position;
    for (let i = 0; i < ps.count; i++) uv.setXY(i, (bb.max.x - ps.getX(i)) / (bb.max.x - bb.min.x), (ps.getZ(i) - bb.min.z) / (bb.max.z - bb.min.z));   // u odwrócone: z góry napisy czytelne
    const TK = opts.lite ? 1 : 2, TW = 512 * TK, TH = 1024 * TK, c = document.createElement('canvas'); c.width = TW; c.height = TH; const g2 = c.getContext('2d');
    const X = x => (bb.max.x - x) / (bb.max.x - bb.min.x) * TW, Z = z => TH - (z - bb.min.z) / (bb.max.z - bb.min.z) * TH;
    g2.fillStyle = '#0d0f0e'; g2.fillRect(0, 0, TW, TH);
    let rs = 11; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
    g2.strokeStyle = '#1b2120'; g2.lineWidth = 3 * TK;   // ścieżki (Manhattan)
    for (let i = 0; i < 70; i++) { let x = rnd() * TW, y = rnd() * TH; g2.beginPath(); g2.moveTo(x, y); for (let k = 0; k < 4; k++) { if (k % 2) y += (rnd() - 0.5) * 260 * TK; else x += (rnd() - 0.5) * 200 * TK; g2.lineTo(x, y); } g2.stroke(); }
    g2.fillStyle = '#9c7f3c'; for (let i = 0; i < 90; i++) { const x = rnd() * TW, y = rnd() * TH; g2.fillRect(x, y, 3 * TK, 2 * TK); }   // pola lutownicze
    g2.fillStyle = '#d9d9d2'; g2.strokeStyle = '#d9d9d2'; g2.lineWidth = 1.5 * TK; g2.font = (600) + ' ' + (18 * TK) + 'px "JetBrains Mono", monospace';
    g2.save(); g2.translate(X(-1.6), Z(zd(80))); g2.rotate(-Math.PI / 2); g2.fillText('A7V2_MAIN  V1.1   H=0.8MM', 0, 0); g2.restore();
    for (let i = 0; i < 30; i++) { const x = rnd() * TW, y = rnd() * TH; g2.strokeRect(x, y, (14 + rnd() * 18) * TK, (8 + rnd() * 10) * TK); }
    g2.strokeStyle = '#b8963f'; g2.lineWidth = 4 * TK; g2.beginPath(); for (let i = 0; i < L.length; i++) { const [x, zz] = L[i]; const px = X(x * 0.96), py = Z(-zz); i ? g2.lineTo(px, py) : g2.moveTo(px, py); } g2.closePath(); g2.stroke();   // złota krawędź (antena/masa)
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const pcbMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0, envMapIntensity: 0.35 });   // matowa soldermaska: nie odbija jasnego studia
    const pcb = new THREE.Mesh(geo, pcbMat); pcbG.add(pcb);
    const top = PCB_Y + PCB_T;
    // sensor PAW3395 w gnieździe z metalowym klipsem, soczewka pod płytką
    box(1.05, 0.22, 1.25, M.chip, 0, top + 0.11, sensorZ, pcbG, 0.03);
    const clipM = new THREE.MeshStandardMaterial({ color: 0x5b5e63, roughness: 0.55, metalness: 0.7, envMapIntensity: 0.5 });   // satynowy klips (bez lustrzanego odbicia okna)
    box(0.9, 0.02, 1.32, clipM, 0, top + 0.23, sensorZ, pcbG);
    for (let i = 0; i < 8; i++) box(0.05, 0.03, 0.12, M.gold, -0.42 + i * 0.12, top + 0.015, sensorZ + 0.72, pcbG);
    { const l = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.16, 0.75, 2, 0.05), M.lens); l.position.set(0, PCB_Y - 0.08, sensorZ); pcbG.add(l); }
    // MCU Realtek (QFN) + kwarc + drobne elementy
    box(0.62, 0.08, 0.62, M.chip, -1.0, top + 0.04, zd(50), pcbG);
    box(0.32, 0.07, 0.2, clipM, -0.35, top + 0.035, zd(47), pcbG);
    box(0.5, 0.1, 0.4, M.chip, 1.15, top + 0.05, zd(64), pcbG);      // ładowarka / regulator
    { const gq = new THREE.BoxGeometry(0.1, 0.045, 0.06), n = 60, im = new THREE.InstancedMesh(gq, new THREE.MeshStandardMaterial({ color: 0x3b342b, roughness: 0.6 }), n), dm = new THREE.Object3D(); let k = 0;
      for (let i = 0; i < n; i++) { const d = 40 + ((i * 61) % 100) / 100 * 46, x = (((i * 37) % 100) / 100 - 0.5) * 3.8;
        if (Math.abs(x) > hwP(d) - 0.15 || (Math.abs(x) < 0.7 && Math.abs(zd(d) - sensorZ) < 0.8)) continue;
        dm.position.set(x, top + 0.022, zd(d)); dm.rotation.y = (i % 2) * Math.PI / 2; dm.updateMatrix(); im.setMatrixAt(k++, dm.matrix); }
      im.count = k; pcbG.add(im); }
    // złącza: FPC do płytki przycisków (−X), FPC do przycisków bocznych (+X), JST akumulatora
    box(0.85, 0.12, 0.3, new THREE.MeshStandardMaterial({ color: 0x2a5fb8, roughness: 0.5 }), -1.35, top + 0.06, zd(70), pcbG);
    box(0.7, 0.12, 0.28, new THREE.MeshStandardMaterial({ color: 0x2a5fb8, roughness: 0.5 }), 1.6, top + 0.06, zd(50), pcbG);
    box(0.45, 0.22, 0.3, M.swTop, 1.3, top + 0.11, zd(84), pcbG);
    const led = box(0.14, 0.05, 0.1, M.led, 1.8, top + 0.025, zd(40), pcbG);
    // świecące ścieżki (animowane w rozdziale „Wnętrze”): z MCU do sensora, złączy i anteny
    const mcu = new THREE.Vector3(-1.0, top + 0.004, zd(50));
    const ends = [[0, sensorZ - 0.62], [0, sensorZ + 0.62], [-1.35, zd(70)], [1.6, zd(50)], [1.15, zd(64)], [1.3, zd(84)], [-1.6, zd(42)], [-2.0, zd(60)], [0.6, zd(42)], [-0.3, zd(80)]];
    ends.forEach(([ex, ez], i) => {
      const tm = new THREE.MeshStandardMaterial({ color: 0x8a7a45, roughness: 0.35, metalness: 0.6, emissive: 0x2fd496, emissiveIntensity: 0 }); traces.push(tm);
      const off = (i % 5 - 2) * 0.05, a = new THREE.Vector3(mcu.x + off, mcu.y, mcu.z + off), mid = new THREE.Vector3(ex, mcu.y, a.z);
      for (const [p, q] of [[a, mid], [mid, new THREE.Vector3(ex, mcu.y, ez)]]) { const len = p.distanceTo(q); if (len < 0.02) continue;
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.008, len), tm); t.position.copy(p).add(q).multiplyScalar(0.5); t.lookAt(q.x, t.position.y, q.z); pcbG.add(t); }
    });
    for (const [x, d] of root.userData.pcbScrews) screwAt(x, top, zd(d), pcbG);
    // taśma FPC w górę do płytki przycisków (koniec przy wsporniku)
    ribbon([new THREE.Vector3(-1.35, top + 0.12, zd(70)), new THREE.Vector3(-1.4, top + 0.5, zd(66)), new THREE.Vector3(-1.3, top + 0.75, zd(56)), new THREE.Vector3(-1.2, top + 0.8, zd(46))], 0.7, M.fpc, pcbG);
  }

  /* --- akumulator 500 mAh (822035: 35 × 20 × 8,2 mm): srebrna saszetka, żółta taśma, przewody do JST --- */
  {
    const y = 0.23 + 0.41;
    box(3.5, 0.82, 2.0, M.batt, 0, y, zd(100), battG, 0.12);
    box(0.5, 0.84, 2.04, M.tape, -1.62, y, zd(100), battG, 0.05);
    const lab = box(1.6, 0.005, 1.2, new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.6 }), 0.5, y + 0.413, zd(100), battG);
    for (const [col, dx] of [[0xd8262e, -0.12], [0x161616, 0], [0xe8d23a, 0.12]]) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.75, y + 0.2, zd(92) + dx), new THREE.Vector3(-0.4, y + 0.5, zd(88) + dx), new THREE.Vector3(0.8, y + 0.1, zd(85) + dx), new THREE.Vector3(1.3, PCB_Y + 0.3, zd(84) + dx)]);
      battG.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.035, 6), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })));
    }
  }

  /* --- mechanizm przycisków (warstwa nad płytką): wspornik, płytka przycisków, 2× Omron, przycisk rolki, enkoder TTC, słupek osi --- */
  {
    const BY = 0.78, BT = 0.2, PY = BY + BT, top = PY + 0.07;
    // czarny wspornik: rama z wycięciem na rolkę i uszami na śruby
    const sh = new THREE.Shape(), P2 = (x, d) => [x, -zd(d)];
    const L = [P2(-2.25, 9), P2(2.25, 9), P2(2.4, 14), P2(2.3, 44), P2(1.2, 47), P2(-1.2, 47), P2(-2.3, 44), P2(-2.4, 14)];
    sh.moveTo(...L[0]); for (const p of L.slice(1)) sh.lineTo(...p); sh.closePath();
    const slot = new THREE.Path(); slot.moveTo(-0.55, -zd(13)); slot.lineTo(-0.55, -zd(36)); slot.lineTo(0.55, -zd(36)); slot.lineTo(0.55, -zd(13)); slot.closePath(); sh.holes.push(slot);
    const bg = new THREE.ExtrudeGeometry(sh, { depth: BT, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }); bg.rotateX(-Math.PI / 2); bg.translate(0, BY, 0);
    mesh(bg, M.plast, mechDet);
    for (const [x, d] of [[-2.15, 11], [2.15, 11], [0, 45.5]]) { cyl(0.2, 0.5, M.plast, x, BY + 0.25, zd(d), mechDet, 16); screwAt(x, BY + 0.5, zd(d), mechDet); }
    // płytka przycisków
    const psh = new THREE.Shape(); const PL = [P2(-2.0, 15), P2(2.0, 15), P2(2.0, 40), P2(-2.0, 40)];
    psh.moveTo(...PL[0]); for (const p of PL.slice(1)) psh.lineTo(...p); psh.closePath();
    const ps = new THREE.Path(); ps.moveTo(-0.5, -zd(16)); ps.lineTo(-0.5, -zd(33)); ps.lineTo(0.5, -zd(33)); ps.lineTo(0.5, -zd(16)); ps.closePath(); psh.holes.push(ps);
    const pg = new THREE.ExtrudeGeometry(psh, { depth: 0.07, bevelEnabled: false }); pg.rotateX(-Math.PI / 2); pg.translate(0, PY, 0);
    mesh(pg, M.pcb, mechDet);
    // Omron D2FC-F-7N: 12,8 × 5,8 × 6,5 mm, czarna obudowa, jasny popychacz
    root.userData.omron = [];
    for (const x of [-1.55, 1.55]) {
      box(0.58, 0.65, 1.28, M.sw, x, top + 0.325, zd(27), mechDet, 0.03);
      box(0.2, 0.1, 0.24, M.swTop, x, top + 0.7, zd(27) + 0.3, mechDet);
      box(0.6, 0.012, 0.5, M.swTop, x, top + 0.656, zd(27) - 0.2, mechDet);   // nadruk OMRON (jasny pas)
      root.userData.omron.push([x, top + 0.75, zd(27)]);
    }
    // przycisk rolki (Huano, biały popychacz) pod rolką
    box(0.6, 0.35, 0.6, M.sw, 0, top + 0.175, zd(W.dC) + 0.45, mechDet, 0.02); cyl(0.08, 0.1, M.hub, 0, top + 0.4, zd(W.dC) + 0.45, mechDet, 12);
    // enkoder TTC (niebieski, wys. 9 mm) po stronie +X, słupek osi po −X
    const ex = cm(W.w) / 2 + 0.3;
    box(0.42, 0.95, 1.15, M.enc, ex, top + 0.475, zd(W.dC), mechDet, 0.04);
    cyl(0.16, 0.06, M.tape, ex + 0.22, cm(W.y), zd(W.dC), mechDet).rotation.z = Math.PI / 2;
    box(0.3, cm(W.y) - top + 0.15, 0.5, M.plast, -ex, (cm(W.y) + top) / 2, zd(W.dC), mechDet, 0.04);
  }

  /* --- płytka przycisków bocznych na wewnętrznej ścianie (+X), jedzie z górną skorupą --- */
  {
    const sideP = new THREE.Group(); shell.add(sideP);
    const dA = 40, dB = 79, yC = 1.95, xIn = d => xb(sOf(d)) - 0.24;
    const pts = []; for (let i = 0; i <= 8; i++) { const d = lerp(dA, dB, i / 8); pts.push(new THREE.Vector3(xIn(d), yC, zd(d))); }
    for (let i = 0; i < 8; i++) { const a = pts[i], b = pts[i + 1], len = a.distanceTo(b); const seg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.75, len + 0.01), M.pcb); seg.position.copy(a).add(b).multiplyScalar(0.5); seg.lookAt(b.x, seg.position.y, b.z); sideP.add(seg); }
    for (const sb of S.side) { const p = new THREE.Vector3(xIn(sb.d) - 0.12, yC + 0.05, zd(sb.d)); box(0.18, 0.32, 0.36, M.sw, p.x, p.y, p.z, sideP); box(0.06, 0.12, 0.14, M.hub, p.x + 0.12, p.y, p.z, sideP); }
    sideP.visible = false; root.userData.sideP = sideP;
  }

  /* --- linie montażowe (przerywane, zielone): przez śruby płytki od dna do skorupy --- */
  {
    const lm = new THREE.LineDashedMaterial({ color: 0x1fa874, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0, depthWrite: false });
    root.userData.guides = [];
    for (const [x, d] of [...root.userData.pcbScrews.filter((_, i) => i !== 2), [0, 45.5]]) {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 0.3, zd(d)), new THREE.Vector3(x, 1, zd(d))]);
      const l = new THREE.Line(g, lm); l.frustumCulled = false; guideG.add(l); root.userData.guides.push(l);
    }
    root.userData.guideMat = lm;
  }
  guts.visible = false; mechDet.visible = false;

  root.traverse(o => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  // drobiny do intro: punkty z powierzchni korpusu i przycisków, każda leci z losowego miejsca w chmurze
  const motes = (() => {
    const srcs = [geoBody, geoBtnL, geoBtnR], pts = [], R = (seed => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646)(3);
    const NM = opts.lite ? 900 : 2200;
    for (let i = 0; i < NM; i++) { const g = srcs[i % 3].attributes.position, j = Math.floor(R() * g.count); pts.push(g.getX(j), g.getY(j), g.getZ(j)); }
    const start = new Float32Array(NM * 3), seed = new Float32Array(NM);
    for (let i = 0; i < NM; i++) { const th = R() * Math.PI * 2, ph = Math.acos(2 * R() - 1), r = 14 + R() * 22; start.set([Math.sin(ph) * Math.cos(th) * r, Math.abs(Math.cos(ph)) * r * 0.7 + 2, Math.sin(ph) * Math.sin(th) * r], i * 3); seed[i] = R(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); geo.setAttribute('start', new THREE.BufferAttribute(start, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      uniforms: { uK: { value: 0 }, uFade: { value: 0 }, uCol: { value: new THREE.Color(0x1fa874) } },
      vertexShader: `attribute vec3 start; attribute float seed; uniform float uK; varying float vA;
        void main(){ float k = clamp((uK - seed * 0.45) / 0.55, 0.0, 1.0); k = 1.0 - pow(1.0 - k, 3.0);
          vec3 p = mix(start, position, k) + vec3(0.0, sin(k * 3.14159) * 3.0 * (seed - 0.5), 0.0);
          vA = 0.35 + 0.65 * k; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (1.5 + seed * 1.5) * (60.0 / -mv.z); }`,
      fragmentShader: `uniform float uFade; uniform vec3 uCol; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(uCol, vA * uFade * smoothstep(0.5, 0.15, r)); }` });
    const pts3 = new THREE.Points(geo, mat); pts3.frustumCulled = false; root.add(pts3); return pts3;
  })();

  /* ---------- sterowanie ---------- */
  let explode = 0;
  return {
    root, M, shell, btns, base, guts, P, normalAt, zOf, sOf, zd,
    setExplode(f, t = 0) {
      f = clamp(f); explode = f;
      // po kolei: najpierw wnętrze, potem skorupa (z lekkim przechyłem), na końcu przyciski
      const st = (a, b) => { const t = clamp((f - a) / (b - a)); return t * t * (3 - 2 * t); };
      // czysty pionowy stos jak na rysunku złożeniowym: od góry odjeżdżają przyciski, skorupa, mechanizm, akumulator, płytka
      const ep = st(0.3, 0.95), eba = st(0.22, 0.85), em = st(0.12, 0.75), esh = st(0, 0.62), ebt = st(0.25, 0.85);
      // „oddychanie”: rozłożone warstwy lekko unoszą się w powietrzu, każda we własnym rytmie
      const fl = (ph, a = 0.07) => Math.sin(t * 0.9 + ph) * a * f;
      pcbG.position.y = ep * 1.55 + fl(0.0); battG.position.y = eba * 2.6 + fl(1.3, 0.09); mech.position.y = em * 3.7 + fl(2.4);
      shell.position.y = esh * 6.9 + fl(3.6, 0.09); shell.rotation.x = 0; btns.position.y = ebt * 1.9 + fl(4.7, 0.05);
      const on = f > 0.01; guts.visible = on; mechDet.visible = on; root.userData.sideP.visible = on;
      // linie montażowe: od dna do spodu górnej skorupy
      const ga = st(0.55, 1); root.userData.guideMat.opacity = 0.55 * ga; const yTop = shell.position.y + 0.6;
      for (const l of root.userData.guides) { const p = l.geometry.attributes.position; p.setY(1, Math.max(0.31, yTop)); p.needsUpdate = true; l.computeLineDistances(); }
    },
    setGlow(v) { M.lens.emissiveIntensity = v; },
    // dno szczelin w kolorze skorupy, przyciemnione (na białej myszy szwy to szare linie, nie czarne rowy)
    setColor(hex, { rough } = {}) { M.shell.color.set(hex); M.inner.color.set(hex).multiplyScalar(0.45); if (rough != null) M.shell.roughness = rough; },
    wipe, traces, ledMat: M.led,
    // intro: k 0..1 (drobiny zlatują się), reveal = wysokość „druku” w cm (99 = całość)
    setIntro(k, reveal, fade) { motes.material.uniforms.uK.value = k; motes.material.uniforms.uFade.value = fade; motes.visible = fade > 0.001; wipe.uReveal.value = reveal; },
    spin(a) { root.userData.wheel.rotation.x = a; },
    // gripy: k 0..1 — naklejki po kolei „przylatują” wzdłuż normalnej i przyklejają się do skorupy
    setGrips(k) { grips.forEach((g, i) => { const t = clamp((k - [0, 0.18, 0.06, 0.24, 0.12, 0.3][i]) / 0.62), e = 1 - Math.pow(1 - t, 3); g.m.visible = t > 0.002; g.m.position.copy(g.out).multiplyScalar((1 - e) * 1.6); g.m.scale.setScalar(1 + (1 - e) * 0.06); }); },
    click(f) { btnL.position.y = -0.035 * f; },
  };
}
