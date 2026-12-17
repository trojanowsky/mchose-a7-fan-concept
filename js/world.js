// Kinowy showroom myszki: ciemne studio, snop złotego światła przez okno (gobo), kurz w promieniu, ziarno filmowe.
// Jednostki: cm. Kamera i poza myszki (uniesienie, obrót, rozłożenie) sterowane postępem przewijania (KEYS).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildMouse } from './mouse.js?v=59';

const V = window.SITE_V || 1;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/* ---------- Konfiguracja ---------- */
export const SITE = {
  hdri: 'assets/hdri/brown_photostudio_04_2k.hdr',     // pokój: jasne studio z oknem (Poly Haven, CC0)
  hdriLo: 'assets/hdri/brown_photostudio_04_1k.hdr',   // telefony
  roomRot: 1.25, envI: 0.8, exposure: 0.86, roomDim: matchMedia('(max-width: 820px)').matches ? 0.8 : 0.74,
  sunColor: 0xfff4e6, sunI: 2.6, sunDir: [0.97, 0.45, 0.25],   // dzienne słońce z okna studia (u ≈ 0.54 w panoramie)
};
export const COLORWAYS = [
  { id: 'black', name: 'Czarny', name_en: 'Black', hex: '#141518', rough: 0.5 },
  { id: 'white', name: 'Biały', name_en: 'White', hex: '#eceeea', rough: 0.46 },
  { id: 'red', name: 'Różowoczerwony', name_en: 'Rose Red', hex: '#a3263f', rough: 0.48 },
];

// Trasa kamery. pos/tgt w cm, fov (stopnie, dłuższa ogniskowa = mniejsze fov), o = poza myszki:
// y = uniesienie, rx/ry/rz = obrót (rad), ex = rozłożenie 0..1, glow = sensor
export const KEYS = [
  { id: 'start', S: 18,     pos: [-44, 5, 56],    tgt: [4, 1.0, 0],    fov: 28, o: { y: 0, ry: 0.35, spin: 1 } },
  { id: 'forma', S: 14.5,     pos: [-45, 15.5, -9], tgt: [0, 2.2, 0.4],  fov: 25, o: { y: 0, ry: 3.75, fl: 0.45 } },   // 3/4 od przodu, lekko z góry: proporcje jak na zdjęciach produktowych
  { id: 'przyciski', S: 9, pos: [-10, 17, 29],   tgt: [0, 2.8, 3.3],  fov: 24, o: { y: 0, ry: 6.283 } },
  { id: 'wnetrze', S: 14.5,   pos: [30, 25, 30],    tgt: [0, 6.0, 0],    fov: 26, o: { y: 0, ry: 5.78, ex: 1, fl: 0.7, spin: 0.3 } },
  { id: 'sensor', S: 13,    pos: [13, 7.5, 50],   tgt: [0, 9.4, 0],    fov: 25, o: { y: 7.5, rx: -1.25, ry: 6.38, rz: 0.12, glow: 1, fl: 1 } },
  { id: 'lacznosc', S: 30,  pos: [-30, 40, -30],  tgt: [0, 1, 0],      fov: 30, o: { y: 0, ry: 7.18, spin: 0.4 } },
  { id: 'kolory', S: 14,    pos: [38, 12.5, -33], tgt: [0, 2.2, 0],    fov: 26, o: { y: 0, ry: 8.88, spin: 1, grip: 1 } },
  { id: 'kontakt', S: 34,   pos: [-8, 70, 46],    tgt: [7, 0, -4],     fov: 30, o: { y: 0, ry: 6.68, spin: 1, grip: 1 } },
];
export const KEY_INDEX = Object.fromEntries(KEYS.map((k, i) => [k.id, i]).filter(([id]) => id));

