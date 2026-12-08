# PROJEKT – rebi-mediakit

> Vázlat a projektvezető ügynöktől (2026-12-08). A kiadás definícióját JT hagyja jóvá. Ez a repó **csak jóváhagyással** merge-elhető, automatikus merge itt nincs.

## Mi ez

Szőke Rebeka (Sz_Becca) kétnyelvű (HU/EN) statikus médiakit-oldala GitHub Pages-en, mellette két helyi tárolású (local-first) üzleti CRM-alkalmazással. A repóban ezek az alkalmazások vannak:

| Mappa | Mi ez | Állapot |
| --- | --- | --- |
| `v5/` | **Fő termék:** médiakit v5, HU/EN, külön CSS/JS, SEO, ellenőrző szkript (`npm run check`) | a README szerint ez az éles cím (`/rebi-mediakit/v5/`) |
| `/` (gyökér `index.html`) | az első (v1) médiakit, böngészős JSON-szerkesztővel | régi, de a gyökér-README még ezt nevezi a weboldalnak |
| `v2/`, `v3/`, `v4/` | korábbi médiakit-verziók, változatlanul megtartva | archív |
| `business-os/` | REBI Business OS: CRM (márkák, pipeline, follow-up, Brand 360), 335 márkás kutatási seed, opcionális Supabase vagy Cloudflare Worker + D1 szinkron | demó módban működik, felhő nincs bekötve |
| `brgs-business-os/` | BRGS Business OS: a REBI OS független forkja kreatív/produkciós munkához, 500 javasolt kutatási célponttal | csak helyi demó |

## Kiadás definíciója (vázlat, JT jóváhagyására vár)

Fő termék: médiakit v5.

- [ ] `cd v5 && npm run check` mind a 8 ellenőrzése PASS.
- [ ] A `v5/` konzolhiba nélkül tölt be 390 px-es mobilnézetben és 1920 px-es asztali nézetben.
- [ ] A fő út végigjárható: nyitóblokk → zene (Spotify-lejátszó betölt) → TV/megjelenések → galéria szűrői → ajánlatkérő űrlap (általános és DJ-címzés helyes `mailto:` linket készít, HU és EN nyelven is).
- [ ] HU ↔ EN váltás működik, frissítés után megmarad, és a `?lang=en` / `?lang=hu` paraméter felülírja.
- [ ] Mobilmenü nyílik/zárul, az Escape bezárja, a billentyűzetfókusz látható.
- [ ] Minden localStorage-hozzáférés try/catch-ben van, és privát ablakban (tiltott tárolóval) is hibátlanul fut az oldal.
- [ ] Nincs törött belső link, kép vagy horgony; a külső linkek (RTL, SoundCloud, Spotify, Instagram) élnek.
- [ ] A `https://jtdevzero.github.io/rebi-mediakit/v5/` elérhető GitHub Pages-en, és a Pages-telepítés sikeres.
- [ ] ❓ JT döntése: a gyökér-URL (`/rebi-mediakit/`) a v5-öt mutassa (átirányítás vagy csere), vagy maradjon a v1? A kiadás feltétele legyen, hogy a nyilvános fő cím a v5?
- [ ] ❓ JT döntése: a régi `v2`–`v4` maradjon nyilvánosan elérhető, vagy kerüljön archívba (pl. noindex vagy átirányítás)?
- [ ] ❓ JT döntése: a `business-os/` és a `brgs-business-os/` része a kiadásnak, vagy külön projekt (esetleg külön, privát repó)? Ha része, mi a minimális kiadható állapotuk (csak helyi demó vagy élő felhőszinkron)?
- [ ] ❓ JT döntése: a TV-nézet (1920 px, nyilas és Enter-navigáció) követelmény-e egy médiakitnél?

## Hátralévő lépések

Prioritás szerint (kritikus hiba → kiadást blokkoló hiányzó funkció → fontos hiba → csiszolás), mindegyik egy PR-nyi méretű.

1. **Fontos hiba / kiadást blokkoló:** a gyökér `index.html` a régi v1-et mutatja, rajta egy nyilvános „✦ Szerkesztés” gombbal, és nem linkel a v5-re. Javaslat: a gyökér irányítson át a `v5/`-re (vagy legyen a v5 a gyökér), a README pedig frissüljön. (A ❓ döntéstől függ.)
2. **Fontos hiba:** a `v5/app.js` a v3/v4-gyel közös `szoke-rebeka-mediakit-dj-preview-v3` localStorage-kulcsból tölt be felülíró adatot, de semmi nem írja. Egy régi előnézeti szerkesztőből ott maradt mentés felülírhatja a `DEFAULT_DATA`-t (régi elérhetőségek, csomagok). Javaslat: v5-ben a betöltés elhagyása vagy saját kulcs. (Mentett adatot érint, ezért csak jóváhagyással.)
3. **Fontos hiba (üzemeltetés):** a „REBI Business OS API” workflow egyetlen futása (2026-12-01) sikertelen, a Worker nincs telepítve. Valószínű ok: hiányzó Actions-secretek. Vagy be kell állítani a secreteket, vagy a workflow-t kézi indításúra kell szűkíteni, amíg nincs döntés.
4. **Fontos hiba:** a v5 böngészős QA-eredménye hiányzik (`v5/CHECKS.md` „Böngészős ellenőrzés” fejezete üres). Független QA kell mobil-, asztali és űrlapúttal, és az eredményt be kell írni.
5. **Csiszolás:** nincs gyökérszintű `404.html` és `robots.txt`; a `v5/404.html` csak sablon. Kell egy gyökér-404, ami a v5-re visz.
6. **Csiszolás:** a v2–v4 archív oldalak jelölése (noindex, „régi verzió” sáv vagy átirányítás) a ❓ döntés szerint.
7. **Csiszolás (business-os):** a felhőmód négyjegyű kezdeti PIN-je gyenge; a felhő bekapcsolása előtt hosszabb hozzáférési kód és élő hozzáférés-teszt kell (`business-os/worker/README.md` szerint).

