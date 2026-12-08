# Megállapítások

## A kódbázis furcsa pontjai

- Egy repóban öt nyilvános alkalmazás van egy originen: gyökér (v1), v2, v3, v4, v5, valamint `business-os/` és `brgs-business-os/`. Mivel a localStorage közös, az alkalmazások egymás kulcsait látják (a BRGS README is jelzi, hogy ez nem biztonsági határ).
- A v3, v4 és v5 ugyanazt a `szoke-rebeka-mediakit-dj-preview-v3` kulcsot olvassa, de a v3 óta senki nem írja (a szerkesztőt a 8b9e1db commit eltávolította). Ez kódmaradvány.
- A gyökér-README a gyökér `index.html`-t nevezi a weboldalnak, a `v5/README.md` viszont a `/v5/` címet nevezi élesnek, és a v5 canonical címe is ez.
- A JS-fájlok erősen tömörített, hosszú sorokból állnak, ezért a fájl:sor hivatkozások sok kódot fednek le.
- A Cloudflare Worker workflow push-ra indul `business-os/worker/**` változásra; az egyetlen futás secretek hiányában valószínűleg elbukott.
- A nyilvános repóban lévő márkalisták kutatási célpontok, nem partnerségek; valós kapcsolattartói adat nem kerülhet a repóba (a `business-os/SETUP_PRIVATE.md` is kéri).

## Döntések

- 2026-12-08: a fő terméknek a médiakit v5-öt tekintem (éles cím a v5 README-jében, canonical, legfrissebb médiakit). A Business OS-ek kiadási státusza ❓ JT döntése.
- Ez a repó a projektvezető szabálya szerint csak jóváhagyással merge-elhető.