// Callouty: linie wychodzące z myszy do kart z parametrami (key = indeks KEYS). Pozycje kotwic w układzie myszy (cm),
// space: 'w' = w świecie. pos = położenie karty jako ułamek ekranu (desktop), m = na telefonie (brak = ukryta).
// type 'dim' = linia wymiarowa między a i b (off = odsunięcie w px).
export const HOTSPOTS = [];
// tryb przybliżenia (rozdział „Wnętrze”): części do obejrzenia z bliska; at = punkt w układzie myszy (po rozłożeniu), dist = odległość kamery (cm)
export const INSPECT = [
  { id: 'i-sens', at: [0, 2.2, 0.54], dist: 14.9, pitch: 0.55, label: 'Moduł sensora', value: 'PixArt PAW3395', text: 'Do 26 000 DPI i 650 IPS. Sensor siedzi pośrodku płytki głównej, a jego soczewka patrzy przez otwór w dnie.' },
  { id: 'i-chip', at: [-1.0, 2.05, 1.29], dist: 12.9, pitch: 0.7, label: 'Układ', value: 'Realtek', text: 'Mikrokontroler z radiem obsługuje sensor, przyciski oraz tryby 2,4 GHz i Bluetooth.' },
  { id: 'i-pcb', at: [0, 1.95, 0.9], dist: 25.3, pitch: 0.75, label: 'Płytka główna', value: '0,8 mm · 5 śrub', text: 'Cienka płytka w kształcie ramy z wycięciem na rolkę. Taśmy łączą ją z płytką przycisków i z przyciskami bocznymi.' },
  { id: 'i-batt', at: [0, 3.3, -3.71], dist: 18.4, pitch: 0.45, label: 'Akumulator', value: '500 mAh', text: 'Przyklejony na podkładce z tyłu dolnej skorupy. Producent podaje do 130 godzin pracy.' },
  { id: 'i-sw', at: [1.55, 5.15, 3.58], dist: 14.3, pitch: 0.5, label: 'Przełączniki', value: 'Omron D2FC-F-7N', text: 'Deklarowane 100 mln kliknięć. Siedzą na osobnej płytce, przykręconej przez plastikowy wspornik do górnej skorupy.' },
  { id: 'i-enc', at: [0.45, 5.55, 3.88], dist: 14.7, pitch: 0.35, label: 'Rolka i enkoder', value: 'TTC Gold', text: 'Niebieski enkoder TTC obok białej piasty z czterema szprychami; pod rolką osobny przełącznik środkowego kliknięcia.' },
  { id: 'i-base', at: [0, 0.4, 0.2], dist: 34.5, pitch: 0.85, label: 'Dolna skorupa', value: 'lita, bez otworów', text: 'Od środka żebra usztywniające, tuleje śrub i zatrzaski. Śruby obudowy schowano pod ślizgaczami.' },
];
export const CALLOUTS = [
  { id: 'f-len', key: 1, type: 'dim', a: [4.3, -0.5, -6.29], b: [4.3, -0.5, 6.29], off: 0, label: '125,8 mm' },
  { id: 'f-hgt', key: 1, at: [0, 3.7, -2.6], pos: [0.44, 0.8], label: 'Wysokość', num: 39.8, unit: 'mm', open: 'tpl-forma' },
  { id: 'f-wgt', key: 1, at: [0, 3.98, -0.3], pos: [0.66, 0.2], m: [0.5, 0.17], label: 'Waga', num: 59, unit: 'g', open: 'tpl-forma' },
  { id: 'f-side', key: 1, at: [3.1, 2.05, 1.55], pos: [0.86, 0.72], label: 'Przyciski boczne', value: '2 · lewa strona', open: 'tpl-przyciski' },
  { id: 'f-coat', key: 1, at: [3.0, 2.4, -4.2], pos: [0.9, 0.3], label: 'Powłoka', value: 'Super Glide', open: 'tpl-forma' },
  { id: 'b-wheel', key: 2, at: [0, 3.35, 3.9], pos: [0.88, 0.24], m: [0.62, 0.16], label: 'Enkoder TTC Gold', num: 24, unit: 'kroki', open: 'tpl-przyciski' },
  { id: 'b-omron', key: 2, at: [1.7, 2.85, 4.6], pos: [0.86, 0.74], label: 'Omron D2FC-F-7N', num: 100, unit: 'mln kliknięć', open: 'tpl-przyciski' },
  { id: 'b-count', key: 2, at: [-1.7, 2.85, 4.4], pos: [0.5, 0.2], label: 'Przyciski', num: 6, unit: '', open: 'tpl-przyciski' },
  { id: 'i-batt', key: 3, at: [0.6, 3.66, -3.71], pos: [0.9, 0.3], m: [0.62, 0.15], label: 'Akumulator', num: 500, unit: 'mAh', open: 'tpl-lacznosc' },
  { id: 'i-chip', key: 3, at: [-1.0, 2.08, 1.29], pos: [0.9, 0.66], label: 'Układ', value: 'Realtek', open: 'tpl-spec' },
  { id: 'i-sens', key: 3, at: [0, 2.25, 0.54], pos: [0.43, 0.25], label: 'Moduł sensora', value: 'PAW3395', open: 'tpl-sensor' },
  { id: 'i-sw', key: 3, at: [1.55, 5.5, 3.58], pos: [0.5, 0.84], label: 'Przełączniki', value: 'Omron', open: 'tpl-przyciski' },
  { id: 'i-enc', key: 3, at: [0.69, 5.72, 3.88], pos: [0.6, 0.1], label: 'Enkoder', value: 'TTC Gold', open: 'tpl-przyciski' },
  { id: 's-dpi', key: 4, at: [0, 0, 0.54], pos: [0.88, 0.42], m: [0.62, 0.16], label: 'PixArt PAW3395', num: 26000, unit: 'DPI', open: 'tpl-sensor' },
  { id: 's-feet', key: 4, at: [0, 0, 3.3], pos: [0.56, 0.18], label: 'Ślizgacze', value: '100% PTFE', open: 'tpl-spec' },
  { id: 's-ips', key: 4, at: [1.25, 0, 0.54], pos: [0.88, 0.76], label: 'Szybkość śledzenia', num: 650, unit: 'IPS', open: 'tpl-sensor' },
  { id: 's-g', key: 4, at: [-1.25, 0, 1.4], pos: [0.52, 0.82], label: 'Przyspieszenie', num: 50, unit: 'G', open: 'tpl-sensor' },
  { id: 'c-wire', key: 5, at: [0, 0.7, 5.6], pos: [0.6, 0.18], m: [0.55, 0.15], label: 'Przewodowo · USB-C', num: 8000, unit: 'Hz', open: 'tpl-spec' },
  { id: 'c-24', key: 5, space: 'w', at: [-10.2, 0.9, 9.4], pos: [0.54, 0.82], label: '2,4 GHz · w zestawie', num: 1000, unit: 'Hz', open: 'tpl-spec' },
  { id: 'c-bt', key: 5, at: [0, 3.98, -1.5], pos: [0.9, 0.36], label: 'Tryby', value: '2,4G · BT · USB-C', open: 'tpl-spec' },
  { id: 'k-coat', key: 6, at: [0, 3.98, -0.3], pos: [0.84, 0.24], m: [0.6, 0.15], label: 'Powłoka', value: 'Super Glide · mat', open: 'tpl-forma' },
  { id: 'k-grip', key: 6, at: [-3.12, 1.25, -1.3], pos: [0.6, 0.86], label: 'W zestawie', value: 'Gripy · 6 naklejek', open: 'tpl-forma' },
  { id: 'k-shell', key: 6, at: [-3.0, 1.8, -3.5], pos: [0.86, 0.78], label: 'Skorupa', value: 'Lita, bez otworów', open: 'tpl-forma' },
  { id: 'e-w', key: 7, at: [0, 3.98, -0.3], pos: [0.76, 0.2], label: 'Waga', num: 59, unit: 'g', open: 'tpl-spec' },
  { id: 'e-dpi', key: 7, at: [0, 2.0, 1.5], pos: [0.79, 0.4], label: 'Sensor', num: 26000, unit: 'DPI', open: 'tpl-spec' },
  { id: 'e-hz', key: 7, at: [0, 0.7, 5.6], pos: [0.77, 0.66], label: 'Raportowanie', num: 8000, unit: 'Hz', open: 'tpl-spec' },
  { id: 'e-bat', key: 7, at: [0, 2.0, -4.5], pos: [0.74, 0.86], label: 'Akumulator', num: 130, unit: 'h', open: 'tpl-spec' },
];

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const loadScreenFonts = () => Promise.resolve();

