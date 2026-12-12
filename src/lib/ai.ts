import type { ColorKey, FurnitureType, WardrobeConfig } from '../types'
import { COLORS } from '../types'
import { detectType, TEMPLATES } from '../templates'

/*
 * Description -> WardrobeConfig fields.
 * AI only EXTRACTS what is written (unknown = null). It never calculates
 * dimensions, costs or cutting: unit conversion is done here in code.
 * Local demo only: VITE_ env vars are bundled into the client.
 */

export type FieldKey = 'type' | 'customer' | 'height' | 'width' | 'depth' | 'ceiling' | 'thickness' | 'color' | 'doors' | 'shelves' | 'drawers' | 'hanging' | 'back' | 'dividers'
export const FIELD_KEYS: FieldKey[] = ['type', 'customer', 'height', 'width', 'depth', 'ceiling', 'thickness', 'color', 'doors', 'shelves', 'drawers', 'hanging', 'back', 'dividers']
export type Extracted = { [K in FieldKey]: WardrobeConfig[K] | null }

export interface AnalyzeResult {
  fields: Extracted
  mode: 'gemini' | 'demo'
  note?: string
}

const KEY = import.meta.env.VITE_GEMINI_API_KEY as string | undefined
const MODEL = (import.meta.env.VITE_GEMINI_MODEL as string | undefined) || 'gemini-2.5-flash'
export const hasGemini = () => Boolean(KEY)

const empty = (): Extracted => Object.fromEntries(FIELD_KEYS.map((k) => [k, null])) as Extracted

const toMm = (value: unknown, unit: unknown): number | null => {
  const v = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.replace(',', '.')) : NaN
  if (!Number.isFinite(v) || v <= 0) return null
  const u = String(unit ?? 'mm').toLowerCase()
  return Math.round(u === 'm' ? v * 1000 : u === 'cm' ? v * 10 : v)
}
const toInt = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

const PROMPT = `You extract wardrobe order data from a description written in Georgian or English.
Return ONLY JSON with exactly these keys:
{"type": "wardrobe"|"chest"|"kitchen"|"desk"|"bookshelf"|null,
 "customer": string|null,
 "height": {"value": number, "unit": "mm"|"cm"|"m"}|null,
 "width": {"value": number, "unit": "mm"|"cm"|"m"}|null,
 "depth": {"value": number, "unit": "mm"|"cm"|"m"}|null,
 "ceiling": {"value": number, "unit": "mm"|"cm"|"m"}|null,
 "thickness": number|null,
 "color": "white"|"grey"|"anthracite"|"oak"|"walnut"|null,
 "doors": integer|null, "shelves": integer|null, "drawers": integer|null,
 "hanging": boolean|null, "back": boolean|null, "dividers": integer|null}
Rules: copy values exactly as written, with the unit as written (bare numbers for sizes = "mm").
"AxBxC" means height x width x depth. thickness = DSP board thickness in mm.
type: wardrobe (კარადა), chest = chest of drawers (კომოდი), kitchen = kitchen base cabinet (სამზარეულოს კარადა), desk (მაგიდა), bookshelf (სტელაჟი).
back = whether a back panel is wanted (bookshelf), only if stated. dividers = number of vertical dividers, only if stated.
hanging = true if a hanging rail / clothes hanging section is mentioned, false only if explicitly excluded.
If something is not stated, use null. Never guess, never compute, never invent.
Description:
`

