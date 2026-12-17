# A7 V2 Pro — kinowy showroom 3D (fan concept)

Niezależny **fan concept** kinowej strony produktu dla myszki MCHOSE A7 V2 Pro. To nie jest oficjalna strona MCHOSE i nie powstała na zlecenie producenta. MCHOSE i A7 są znakami ich właściciela.

**Na żywo:** https://trojanowsky.github.io/mchose-a7-fan-concept/

- Przewijana scena Three.js (WebGL 2): kamera, poza i rozłożenie myszy sterowane przewijaniem.
- Model myszy liczony w przeglądarce od zera z publicznych wymiarów (bez zdjęć, renderów i logo producenta).
- Rozłożone wnętrze według opisów rozbiórki (TechPowerUp) i tryb przybliżania części.
- Gripy z zestawu, trzy kolory, wersja bez 3D, obsługa klawiaturą.

## Struktura
- `js/mouse.js` — parametryczny model (`SHAPE`: profil boczny i obrys z góry w mm od przodu), gripy, wnętrze i rozłożenie.
- `js/world.js` — studio (HDRI), światło, postprocessing, ujęcia `KEYS`, karty `CALLOUTS`, tryb przybliżenia `INSPECT`.
- `js/main.js` — przewijanie, panele, karty, okna, kolory, panel przybliżenia.
- Każda zmiana JS/CSS: podbij `SITE_V`, `main.js?v=`, `style.css?v=` w `index.html` i `mouse.js?v=` w `world.js`.

## Zasoby
- HDRI: Poly Haven — Brown Photostudio 04 (Sergej Majboroda), CC0 1.0 (`assets/credits/polyhaven.md`).
- Three.js (MIT) z jsDelivr, czcionki Unbounded, JetBrains Mono i Inter (OFL) z Google Fonts.
