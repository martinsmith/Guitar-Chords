# Guitar Practice

Practise chord changes in time. Pick chords, set a tempo and strumming pattern, and follow along. Built as an iOS-style web app you can install to your home screen.

Stack: Astro 7 + React 19, Node standalone server (`@astrojs/node`), plain CSS. Settings and history live in `localStorage` for now (`src/lib/store.ts` is the one place to swap for a server API when accounts arrive).

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Dev server at http://localhost:4321 |
| `npm test` | Unit tests for timing, sequencing and streaks |
| `npm run check` | Type-check |
| `npm run build` | Production build into `dist/` |
| `npm start` | Run the production server (`PORT`, `HOST` env vars) |

## Layout

- `src/lib/timing.ts`: beat/chord position maths, click pattern, chord order, strumming patterns
- `src/lib/audio.ts`: click track scheduled on the Web Audio clock (the UI reads the same clock)
- `src/lib/store.ts`: settings, history, streaks (migrates settings from the old v1 app)
- `src/lib/chords.ts`: chord library
- `src/components/`: React UI (`App.tsx` tabs, `Session.tsx` practice screen)
- `public/sw.js`, `public/manifest.webmanifest`: offline support and install

Deployment: see `DEPLOYMENT.md`.
