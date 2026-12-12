# FurniAI — hackathon MVP

AI pre-production assistant for furniture workshops: wardrobe order → live 3D, parts & cost,
design checks, cutting plan, production sheet. No backend; data in localStorage.

```bash
npm install
npm run dev          # http://localhost:5173
```

Optional AI (local demo only — VITE_ vars are bundled into the client):
`cp .env.example .env` and set `VITE_GEMINI_API_KEY` (+ `VITE_GEMINI_MODEL`, default `gemini-2.5-flash`).
Without a key, "Analyze description" uses a regex parser (Demo Mode).

Demo deep links: `/?demo=1` (preset order with an optimization hint), `&tab=cutting|checks|production`, `&doors=0`.

Code map: `src/lib/calc.ts` (construction + BOM + cost), `checks.ts`, `cutting.ts`, `optimize.ts`, `ai.ts`.
AI only extracts fields from text; all dimensions, costs and cutting are deterministic.