## Ismert hibák

- `index.html:22`, `index.html:75`: a nyilvános gyökéroldalon látható a „✦ Szerkesztés” gomb és a böngészős JSON-szerkesztő. A szerkesztés csak a látogató saját böngészőjében ment, de a v3-tól a szerkesztőt szándékosan eltávolították, és a gyökér-README még ezt az oldalt nevezi a weboldalnak.
- `v5/app.js:46`: a `loadLocal()` a `szoke-rebeka-mediakit-dj-preview-v3` kulcsból felülírja a beépített adatokat (ugyanez a kulcs van a `v3/index.html:69` és a `v4/index.html:77` fájlban is). A v5-ben nincs író hozzá, így ez csak elavult adatot tud visszahozni.
- `.github/workflows/rebi-os-worker.yml`: az egyetlen futás (2026-12-01) `failure`.
- `README.md`: a gyökér-README elavult (a gyökér `index.html` szerkesztését írja le, a v5-öt és a Business OS-alkalmazásokat nem említi).
- `brgs-business-os/brands-seed.json` és `business-os/brands-seed.json`: a márkalisták a fájl saját megjegyzése szerint „javasolt kutatási célpontok, nem igazolt partnerségek”. Nyilvános repóban vannak, ezért nem kerülhet beléjük valós kapcsolattartói adat.
- Böngészős QA még nincs; a `v5/tools/check.cjs` (8/8 PASS) és a két `smoke.test.mjs` (6/6 + 6/6 PASS) statikus ellenőrzés.

## Utolsó QA-ítélet

2026-12-08 – **Élesíthető** (a PROJEKT.md-PR, csak dokumentáció). Az app állapota: kritikus nincs; fontos – business-os/index.html:53 és brgs-business-os/app.js:32 sessionStorage try/catch nélkül (tiltott tárolónál elszáll); v5 rendben, apró célpont- és betűméret-hibák. Részletek: a PR #9 QA-kommentje.

## Mentett adatok formátuma

Ezek módosítása (kulcsnév, szerkezet, séma) **tiltja az automatikus merge-et**. Az alkalmazások egy originen (`jtdevzero.github.io`) osztoznak.

### localStorage

| Kulcs | Hol | Tartalom |
| --- | --- | --- |
| `rebi-language` | `v5/languages.js:5`, `v4/index.html:90` | `"hu"` vagy `"en"` |
| `szoke-rebeka-mediakit-dj-preview-v3` | `v5/app.js:46`, `v4/index.html:77`, `v3/index.html:69` (csak olvasás) | a médiakit adatobjektuma (`DEFAULT_DATA` szerkezet), JSON |
| `szoke-rebeka-mediakit-2026-v3` | `index.html:68`, `index.html:75` (olvasás/írás/törlés) | a v1 szerkesztőjének JSON-objektuma |
| `szoke-rebeka-mediakit-published-v2` | `v2/index.html:70`, `v2/index.html:77` | a v2 szerkesztőjének JSON-objektuma |
| `rebi-business-os-v7-device-data` | `business-os/index.html:25` | teljes CRM-adatbázis JSON (`brands` tömb stb.) |
| `rebi-theme` | `business-os/index.html:209` | `"dark"` vagy `"light"` |
| `rebi-brand-view` | `business-os/index.html:216` | `"cards"` vagy `"table"` |
| `brgs-business-os-v1-device-data` | `brgs-business-os/app.js:4` | teljes BRGS CRM-adatbázis JSON |
| `brgs-business-os-v1-device-data-snapshots` | `brgs-business-os/app.js:105` | legfeljebb 3 helyi pillanatkép: `[{at, data}]` |
| `brgs-theme` | `brgs-business-os/app.js:196` | téma |
| `brgs-brand-view` | `brgs-business-os/app.js:203` | `"cards"` vagy `"table"` |

### sessionStorage

| Kulcs | Hol | Tartalom |
| --- | --- | --- |
| `rebi-os-session` | `business-os/index.html:53` | Cloudflare-munkamenettoken |
| `brgs-os-session` | `brgs-business-os/app.js:32` | Cloudflare-munkamenettoken |

### JSON-adatfájlok és sémák

- `business-os/brands-seed.json`: formátum `REBI-OS-v7`, `{format, description, brands[335], contacts[], deals[], bookings[], campaigns[], assets[]}` (a kapcsolati tömbök üresek).
- `brgs-business-os/brands-seed.json`: formátum `BRGS-research-targets-v1`, `{format, note, brands:[{id, name, category, region, priority, status, description, idea, …}]}`.
- `business-os/supabase/schema.sql`: Supabase-tábla (felhasználónként egy JSON-dokumentum).
- `business-os/worker/schema.sql`: Cloudflare D1-séma (revízióval).
- A CRM JSON biztonsági mentés/import formátuma (Beállítások menü) a fenti `*-device-data` szerkezettel egyezik.
