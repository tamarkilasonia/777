# ესკიზი (Eskizi) — hackathon MVP

AI pre-production assistant for furniture workshops: wardrobe order → live 3D, parts & cost,
design checks, cutting plan, production sheet. No backend; data in localStorage.

```bash
npm install
npm run dev          # http://localhost:5173
```

Optional AI (local demo only — VITE_ vars are bundled into the client):
`cp .env.example .env` and set `VITE_GEMINI_API_KEY` (+ `VITE_GEMINI_MODEL`, default `gemini-3.5-flash`).
Both are read in `src/lib/config.ts`. On startup the model is checked; if it returns 404 the app picks an
available stable "flash" model via models.list and shows its name in the header badge.
- **Analyze text** — description (Georgian/English) → fields; review, then Confirm.
- **Analyze photo** — jpg/png resized to 1024 px in the browser → type, doors, drawers, shelves, dividers,
  hanging, front, mirror, colour, H:W:D ratio. Never sizes in mm: dimensions stay as entered; an estimate
  from the ratio is offered, labelled "estimated — measure on site". Unsupported objects (e.g. sofa) leave the form unchanged.
Without a key or on an API error: short error + built-in regex parser ("Demo Mode").

Demo deep links: `/?demo=1` (preset order with an optimization hint), `&tab=cutting|checks|production`, `&open=1` (all doors and drawers open), `&front=glass` (bookshelf with sliding glass), `?type=sofa&sofaShape=curved&fabric=green`, `?type=table&tableShape=round&tableBase=pedestal&legMat=metal`, `&panels=none|left|right` (collapse side panels), `&modal=settings` (workshop settings), `&doc=quote` (Ctrl+P prints the customer quote).

Pricing (`src/lib/workshop.ts`, deterministic): A materials + hardware, B labor (per item or salary ÷ hours × hours per item), C overhead (monthly fixed costs ÷ orders per month) = full production cost, D margin (% or multiplier: A × k), E VAT (optional 18%) = customer price. The workshop profile is stored in localStorage (`furniai.workshop`). The customer quote shows only the customer price; the production sheet shows no prices.

Furniture types live in `src/templates/` (wardrobe, chest, kitchen, desk, dining table, bookshelf, sofa — the sofa is an upholstered concept with a rough estimate).

Code map: `src/lib/calc.ts` (construction + BOM + cost), `checks.ts`, `cutting.ts`, `optimize.ts`, `ai.ts`.
AI only extracts fields from text; all dimensions, costs and cutting are deterministic.

UI language: Georgian. All user-facing strings live in `src/i18n/ka.ts`; to add English, create `en.ts` with the same shape (`Strings`) and switch the export in `src/i18n/index.ts`. Font: Noto Sans Georgian (bundled via `@fontsource/noto-sans-georgian`, works offline).