async function callGemini(text: string): Promise<Extracted> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY! },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: PROMPT + text }] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json' },
    }),
  })
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`)
  const data = await res.json()
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!raw) throw new Error('Empty Gemini response')
  const j = JSON.parse(raw)
  const out = empty()
  out.customer = typeof j.customer === 'string' && j.customer.trim() ? j.customer.trim() : null
  for (const k of ['height', 'width', 'depth', 'ceiling'] as const) out[k] = j[k] ? toMm(j[k].value, j[k].unit) : null
  out.thickness = typeof j.thickness === 'number' && j.thickness > 0 ? j.thickness : null
  out.color = typeof j.color === 'string' && j.color in COLORS ? (j.color as ColorKey) : null
  out.doors = toInt(j.doors)
  out.shelves = toInt(j.shelves)
  out.drawers = toInt(j.drawers)
  out.hanging = typeof j.hanging === 'boolean' ? j.hanging : null
  out.back = typeof j.back === 'boolean' ? j.back : null
  out.dividers = toInt(j.dividers)
  out.type = typeof j.type === 'string' && j.type in TEMPLATES ? (j.type as FurnitureType) : null
  return out
}

/* ---------- Regex fallback (Demo Mode) ---------- */

const NUM = '(\\d+(?:[.,]\\d+)?)\\s*(mm|cm|m|მმ|სმ|მ)?(?![a-zა-ჰ])'
const unitOf = (u?: string) => (u === 'სმ' ? 'cm' : u === 'მ' ? 'm' : u === 'მმ' ? 'mm' : u)
const findNum = (text: string, words: string[]): number | null => {
  for (const w of words) {
    // "160 cm wide" (number first) wins over "wide, 75 cm" (word first)
    const m = text.match(new RegExp(`${NUM}\\s*(?:-?\\s*)${w}`, 'i')) ?? text.match(new RegExp(`${w}[^\\d]{0,15}${NUM}`, 'i'))
    if (m) return toMm(m[1], unitOf(m[2]))
  }
  return null
}
const findCount = (text: string, words: string[]): number | null => {
  for (const w of words) {
    const m = text.match(new RegExp(`(\\d+)\\s*(?:x\\s*)?${w}`, 'i')) ?? text.match(new RegExp(`${w}\\s*[:\\-]?\\s*(\\d+)`, 'i'))
    if (m) return Number(m[1])
  }
  return null
}

export function regexParse(text: string): Extracted {
  const t = text.toLowerCase()
  const out = empty()
  out.type = detectType(t)
  const dims = t.match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*[x×*]\\s*(\\d+(?:[.,]\\d+)?)\\s*[x×*]\\s*(\\d+(?:[.,]\\d+)?)\\s*(mm|cm|m|მმ|სმ|მ)?`))
  if (dims) {
    const u = unitOf(dims[4])
    out.height = toMm(dims[1], u)
    out.width = toMm(dims[2], u)
    out.depth = toMm(dims[3], u)
  }
  out.height ??= findNum(t, ['height', 'high', 'tall', 'სიმაღლე', 'სიმაღლით'])
  out.width ??= findNum(t, ['width', 'wide', 'სიგანე', 'სიგანით'])
  out.depth ??= findNum(t, ['depth', 'deep', 'სიღრმე', 'სიღრმით'])
  out.ceiling = findNum(t, ['ceiling', 'ჭერი', 'ჭერის სიმაღლე', 'ჭერამდე'])
  const th = t.match(/(\d{2})\s*(?:mm|მმ)?\s*(?:dsp|ლამინ|ldsp|დსპ)/i) ?? t.match(/(?:dsp|დსპ)\s*(\d{2})/i)
  out.thickness = th ? Number(th[1]) : null
  out.doors = findCount(t, ['doors?', 'კარი', 'კარით', 'კარიანი', 'კარს'])
  out.shelves = findCount(t, ['shel(?:f|ves)', 'თარო', 'თაროთი', 'თაროს'])
  out.drawers = findCount(t, ['drawers?', 'უჯრა', 'უჯრით', 'უჯრას'])
  if (/(no|without)\s+drawers|უჯრის გარეშე|უჯრების გარეშე/.test(t)) out.drawers = 0
  if (/(no|without)\s+shelves|თაროს გარეშე|თაროების გარეშე/.test(t)) out.shelves = 0
  if (/(no|without)\s+(hanging|rail)|საკიდის გარეშე/.test(t)) out.hanging = false
  else if (/hanging|rail|hanger|საკიდ|ჩამოსაკიდ|შტანგ/.test(t)) out.hanging = true
  if (/(no|without|open)\s+back|უკანა კედლის გარეშე|ზურგის გარეშე/.test(t)) out.back = false
  else if (/with\s+(a\s+)?back|back panel|უკანა კედლით|ზურგით/.test(t)) out.back = true
  out.dividers = findCount(t, ['dividers?', 'partitions?', 'ტიხარი', 'ტიხრით', 'ტიხრები'])
  const colors: [RegExp, ColorKey][] = [
    [/white|თეთრ/, 'white'],
    [/anthracite|black|ანტრაციტ|შავ|მუქი ნაცრ/, 'anthracite'],
    [/gr[ae]y|ნაცრისფერ|რუხ/, 'grey'],
    [/walnut|კაკალ/, 'walnut'],
    [/oak|sonoma|მუხ|სონომა/, 'oak'],
  ]
  out.color = colors.find(([re]) => re.test(t))?.[1] ?? null
  const cust = text.match(/(?:customer|client|კლიენტი|შემკვეთი)\s*[:\-]?\s*([^\n,.;]+)/i)
  out.customer = cust ? cust[1].trim() : null
  return out
}

export async function analyzeDescription(text: string): Promise<AnalyzeResult> {
  if (!KEY) return { fields: regexParse(text), mode: 'demo', note: 'No VITE_GEMINI_API_KEY — using built-in parser.' }
  try {
    return { fields: await callGemini(text), mode: 'gemini' }
  } catch (e) {
    return { fields: regexParse(text), mode: 'demo', note: `AI unavailable (${(e as Error).message}) — using built-in parser.` }
  }
}
