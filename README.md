# Receptář 🍲

Osobní rodinná kuchařka — Next.js 16, React 19, Tailwind v4, Drizzle ORM, PostgreSQL, Better Auth.

## Funkce
- Recepty s fotkami (sharp → WebP + thumbnaily), ingredience s parserem a přepočtem porcí
- Sticky notes / variace receptů, tagy + filtrování, oblíbené
- Cooking mode (fullscreen, klávesové ovládání, Wake Lock)
- Users: username+heslo (Better Auth), admin správa účtů, mandatory login
- PWA (instalace na mobil), mobile-first + desktop optimalizace

## Setup
```bash
npm install
cp .env.example .env  # vyplň údaje
npx drizzle-kit push
npm run db:seed       # volitelné: admin účet
npm run dev
```

## Skripty
- `npm run dev` / `build` / `start` — standard Next.js
- `npm run db:seed` — seed admin účtu + ukázkových receptů
- `scripts/run-all-tests.sh` — integrační testy API