export async function createWorld(canvas, { mobile = false, onHotspots, onState } = {}) {
  /* --------- Poziomy jakości --------- */
  const q = new URLSearchParams(location.search).get('quality');
  const isSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
  const lowEnd = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  const lite = q === 'high' ? false : (mobile || lowEnd || q === 'low');
  const saver = q === 'high' ? false : (lite || isSafari || q === 'saver');
  window.SITE_QUALITY = lite ? 'lite' : saver ? 'saver' : 'full';

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1.5 : 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = SITE.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 2000);
  window.SITE_DEBUG = { renderer, scene, camera, THREE };
  const stage = new THREE.Group(); scene.add(stage);

  /* --------- Otoczenie (odbicia): tymczasowo RoomEnvironment, potem HDRI pokoju --------- */
  const asset = p => new URL('../' + p, import.meta.url).href;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;

  /* --------- Tekstury (jedna kopia w pamięci karty) --------- */
  const TL = new THREE.TextureLoader(), TB = new URL('../assets/textures/', import.meta.url);
  { const cache = new Map(), raw = TL.loadAsync.bind(TL);
    TL.loadAsync = (url, onP) => { if (!cache.has(url)) cache.set(url, raw(url, onP)); return cache.get(url).then(t => { const c = t.clone(); c.needsUpdate = true; return c; }); }; }
  const pbrTex = (mats, slug, { rx = 1, ry = 1, color = null, rough = null, normal = 1, maps = saver ? ['diff'] : ['diff', 'nor_gl', 'rough'] } = {}) => {
    const ld = (suf, srgb) => TL.loadAsync(new URL(`${slug}/${slug}_${suf}.jpg`, TB).href).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
    return Promise.all(maps.map(m => ld(m, m === 'diff'))).then(([map, nor, rgh]) => {
      for (const m of [].concat(mats)) {
        if (map) m.map = map; if (nor) { m.normalMap = nor; m.normalScale.set(normal, normal); } if (rgh) m.roughnessMap = rgh;
        if (color !== null) m.color.set(color); if (rough !== null) m.roughness = rough; m.needsUpdate = true;
      }
    }, () => console.warn('brak tekstury (zostaje kolor):', slug));
  };

  /* --------- Pokój: prawdziwe wnętrze (HDRI loftu w złotej godzinie) rzutowane na podłogę --------- */
  const FLOOR = -92;                 // podłoga (cm); górna płaszczyzna cokołu = 0
  const ROOM = { h: 150, r: 1100, rot: SITE.roomRot };
  scene.background = new THREE.Color(0xeef2ee); scene.fog = null;
  scene.environmentRotation.set(0, ROOM.rot, 0);
  let sky = null;
  const roomReady = new RGBELoader().loadAsync(asset(lite ? SITE.hdriLo : SITE.hdri)).then(h => {
    scene.environment = pmrem.fromEquirectangular(h).texture; scene.environmentIntensity = SITE.envI;
    h.mapping = THREE.EquirectangularReflectionMapping; h.colorSpace = THREE.LinearSRGBColorSpace;
    sky = new GroundedSkybox(h, ROOM.h, ROOM.r, lite ? 64 : 128);
    sky.position.y = FLOOR + ROOM.h; sky.rotation.y = ROOM.rot; sky.material.depthWrite = false; sky.renderOrder = -1;
    sky.material.color.setScalar(SITE.roomDim);   // pokój lekko przygaszony: produkt ma być najjaśniejszy i najostrzejszy
    stage.add(sky);
  }, () => {});

  /* --------- Cokół z marmuru + lewitacyjny talerz ze szczotkowanego metalu --------- */
  const M = {
    marble: new THREE.MeshPhysicalMaterial({ color: 0xefe6da, roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.25 }),
    plinthFoot: new THREE.MeshStandardMaterial({ color: 0x15110e, roughness: 0.6 }),
    metal: new THREE.MeshPhysicalMaterial({ color: 0xdfe3e1, metalness: 1, roughness: 0.3, clearcoat: 0.2 }),   // jasne, szczotkowane aluminium
    glass: new THREE.MeshPhysicalMaterial({ color: 0xf6f8f6, metalness: 0, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.4, reflectivity: 0.45 }),   // satynowe szkło: miękki odblask zamiast „płomienia”
    ring: new THREE.MeshStandardMaterial({ color: 0x2fc48a, emissive: 0x5cf0b4, emissiveIntensity: 22 }),
  };
  // kamień: gładki, matowy, z delikatnym ziarnem (proceduralnie — bez fug)
  { const grain = canvasTex(512, 512, (g, w, h) => { const R = rng(9); g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const v = 120 + R() * 70 | 0; g.fillStyle = `rgba(${v},${v},${v},0.35)`; g.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); } });
    grain.colorSpace = THREE.NoColorSpace; grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(2, 6);
    M.marble.roughnessMap = grain; M.marble.roughness = 0.62; M.marble.clearcoat = 0.08; M.marble.color.set(0xf1f3ef); }
  // szczotkowanie promieniowe talerza (normal + roughness z canvasu)
  const brushed = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#8080ff'; g.fillRect(0, 0, w, h);
    const R = rng(5);
    for (let i = 0; i < 900; i++) { const r = R() * w * 0.5, a0 = R() * Math.PI * 2, len = 0.3 + R() * 1.2; g.strokeStyle = `rgba(${R() > 0.5 ? 150 : 110},128,255,${0.08 + R() * 0.12})`; g.lineWidth = 1; g.beginPath(); g.arc(w / 2, h / 2, r, a0, a0 + len); g.stroke(); }
  });
  brushed.colorSpace = THREE.NoColorSpace; M.metal.normalMap = brushed; M.metal.normalScale.set(0.35, 0.35);
  const PL = { w: 28, h: -FLOOR, foot: 4 };
  const DISC = { r: 8.6, h: 1.4 };
  const TOP = DISC.h + 0.02;          // wierzch talerza
  const HOVER = 4.6;                  // wysokość lewitacji nad talerzem (cm)
  {
    const body = new THREE.Mesh(new RoundedBoxGeometry(PL.w, PL.h - PL.foot, PL.w, 6, 0.9), M.marble);
    body.position.y = -(PL.h - PL.foot) / 2; body.castShadow = body.receiveShadow = true; stage.add(body);
    const foot = new THREE.Mesh(new RoundedBoxGeometry(PL.w - 2, PL.foot, PL.w - 2, 2, 0.3), M.plinthFoot);
    foot.position.y = FLOOR + PL.foot / 2; foot.receiveShadow = true; stage.add(foot);
    // talerz: metalowy walec z fazą, szklany wierzch i świetlny pierścień
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(DISC.r, DISC.r + 0.25, DISC.h, 96, 1), M.metal); disc.position.y = DISC.h / 2; disc.castShadow = disc.receiveShadow = true; stage.add(disc);
    const bevel = new THREE.Mesh(new THREE.TorusGeometry(DISC.r - 0.05, 0.08, 12, 128), M.metal); bevel.rotation.x = Math.PI / 2; bevel.position.y = DISC.h; stage.add(bevel);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(DISC.r - 1.3, DISC.r - 1.3, 0.06, 96), M.glass); glass.position.y = DISC.h + 0.01; glass.receiveShadow = true; stage.add(glass);
    const ring = new THREE.Mesh(new THREE.RingGeometry(DISC.r - 1.18, DISC.r - 0.95, 128), M.ring); ring.rotation.x = -Math.PI / 2; ring.position.y = DISC.h + 0.045; stage.add(ring);
    // świecąca poświata na szkle pod myszką (addytywnie) i miękki cień kontaktowy
    const glowTex = canvasTex(256, 256, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(120,240,190,0.9)'); gr.addColorStop(0.45, 'rgba(90,220,170,0.25)'); gr.addColorStop(1, 'rgba(80,200,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 })); glow.rotation.x = -Math.PI / 2; glow.position.y = DISC.h + 0.07; stage.add(glow);
    M.glow = glow.material;
    const shTex = canvasTex(256, 256, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(9, 13), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.5 })); blob.rotation.x = -Math.PI / 2; blob.position.y = DISC.h + 0.08; stage.add(blob);
    M.blob = blob;
    // cień cokołu na podłodze pokoju
    const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.45 })); shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.position.y = FLOOR + 0.05; shadowFloor.receiveShadow = true; stage.add(shadowFloor);
  }

  /* --------- Myszka (lewituje nad talerzem) --------- */
  const mouse = buildMouse({ lite });
  const pivot = new THREE.Group(); stage.add(pivot);
  const MC = 1.9;   // środek obrotu nad spodem
  mouse.root.position.y = -MC; pivot.add(mouse.root);
  mouse.root.traverse(o => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });

  /* --------- Odbiornik 2.4G na cokole --------- */
  const dongle = new THREE.Group();
  { const body = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.75, 4.6, 4, 0.3), mouse.M.shell); body.position.y = 0.38; dongle.add(body);
    const plug = new THREE.Mesh(new RoundedBoxGeometry(0.85, 0.28, 0.9, 2, 0.1), mouse.M.metal); plug.position.set(0, 0.38, 2.7); dongle.add(plug);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.12), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffa040, emissiveIntensity: 3 })); led.position.set(0, 0.77, -1.6); dongle.add(led);
    dongle.position.set(-10.2, 0, 9.4); dongle.rotation.y = -0.75; dongle.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); stage.add(dongle); }

  /* --------- Światło: słońce z okna pokoju (kierunek zgodny z HDRI), kontra, światło talerza --------- */
  const sunDir = new THREE.Vector3(...SITE.sunDir).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), ROOM.rot);
  const sun = new THREE.DirectionalLight(SITE.sunColor, SITE.sunI);
  sun.position.copy(sunDir).multiplyScalar(300); sun.target.position.set(0, -20, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -110, near: 150, far: 520 }); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  stage.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0xf2fbff, 1.7); rim.target = pivot; stage.add(rim);   // światło konturowe zza myszy (pozycja liczona względem kamery)
  // miękkie światło od przodu (jak blenda w studiu), bez cienia
  const front = new THREE.DirectionalLight(0xfff0e0, 0.9); front.position.set(-40, 30, 60); stage.add(front);
  const discLight = new THREE.PointLight(0xbff5dc, 14, 18, 2); discLight.position.set(0, DISC.h + 1.2, 0); stage.add(discLight);
  const kick = new THREE.PointLight(0xff9d4d, 0, 60, 2); kick.position.set(14, 14, 10); stage.add(kick);
  // miękkie światło od strony kamery (spód myszy, wnętrze); siła z KEYS (fl)
  const camFill = new THREE.PointLight(0xffe2c4, 0, 160, 1.6); stage.add(camFill);

  /* --------- Kurz w promieniu słońca (subtelny) --------- */
  const NDUST = lite ? 250 : 600, dR = rng(11), dPos = new Float32Array(NDUST * 3), dSeed = new Float32Array(NDUST);
  for (let i = 0; i < NDUST; i++) { dPos.set([(dR() - 0.5) * 110, dR() * 60 - 20, (dR() - 0.5) * 90], i * 3); dSeed[i] = dR(); }
  const dGeo = new THREE.BufferGeometry(); dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3)); dGeo.setAttribute('seed', new THREE.BufferAttribute(dSeed, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uT: { value: 0 }, uDir: { value: sunDir.clone() }, uCol: { value: new THREE.Color(0xffffff) }, uPx: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute float seed; uniform float uT; uniform vec3 uDir; uniform float uPx; varying float vA;
      void main(){ vec3 p = position; float t = uT * (0.12 + seed * 0.15);
        p.x += sin(t + seed * 40.0) * 2.5; p.z += cos(t * 0.7 + seed * 20.0) * 2.5;
        p.y = mod(p.y + uT * (0.25 + seed * 0.3) + 20.0, 60.0) - 20.0;
        vec3 off = p - vec3(0.0, 6.0, 0.0); float along = dot(off, uDir); float rad = length(off - uDir * along);
        vA = smoothstep(42.0, 10.0, rad) * (0.3 + 0.7 * fract(seed * 13.0)) * (0.55 + 0.45 * sin(uT * 1.7 + seed * 30.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = min(uPx * 4.0, uPx * (0.7 + seed * 1.3) * (80.0 / -mv.z)); }`,
    fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float r = length(c); if (r > 0.5) discard; gl_FragColor = vec4(uCol * vA * smoothstep(0.5, 0.0, r) * 0.9, 1.0); }`,
  });
  const dust = new THREE.Points(dGeo, dustMat); dust.frustumCulled = false; stage.add(dust);
  const beamMat = { uniforms: { uT: { value: 0 } } };   // (snop zastąpiony prawdziwym światłem pokoju)

  /* --------- Pierścienie sygnału 2.4G (sekcja łączności) --------- */
  const rings = [];
  { const rm = () => new THREE.MeshBasicMaterial({ color: 0x1fa874, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128), rm()); r.rotation.x = -Math.PI / 2; r.position.set(0, TOP + 0.05, 0); stage.add(r); rings.push(r); } }

  /* --------- Animacje opowieści: wiązka skanująca sensora, impulsy sygnału 2.4G --------- */
  const add = THREE.AdditiveBlending;
  const beam = new THREE.Group(); mouse.root.add(beam); beam.position.set(0, 0.02, mouse.zd(57.5));
  const beamMatS = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uO: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uT, uO; varying vec2 vUv; void main(){ float a = (1.0 - vUv.y) * smoothstep(0.0, 0.08, vUv.y); float scan = 0.55 + 0.45 * smoothstep(0.9, 1.0, sin(vUv.y * 22.0 - uT * 9.0)); gl_FragColor = vec4(vec3(1.0, 0.16, 0.08) * a * scan * uO, 1.0); }' });
  { const cg = new THREE.CylinderGeometry(0.22, 1.6, 7, 48, 1, true); cg.translate(0, -3.5, 0); beam.add(new THREE.Mesh(cg, beamMatS)); }
  const ripples = []; for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: 0xff3a22, transparent: true, opacity: 0, blending: add, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); r.rotation.x = Math.PI / 2; beam.add(r); ripples.push(r); }
  // impulsy: łuk od odbiornika do myszy, punkty biegnące po krzywej + przerywana linia
  const sigCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
  const NP = 28, pulseGeo = new THREE.BufferGeometry(); pulseGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3));
  const pulses = new THREE.Points(pulseGeo, new THREE.PointsMaterial({ color: 0x1fa874, size: 0.9, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); pulses.frustumCulled = false; stage.add(pulses);
  const sigLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new Array(48).fill(0).map(() => new THREE.Vector3())), new THREE.LineDashedMaterial({ color: 0x1fa874, dashSize: 0.5, gapSize: 0.35, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); sigLine.frustumCulled = false; stage.add(sigLine);
  const _v = new THREE.Vector3();
  const sweep = new THREE.PointLight(0xf2fff8, 0, 16, 2); stage.add(sweep);
  // fale kliknięcia na lewym przycisku i strzałki przewijania nad rolką (w układzie myszy)
  const clickFx = []; for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 64), new THREE.MeshBasicMaterial({ color: 0x1fa874, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); r.position.set(1.45, 3.0, 4.0); r.rotation.x = -Math.PI / 2 + 0.32; mouse.root.add(r); clickFx.push({ m: r, t: 9 }); }
  const chev = []; { const sh = new THREE.Shape(); sh.moveTo(-0.32, 0); sh.lineTo(0, 0.26); sh.lineTo(0.32, 0); sh.lineTo(0.32, -0.09); sh.lineTo(0, 0.17); sh.lineTo(-0.32, -0.09); sh.closePath();
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x1fa874, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); c.rotation.x = Math.PI / 2; mouse.root.add(c); chev.push(c); } }
  let clickPrev = 0;
  // sensor: świecąca ścieżka ruchu (Lissajous) w płaszczyźnie pod soczewką, z zanikającym ogonem
  const NTR = 90, trGeo = new THREE.BufferGeometry(); trGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NTR * 3), 3)); trGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NTR * 3), 3));
  const trail = new THREE.Line(trGeo, new THREE.LineBasicMaterial({ color: 0x1fa874, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })); trail.frustumCulled = false; mouse.root.add(trail);
  const trHead = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: 0x1fa874, transparent: true, depthWrite: false, toneMapped: false })); mouse.root.add(trHead);
  const trCol = new THREE.Color(0x1fa874);
  // łączność: łuki Bluetooth unoszące się nad myszą (zawsze zwrócone do kamery)
  const btArcs = []; for (let i = 0; i < 3; i++) { const a = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48, 1, Math.PI * 0.28, Math.PI * 0.44), new THREE.MeshBasicMaterial({ color: 0x1fa874, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); stage.add(a); btArcs.push(a); }
  // fokus: najechanie na kartę rozświetla wskazane miejsce na myszy
  const focusL = new THREE.PointLight(0xdffbee, 0, 14, 1.6); stage.add(focusL); let focusId = null, focusI = 0; let gripOn = true, gripV = 1;
  // tryb przybliżenia: kamera odlatuje z trasy przewijania i krąży wokół wybranej części
  let lastInsp = 0; let inspI = -1, inspK = 0, inspYaw = 0, inspYawV = 0, inspPitch = 0.5, inspDist = 7, inspDistS = 7, inspDistMul = 1, inspHas = false;
  const inspT = new THREE.Vector3(), inspPart = new THREE.Vector3(), inspCam = new THREE.Vector3(), _iv = new THREE.Vector3();
  const focusPos = new THREE.Vector3();
  const _ax = new THREE.Vector3(), _cd = new THREE.Vector3();
  function storyTick(t, near) {
    // przejazd światła wzdłuż myszy (forma, kolory, finał): od tyłu do przodu co ~3,5 s
    const swp = Math.max(near('forma', 0.5), near('kolory', 0.5) * 0.8, near('kontakt', 0.5) * 0.6);
    sweep.intensity = swp * 70 * Math.sin(Math.PI * ((t / 3.5) % 1)) ** 2;
    if (swp > 0.01) { const ph = (t / 3.5) % 1; _ax.set(0, 0, 1).transformDirection(mouse.root.matrixWorld); camera.getWorldDirection(_cd); _cd.y = 0; _cd.normalize();
      pivot.getWorldPosition(sweep.position); sweep.position.addScaledVector(_ax, lerp(-8, 8, ph)).addScaledVector(_cd, -3.5); sweep.position.y += 4.5; }
    // skan blueprint (forma): płaszczyzna od spodu do grzbietu, potem przerwa
    const sc = near('forma', 0.55); mouse.wipe.uScanOn.value = sc;
    if (sc > 0.001) { const ph = (t % 3.6) / 3.6; mouse.wipe.uScan.value = ph < 0.72 ? lerp(-0.4, 4.6, ph / 0.72) : 9; }
    // klik: fala z przycisku przy każdym kliknięciu, strzałki przewijania nad rolką
    const cw = near('przyciski', 0.5), clickNow = Math.sin(t * 2.4) > 0.92 ? 1 : 0;
    if (cw > 0.01 && clickNow && !clickPrev) { const f = clickFx.find(x => x.t > 1) || clickFx[0]; f.t = 0; }
    clickPrev = clickNow;
    clickFx.forEach(f => { f.t += 1 / 60; const k = clamp(f.t / 0.9); f.m.visible = k < 1 && cw > 0.01; f.m.scale.setScalar(0.25 + k * 1.6); f.m.material.opacity = (1 - k) * 0.9 * cw; });
    chev.forEach((c, i) => { const ph = (t * 1.1 + i / 3) % 1; c.visible = cw > 0.01; c.position.set(0, 3.55 + ph * 0.15, 3.9 - 1.1 + ph * 2.4); c.material.opacity = cw * Math.sin(Math.PI * ph) * 0.85; });
    // wnętrze: impulsy biegnące po ścieżkach płytki, mrugająca dioda
    const iw = near('wnetrze', 0.6); mouse.traces.forEach((m, i) => { m.emissiveIntensity = iw * 2.2 * Math.pow(Math.max(0, Math.sin(t * 3.2 - i * 0.55)), 6); });
    mouse.ledMat.emissiveIntensity = 2.2 * (0.4 + 0.6 * (Math.sin(t * 5) > 0 ? 1 : 0.15));
    // sensor: ścieżka śledzenia
    const tw = near('sensor', 0.5); trail.visible = trHead.visible = tw > 0.01;
    if (tw > 0.01) { const pa = trGeo.attributes.position, ca = trGeo.attributes.color, sz = mouse.zd(57.5);
      for (let i = 0; i < NTR; i++) { const tt = t * 0.9 - i * 0.018, x = Math.sin(tt * 2.1) * 2.2 + Math.sin(tt * 0.7) * 0.8, z = Math.sin(tt * 1.3 + 1.1) * 2.4; pa.setXYZ(i, x, -2.2, sz + z); const k = Math.pow(1 - i / NTR, 1.6) * tw; ca.setXYZ(i, trCol.r * k, trCol.g * k, trCol.b * k); }
      pa.needsUpdate = ca.needsUpdate = true; trHead.position.set(pa.getX(0), pa.getY(0), pa.getZ(0)); trHead.material.opacity = tw; }
    // łuki Bluetooth
    const bw = near('lacznosc', 0.6);
    btArcs.forEach((a, i) => { const ph = (t * 0.5 + i / 3) % 1; a.visible = bw > 0.01; if (!a.visible) return; pivot.getWorldPosition(a.position); a.position.y += 3.2 + ph * 2.2; a.quaternion.copy(camera.quaternion); a.scale.setScalar(1.6 + ph * 3.4); a.material.opacity = bw * Math.sin(Math.PI * ph) * 0.8; });
    // fokus karty
    const fc = focusId && CALLOUTS.find(c => c.id === focusId);
    focusI += ((fc ? 1 : 0) - focusI) * Math.min(1, 1 / 60 * 6);
    if (fc) { focusPos.set(...(fc.at || fc.a)); if (fc.space !== 'w') mouse.root.localToWorld(focusPos); focusL.position.copy(focusPos).lerp(camera.position, 0.1); focusL.position.y += 1.2; }
    focusL.intensity = focusI * 170;
    // sensor: wiązka i fale (tylko w ujęciu spodu)
    const sg = near('sensor', 0.55); beam.visible = sg > 0.01; beamMatS.uniforms.uT.value = t; beamMatS.uniforms.uO.value = sg * 0.28;
    ripples.forEach((r, i) => { const ph = (t * 0.6 + i / 3) % 1; r.position.y = -ph * 6.5; r.scale.setScalar(0.35 + ph * 1.35); r.material.opacity = sg * (1 - ph) * 0.3; });
    // sygnał: łuk dongle → mysz
    const sw = near('lacznosc', 0.6); pulses.visible = sigLine.visible = sw > 0.01;
    if (sw > 0.01) {
      sigCurve.v0.copy(dongle.position).add(_v.set(0, 0.8, 0)); pivot.getWorldPosition(sigCurve.v2); sigCurve.v1.copy(sigCurve.v0).lerp(sigCurve.v2, 0.5).add(_v.set(0, 9, 0));
      const pa = pulseGeo.attributes.position; for (let i = 0; i < NP; i++) { sigCurve.getPoint(((t * 0.9) + i / NP) % 1, _v); pa.setXYZ(i, _v.x, _v.y, _v.z); } pa.needsUpdate = true;
      const la = sigLine.geometry.attributes.position; for (let i = 0; i < la.count; i++) { sigCurve.getPoint(i / (la.count - 1), _v); la.setXYZ(i, _v.x, _v.y, _v.z); } la.needsUpdate = true; sigLine.computeLineDistances();
      sigLine.material.opacity = sw * 0.6; pulses.material.opacity = sw;
    }
  }

  /* --------- Post-processing --------- */
  let composer = null, bloom = null, bokeh = null, film = null, qT = 0, qN = 0;
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: lite ? 0 : saver ? 2 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass({   // NaN/Inf → średnia sąsiadów (Safari)
    uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1 / 1440, 1 / 900) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform vec2 px; varying vec2 vUv; bool ok(vec4 c){ return c.r == c.r && c.g == c.g && c.b == c.b && abs(c.r) < 6e4 && abs(c.g) < 6e4 && abs(c.b) < 6e4; } void main(){ vec4 c = texture2D(tDiffuse, vUv); if (!ok(c)) { vec4 s = vec4(0.0); float n = 0.0; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec4 d = texture2D(tDiffuse, vUv + vec2(float(i), float(j)) * px); if (ok(d)) { s += d; n += 1.0; } } c = n > 0.0 ? s / n : vec4(0.0, 0.0, 0.0, 1.0); } gl_FragColor = c; }',
  }));
  if (!saver && !/[?&]dof=0/.test(location.search)) {
    bokeh = new BokehPass(scene, camera, { focus: 60, aperture: 0.00014, maxblur: 0.009 });   // mocniej rozmyte tło
    composer.addPass(bokeh);
  }
  bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.35, 0.35, 40);   // próg bardzo wysoko: świeci tylko pierścień talerza i diody, nie okna HDR
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // ziarno filmowe, winieta, lekka aberracja (po mapowaniu tonów)
  film = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uGrain: { value: lite ? 0.012 : 0.016 }, uVig: { value: 0.1 }, uCA: { value: lite ? 0 : 0.0016 }, uFade: { value: 0 }, uBlur: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uGrain, uVig, uCA, uFade, uBlur; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uT) * 43758.5453); }
      void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d);
        vec3 c = vec3(texture2D(tDiffuse, vUv - d * uCA * r2 * 8.0).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + d * uCA * r2 * 8.0).b);
        if (uBlur > 0.0004) { vec3 acc = c; for (int i = 1; i < 7; i++) acc += texture2D(tDiffuse, vUv - d * uBlur * float(i)).rgb; c = acc / 7.0; }   // filmowe rozmycie przy szybkim przejeździe kamery
        c *= 1.0 - uVig * smoothstep(0.08, 0.62, r2 * 1.6);
        float g = h(vUv * 1000.0) - 0.5; c += g * uGrain * (1.0 - dot(c, vec3(0.299,0.587,0.114)) * 0.6);
        c = mix(vec3(0.953, 0.965, 0.949), c, uFade); gl_FragColor = vec4(c, 1.0); }`,   // wejście z jasnego tła (jak strona)
  });
  composer.addPass(film);

  /* --------- Kamera, poza myszki --------- */
  // telefon: ten sam cel, kamera odsunięta tak, by obiekt (S cm) zajmował ~60% szerokości ekranu
  const aspect0 = (canvas.clientWidth || innerWidth) / (canvas.clientHeight || innerHeight);
  const kp = k => {
    if (!mobile || aspect0 > 0.9) return k;
    const fov = (k.fov || 28) * 1.18, hf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * aspect0);
    const need = (k.S || 14) / 0.6 / (2 * Math.tan(hf / 2));
    const t = new THREE.Vector3(...k.tgt), p = new THREE.Vector3(...k.pos), d = p.clone().sub(t), len = d.length();
    return { ...k, pos: t.clone().add(d.multiplyScalar(Math.max(1, need / len))).toArray() };
  };
  // ujęcia w KEYS są liczone względem myszy leżącej na blacie; tu podnosimy je na wysokość lewitacji
  const LIFT = TOP + HOVER - 0.28;
  const up = v => new THREE.Vector3(v[0], v[1] + LIFT, v[2]);
  const curPos = new THREE.CatmullRomCurve3(KEYS.map(k => up(kp(k).pos)), false, 'centripetal');
  const curTgt = new THREE.CatmullRomCurve3(KEYS.map(k => up(kp(k).tgt)), false, 'centripetal');
  const N = KEYS.length - 1;
  // wartości liczbowe interpolowane między przystankami (gładko: smoothstep w obrębie odcinka)
  const num = (k, f, d) => { const o = k.o || {}; return f in o ? o[f] : f in k ? k[f] : d; };
  function track(u, f, d) {
    const i = Math.min(N - 1, Math.floor(u)), t = u - i, s = t * t * (3 - 2 * t);
    return lerp(num(KEYS[i], f, d), num(KEYS[i + 1], f, d), s);
  }
  let uTarget = 0, uCur = 0, ptrX = 0, ptrY = 0, pX = 0, pY = 0, shift = { x: 0, y: 0 }, W = 1, Hh = 1;
  let running = true, still = false;
  const tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3(), proj = new THREE.Vector3();

  function resize() {
    W = canvas.clientWidth || innerWidth; Hh = canvas.clientHeight || innerHeight;
    renderer.setSize(W, Hh, false); composer.setSize(W, Hh);
    camera.aspect = W / Hh; camera.updateProjectionMatrix(); applyShift();
    composer.passes[1].uniforms.px.value.set(1 / W, 1 / Hh);
  }
  function applyShift() { camera.setViewOffset(W, Hh, -shift.x, shift.y, W, Hh); }

  /* --------- Kolor skorupy (płynne przejście) --------- */
  const colFrom = new THREE.Color(), colTo = new THREE.Color(COLORWAYS[0].hex); let colT = 1, roughTo = COLORWAYS[0].rough, roughFrom = roughTo;
  mouse.setColor(COLORWAYS[0].hex, { rough: roughTo });
  function setColorway(id) {
    const c = COLORWAYS.find(x => x.id === id); if (!c) return;
    if (colT < 1) { mouse.M.shell.color.copy(colTo); mouse.M.shell.roughness = roughTo; }   // poprzednia fala dokończona od razu
    colFrom.copy(mouse.M.shell.color); colTo.set(c.hex); roughFrom = mouse.M.shell.roughness; roughTo = c.rough; colT = 0;
    mouse.wipe.uColB.value.copy(colTo);
  }

  // rozgrzewka: kompilacja shaderów także dla obiektów ukrytych na starcie (wiązka, impulsy, wnętrze) → brak ścinek przy pierwszym wejściu
  function warm(async = false) {
    const hidden = []; scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    try { if (async) renderer.compileAsync(scene, camera).catch(() => {}).finally(() => hidden.forEach(o => { o.visible = false; })); else { renderer.compile(scene, camera); composer.render(); } } catch (e) { /* tylko optymalizacja */ }
    if (!async) hidden.forEach(o => { o.visible = false; });
  }

  const reduced0 = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock = new THREE.Clock();
  let fade = 0, wheelA = 0, spinA = 0, introT = 0, eIntro = 0, blurV = 0, introS = reduced0 ? 9 : 0, introDone = false; const camPrev = new THREE.Vector3();
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    uCur += (uTarget - uCur) * Math.min(1, dt * (still ? 60 : 2.6));
    pX += (ptrX - pX) * Math.min(1, dt * 1.5); pY += (ptrY - pY) * Math.min(1, dt * 1.5);
    const u = clamp(uCur, 0, N), un = u / N;
    introT = Math.min(1, introT + dt / 2.8); eIntro = 1 - Math.pow(1 - introT, 3);   // wejście: kamera dojeżdża, mysz unosi się z talerza
    introS += dt;   // materializacja: drobiny zlatują się (0–2 s), bryła „drukuje się” od spodu (1,3–3 s)
    if (introS < 3.6) mouse.setIntro(smooth(0.05, 2.0, introS), introS < 1.3 ? -1 : lerp(-0.5, 4.8, smooth(1.3, 3.0, introS)), smooth(0, 0.4, introS) * (1 - smooth(2.3, 3.4, introS)));
    else if (!introDone) { introDone = true; mouse.setIntro(1, 99, 0); }
    curPos.getPoint(un, tmpP); curTgt.getPoint(un, tmpT);
    tmpP.addScaledVector(_v.subVectors(tmpP, tmpT), 0.45 * (1 - eIntro));
    // „oddychająca” kamera z ręki + mała paralaksa
    tmpP.x += pX * 1.1 + Math.sin(t * 0.31) * 0.18; tmpP.y += pY * 0.6 + Math.sin(t * 0.23 + 1) * 0.12;
    const camSpeed = camPrev.distanceTo(tmpP) / Math.max(dt, 1e-3); camPrev.copy(tmpP);
    blurV += (clamp((camSpeed - 12) / 120) * (lite ? 0 : 0.0045) - blurV) * Math.min(1, dt * 6); film.uniforms.uBlur.value = blurV;
    // przybliżenie: płynny przelot do części, powolna orbita, przeciąganie i zoom
    inspK += ((inspI >= 0 ? 1 : 0) - inspK) * Math.min(1, dt * 2.1);
    if (inspK > 0.0005) {
      const part = INSPECT[Math.max(0, inspI >= 0 ? inspI : lastInsp)];
      inspPart.set(...part.at); mouse.root.localToWorld(inspPart);
      if (!inspHas) { inspT.copy(tmpT); inspHas = true; _iv.subVectors(tmpP, tmpT); inspYaw = Math.atan2(_iv.x, _iv.z); }
      inspT.lerp(inspPart, Math.min(1, dt * 2.6));
      inspYaw += dt * (still ? 0 : 0.1) + inspYawV; inspYawV *= Math.pow(0.04, dt);
      inspDist = part.dist * inspDistMul * (mobile ? 1.7 : 1); inspDistS += (inspDist - inspDistS) * Math.min(1, dt * 3);
      const pt = clamp(inspPitch, 0.05, 1.35);
      inspCam.set(Math.sin(inspYaw) * Math.cos(pt), Math.sin(pt), Math.cos(inspYaw) * Math.cos(pt)).multiplyScalar(inspDistS).add(inspT);
      const e = inspK * inspK * (3 - 2 * inspK);
      tmpP.lerp(inspCam, e); tmpT.lerp(inspT, e);
    } else inspHas = false;
    camera.position.copy(tmpP); camera.lookAt(tmpT);
    // kontra: światło zawsze zza myszy względem kamery (obrysowuje bryłę jasną krawędzią)
    rim.position.subVectors(pivot.position, camera.position).setY(0).normalize().multiplyScalar(40).add(pivot.position); rim.position.y += 22;
    const fov = lerp(track(u, 'fov', 28), 30, inspK * inspK) * (mobile ? 1.18 : 1);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }

    // poza myszki
    // lewitacja: unoszenie się, łagodne kołysanie i obrót „na wystawie” (spin z KEYS)
    const lift = track(u, 'y', 0), bob = Math.sin(t * 0.9) * 0.28 + Math.sin(t * 0.37) * 0.12;
    const spw = track(u, 'spin', 0); spinA += dt * 0.32 * spw * (1 - inspK);
    if (spw < 0.999 && inspK < 0.001) { const tgtA = Math.round(spinA / (Math.PI * 2)) * Math.PI * 2; spinA += (tgtA - spinA) * Math.min(1, (1 - spw) * dt * 2.5); }   // poza „obrotem” wraca do ujęcia
    pivot.position.set(0, TOP + HOVER * (0.1 + 0.9 * eIntro) + MC + lift + bob * eIntro, 0);
    M.ring.emissiveIntensity = 22 * eIntro * eIntro * (0.92 + 0.08 * Math.sin(t * 2.1)); discLight.intensity = 14 * eIntro;
    // mysz lekko „patrzy” za kursorem (desktop)
    pivot.rotation.set(track(u, 'rx', 0) + Math.sin(t * 0.6) * 0.025 - pY * 0.09 * (1 - inspK), track(u, 'ry', 0) + spinA + pX * 0.22 * (1 - inspK), track(u, 'rz', 0) + Math.sin(t * 0.45) * 0.02);
    const hgt = HOVER + lift + bob; M.blob.material.opacity = 0.85 * clamp(1.4 - hgt / 9); M.blob.scale.setScalar(0.85 + hgt * 0.05); M.blob.rotation.z = pivot.rotation.y;
    M.glow.opacity = 0.2 + Math.sin(t * 1.3) * 0.04;
    mouse.setExplode(Math.max(track(u, 'ex', 0), inspK), t);
    gripV += ((gripOn ? 1 : 0) - gripV) * Math.min(1, dt * 2.2);   // przełącznik w panelu: płynne zdjęcie / naklejenie
    mouse.setGrips(track(u, 'grip', 0) * gripV);
    camFill.intensity = track(u, 'fl', 0) * 560; camFill.position.copy(camera.position).lerp(pivot.position, 0.45).add(new THREE.Vector3(0, 6, 0));
    const glow = track(u, 'glow', 0); mouse.setGlow(glow * (2.2 + Math.sin(t * 3) * 0.3));
    // rolka kręci się w sekcji przycisków
    const near = (id, w = 0.6) => 1 - clamp(Math.abs(u - KEY_INDEX[id]) / w);
    wheelA += dt * (0.4 + near('przyciski') * 2.2); mouse.spin(wheelA);
    mouse.click(near('przyciski') * (Math.sin(t * 2.4) > 0.92 ? 1 : 0));
    // pierścienie sygnału
    const ring = near('lacznosc', 0.7);
    rings.forEach((r, i) => { const ph = (t * 0.35 + i / rings.length) % 1; const s = 4 + ph * 26; r.scale.setScalar(s); r.material.opacity = ring * (1 - ph) * 0.55; r.visible = ring > 0.01; });
    kick.intensity = near('kolory', 0.8) * 60;
    storyTick(t, near);
    // kolor
    // fala koloru: oś myszy w świecie, krawędź jedzie od tyłu (−7 cm) do przodu (+7 cm)
    mouse.root.getWorldPosition(mouse.wipe.uOrigin.value); mouse.wipe.uAxis.value.set(0, 0, 1).transformDirection(mouse.root.matrixWorld);
    if (colT < 1) { colT = Math.min(1, colT + dt * 0.85); const e = colT * colT * (3 - 2 * colT); mouse.wipe.uWipe.value = lerp(-7.5, 7.5, e); mouse.M.shell.roughness = lerp(roughFrom, roughTo, e);
      if (colT >= 1) { mouse.setColor(colTo.getHex()); mouse.wipe.uWipe.value = -99; }
      else mouse.M.inner.color.copy(colFrom).lerp(colTo, e).multiplyScalar(0.45); }

    beamMat.uniforms.uT.value = t; dustMat.uniforms.uT.value = t;
    film.uniforms.uT.value = t % 10; fade = Math.min(1, fade + dt * 0.55); film.uniforms.uFade.value = fade * fade;
    if (bokeh) { bokeh.uniforms.focus.value = lerp(camera.position.distanceTo(pivot.position), camera.position.distanceTo(inspT), inspK);
      bokeh.uniforms.aperture.value = lerp(0.00014, 0.0011, inspK); bokeh.uniforms.maxblur.value = lerp(0.009, 0.016, inspK); }   // z bliska: płytka głębia ostrości

    if (onHotspots) {
      const toScr = (v, sp) => { proj.set(...v); if (sp !== 'w') mouse.root.localToWorld(proj); proj.project(camera); return [(proj.x * 0.5 + 0.5) * W, (-proj.y * 0.5 + 0.5) * Hh, proj.z < 1]; };
      onHotspots(CALLOUTS.map(c => {
        const w = clamp(1 - Math.abs(uCur - c.key) / 0.3) * (1 - clamp((1 - eIntro) * 3)) * (c.id === 'k-grip' ? clamp(gripV * 1.5 - 0.5) : 1) * (1 - clamp(inspK * 3));
        if (w <= 0.001) return { id: c.id, w: 0 };
        const [x, y, ok] = toScr(c.at || c.a, c.space);
        const out = { id: c.id, w: ok ? w : 0, x, y };
        if (c.type === 'dim') { const [x2, y2] = toScr(c.b, c.space); out.x2 = x2; out.y2 = y2; }
        return out;
      }));
    }
    composer.render();
    // auto-jakość: < 40 kl./s → bez głębi ostrości, < 34 → pixel ratio 1
    if (!still && t > 6) { qT += dt; qN++; if (qT > 3) { const fps = qN / qT; qT = 0; qN = 0;
      if (fps < 40 && bokeh && bokeh.enabled) bokeh.enabled = false;
      else if (fps < 34 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(1); resize(); } } }
  }

  resize();
  // pokój (HDR) przed rozgrzewką: zmiana otoczenia przekompilowałaby wszystkie shadery w trakcie przewijania
  await Promise.race([roomReady, new Promise(r => setTimeout(r, 9000))]);
  warm();
  frame();
  onState && onState({ inside: false });

  return {
    setProgress(u) { uTarget = clamp(u, 0, N); },
    jump(u) { uTarget = uCur = clamp(u, 0, N); },
    setPointer(x, y) { ptrX = x; ptrY = y; },
    setShift(x, y) { shift = { x, y }; applyShift(); },
    setStill(v) { still = v; },
    setFlashEl() {},
    setColorway,
    setFocus(id) { focusId = id; },
    setGrips(on) { gripOn = !!on; },
    // przybliżenie części: i = indeks w INSPECT albo null (powrót)
    inspect(i) { if (i == null || i < 0) { if (inspI >= 0) lastInsp = inspI; inspI = -1; return; } inspI = ((i % INSPECT.length) + INSPECT.length) % INSPECT.length; lastInsp = inspI; inspDistMul = 1; inspPitch = INSPECT[inspI].pitch; },
    inspectZoom(f) { inspDistMul = clamp(inspDistMul * f, 0.45, 1.8); },
    inspectDrag(dx, dy) { inspYawV = -dx * 0.0015; inspYaw -= dx * 0.006; inspPitch = clamp(inspPitch + dy * 0.005, 0.05, 1.35); },
    inspectList: INSPECT,
    resize,
    pause() { running = false; },
    resume() { if (!running) { running = true; clock.getDelta(); frame(); } },
  };
}
