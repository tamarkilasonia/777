import type { ColorKey, FurnitureType, WardrobeConfig } from '../types'
import { COLORS, FABRICS, type FabricKey, type TableShape } from '../types'
import { detectType, TEMPLATES } from '../templates'
import { generateJSON, hasKey } from './gemini'
import { resizeImage } from './image'

/*
 * Description -> WardrobeConfig fields.
 * AI only EXTRACTS what is written (unknown = null). It never calculates
 * dimensions, costs or cutting: unit conversion is done here in code.
 * Local demo only: VITE_ env vars are bundled into the client.
 */

export type FieldKey = 'type' | 'customer' | 'height' | 'width' | 'depth' | 'ceiling' | 'thickness' | 'color' | 'doors' | 'shelves' | 'drawers' | 'hanging' | 'back' | 'dividers' | 'front' | 'sofaShape' | 'seats' | 'armrests' | 'fabric' | 'tableShape' | 'tableBase' | 'legMat'
export const FIELD_KEYS: FieldKey[] = ['type', 'customer', 'height', 'width', 'depth', 'ceiling', 'thickness', 'color', 'doors', 'shelves', 'drawers', 'hanging', 'back', 'dividers', 'front', 'sofaShape', 'seats', 'armrests', 'fabric', 'tableShape', 'tableBase', 'legMat']
export type Extracted = { [K in FieldKey]: WardrobeConfig[K] | null }

export interface AnalyzeResult {
  fields: Extracted
  mode: 'gemini' | 'demo'
  model?: string
  note?: string
}

const COMMON_KEYS: FieldKey[] = ['type', 'customer', 'height', 'width', 'depth']
const SOFA_KEYS: FieldKey[] = ['sofaShape', 'seats', 'armrests', 'fabric']
const TABLE_KEYS: FieldKey[] = ['thickness', 'color', 'tableShape', 'tableBase', 'legMat', 'seats']
const CABINET_KEYS: FieldKey[] = ['ceiling', 'thickness', 'color', 'doors', 'shelves', 'drawers', 'hanging', 'back', 'dividers', 'front']

/** Fields that belong to a type (all fields when the type is unknown). */
export const keysForType = (t: FurnitureType | null): FieldKey[] =>
  !t ? FIELD_KEYS : [...COMMON_KEYS, ...(t === 'sofa' ? SOFA_KEYS : t === 'table' ? TABLE_KEYS : CABINET_KEYS)]

/** Drop fields that do not belong to the detected type (e.g. fabric on a wardrobe, doors on a sofa). */
export function pruneForType(f: Extracted): Extracted {
  if (!f.type) return f
  const keep = new Set(keysForType(f.type))
  return Object.fromEntries(FIELD_KEYS.map((k) => [k, keep.has(k) ? f[k] : null])) as Extracted
}

const TABLE_SHAPES: [RegExp, TableShape][] = [
  [/oval|ellip|ოვალ/, 'oval'],
  [/round|circular|მრგვალ|წრიულ/, 'round'],
  [/square|კვადრატ/, 'square'],
  [/rectang|მართკუთხ/, 'rect'],
]
const asShape = (v: unknown): TableShape | null => (v === 'rect' || v === 'square' || v === 'round' || v === 'oval' ? v : null)

const FABRIC_WORDS: [RegExp, FabricKey][] = [
  [/green|მწვან/, 'green'],
  [/beige|cream|ბეჟ|კრემისფერ/, 'beige'],
  [/blue|navy|ლურჯ|ცისფერ/, 'blue'],
  [/terracotta|rust|ტერაკოტ|აგურისფერ/, 'terracotta'],
  [/anthracite|charcoal|black|ანტრაციტ|შავ|მუქი ნაცრ/, 'anthracite'],
  [/gr[ae]y|ნაცრისფერ|რუხ/, 'grey'],
]
const asFabric = (v: unknown): FabricKey | null => (typeof v === 'string' && v in FABRICS ? (v as FabricKey) : null)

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
{"type": "wardrobe"|"chest"|"kitchen"|"desk"|"table"|"bookshelf"|"sofa"|null,
 "customer": string|null,
 "height": {"value": number, "unit": "mm"|"cm"|"m"}|null,
 "width": {"value": number, "unit": "mm"|"cm"|"m"}|null,
 "depth": {"value": number, "unit": "mm"|"cm"|"m"}|null,
 "ceiling": {"value": number, "unit": "mm"|"cm"|"m"}|null,
 "thickness": number|null,
 "color": "white"|"grey"|"anthracite"|"oak"|"walnut"|null,
 "doors": integer|null, "shelves": integer|null, "drawers": integer|null,
 "hanging": boolean|null, "back": boolean|null, "dividers": integer|null,
 "front": "open"|"glass"|null,
 "sofaShape": "straight"|"curved"|null, "seats": integer|null, "armrests": "rounded"|"square"|null,
 "fabric": "grey"|"beige"|"green"|"blue"|"anthracite"|"terracotta"|null,
 "tableShape": "rect"|"square"|"round"|"oval"|null, "diameter": {"value": number, "unit": "mm"|"cm"|"m"}|null,
 "tableBase": "legs"|"pedestal"|null, "legMat": "wood"|"metal"|null}
Rules: copy values exactly as written, with the unit as written (bare numbers for sizes = "mm").
"AxBxC" means height x width x depth. thickness = DSP board thickness in mm.
type: wardrobe (კარადა), chest = chest of drawers (კომოდი), kitchen = kitchen base cabinet (სამზარეულოს კარადა), desk = writing/computer desk (საწერი მაგიდა), table = dining table or any other table (მაგიდა, სასადილო მაგიდა), bookshelf (სტელაჟი), sofa (დივანი).
Table only: "AxB" = length x width (put length in "width", width in "depth"); "AxBxC" = length x width x height. tableShape: round = მრგვალი, oval = ოვალური, square = კვადრატული, rect = მართკუთხა. diameter (დიამეტრი) for round tables. seats = number of seats/people (6 ადგილი, 6 კაცზე). tableBase: pedestal = single central column/leg, legs = 4 legs. legMat: wood (ხის), metal (ლითონის/მეტალის). thickness = top thickness in mm.
Sofa only: sofaShape (curved = მრგვალი/მოხრილი), seats = number of seats (e.g. "3-seater", "3 ადგილიანი"), fabric colour (green = მწვანე, beige = ბეჟი, blue = ლურჯი); for a sofa leave "color" null.
back = whether a back panel is wanted (bookshelf), only if stated. dividers = number of vertical dividers, only if stated.
front = "glass" for sliding glass doors (მინის / სრიალა კარები), "open" only if explicitly open; else null.
hanging = true if a hanging rail / clothes hanging section is mentioned, false only if explicitly excluded.
If something is not stated, use null. Never guess, never compute, never invent.
Description:
`

const asColor = (v: unknown): ColorKey | null => (typeof v === 'string' && v in COLORS ? (v as ColorKey) : null)
const asBool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)

async function callGemini(text: string): Promise<{ fields: Extracted; model: string }> {
  const { json, model } = await generateJSON([{ text: PROMPT + text }])
  const j = (json ?? {}) as Record<string, any>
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
  out.front = j.front === 'glass' || j.front === 'open' ? j.front : null
  out.sofaShape = j.sofaShape === 'curved' || j.sofaShape === 'straight' ? j.sofaShape : null
  out.seats = toInt(j.seats)
  out.armrests = j.armrests === 'rounded' || j.armrests === 'square' ? j.armrests : null
  out.fabric = asFabric(j.fabric)
  out.type = typeof j.type === 'string' && j.type in TEMPLATES ? (j.type as FurnitureType) : null
  out.tableShape = asShape(j.tableShape)
  out.tableBase = j.tableBase === 'legs' || j.tableBase === 'pedestal' ? j.tableBase : null
  out.legMat = j.legMat === 'wood' || j.legMat === 'metal' ? j.legMat : null
  const dia = j.diameter ? toMm(j.diameter.value, j.diameter.unit) : null
  if (dia) {
    out.width = out.depth = dia
    out.tableShape ??= 'round'
  }
  if (out.type === 'table' && (out.tableShape === 'round' || out.tableShape === 'square') && out.width) out.depth = out.width
  return { fields: pruneForType(out), model }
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
    // allow one adjective between number and noun: "2 vertical dividers", "2 ვერტიკალური ტიხარი"
    const m = text.match(new RegExp(`(\\d+)\\s*-?\\s*(?:x\\s*)?(?:(?:vertical|internal|adjustable|ვერტიკალური|შიდა)\\s+)?${w}`, 'i')) ?? text.match(new RegExp(`${w}\\s*[:\\-]?\\s*(\\d+)`, 'i'))
    if (m) return Number(m[1])
  }
  return null
}

/** Table sizes: "1600x900" = L×W; "1600x900x750" = L×W×H (a lone 650–800 mm value is the height). */
function tableDims(t: string, out: Extracted) {
  const m = t.match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*[x×*]\\s*(\\d+(?:[.,]\\d+)?)(?:\\s*[x×*]\\s*(\\d+(?:[.,]\\d+)?))?\\s*(mm|cm|m|მმ|სმ|მ)?`))
  if (!m) return
  const raw = [m[1], m[2], m[3]].filter(Boolean).map((x) => Number(x!.replace(',', '.')))
  const u = unitOf(m[4]) ?? (raw.every((x) => x < 300) ? 'cm' : undefined) // "90x90" without a unit = cm for a table
  const v = [m[1], m[2], m[3]].filter(Boolean).map((x) => toMm(x, u)).filter((x): x is number => x !== null)
  const hIdx = v.length === 3 ? v.findIndex((x) => x >= 650 && x <= 800) : -1
  const h = v.length === 3 ? v.splice(hIdx >= 0 ? hIdx : 2, 1)[0] : null
  out.width = v[0] ?? null
  out.depth = v[1] ?? null
  out.height = h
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
  if (out.type === 'table') tableDims(t, out)
  out.height ??= findNum(t, ['height', 'high', 'tall', 'სიმაღლე', 'სიმაღლით'])
  out.width ??= findNum(t, ['length', 'long', 'სიგრძე', 'სიგრძით'])
  out.width ??= findNum(t, ['width', 'wide', 'სიგანე', 'სიგანით'])
  out.depth ??= findNum(t, ['depth', 'deep', 'სიღრმე', 'სიღრმით'])
  out.ceiling = findNum(t, ['ceiling', 'ჭერი', 'ჭერის სიმაღლე', 'ჭერამდე'])
  const th = t.match(/(\d{2})\s*(?:mm|მმ)?\s*(?:dsp|ლამინ|ldsp|დსპ|top|ზედაპირ|დაფ)/i) ?? t.match(/(?:dsp|დსპ)\s*(\d{2})/i)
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
  out.dividers = findCount(t, ['dividers?', 'partitions?', 'ტიხარ', 'ტიხრ'])
  if (/sliding glass|glass doors?|glass front|მინის|მინა|მინით|სრიალა/.test(t)) out.front = 'glass'
  else if (/open front|no doors|ღია თაროებით|კარების გარეშე/.test(t)) out.front = 'open'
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
  // sofa
  if (/curved|round(ed)? sofa|semi-?circular|მრგვალ|მოხრილ|რკალ/.test(t)) out.sofaShape = 'curved'
  else if (/straight|სწორი/.test(t)) out.sofaShape = 'straight'
  out.seats = findCount(t, ['seater', 'seats?', 'people', 'persons?', 'ადგილიანი', 'ადგილი', 'ადგილ', 'კაცზე', 'კაციანი', 'პერსონ'])
  // dining table
  out.tableShape = TABLE_SHAPES.find(([re]) => re.test(t))?.[1] ?? null
  if (/pedestal|central (leg|column)|single leg|one leg|ცენტრალურ|ერთ ფეხზე|ერთფეხა/.test(t)) out.tableBase = 'pedestal'
  else if (/\blegs\b|ფეხით|ფეხზე|ფეხები/.test(t)) out.tableBase = 'legs'
  if (/metal|steel|ლითონ|მეტალ|რკინ/.test(t)) out.legMat = 'metal'
  else if (/wood(en)? leg|solid wood|ხის ფეხ|ხის/.test(t)) out.legMat = 'wood'
  if (out.type === 'table') {
    const dia = findNum(t, ['diameter', 'ø', 'დიამეტრით', 'დიამეტრი'])
    if (dia) {
      out.width = out.depth = dia
      out.tableShape ??= 'round'
    }
    if ((out.tableShape === 'round' || out.tableShape === 'square') && out.width) out.depth = out.width
  }
  if (/square arm|კვადრატული სახელურ|სწორკუთხა სახელურ/.test(t)) out.armrests = 'square'
  else if (/round(ed)? arm|მომრგვალებული სახელურ/.test(t)) out.armrests = 'rounded'
  out.fabric = FABRIC_WORDS.find(([re]) => re.test(t))?.[1] ?? null
  return pruneForType(out)
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))

export async function analyzeDescription(text: string): Promise<AnalyzeResult> {
  if (!hasKey()) return { fields: regexParse(text), mode: 'demo', note: 'No API key — demo parser used.' }
  try {
    return { ...(await callGemini(text)), mode: 'gemini' }
  } catch (e) {
    return { fields: regexParse(text), mode: 'demo', note: `AI error: ${errMsg(e)} — demo parser used.` }
  }
}

/* ---------- Photo analysis ---------- */

export interface PhotoResult {
  mode: 'gemini' | 'demo'
  model?: string
  imageUrl: string
  /** What the model says the object is (e.g. "wardrobe", "sofa"). */
  object: string | null
  /** false → unsupported furniture type; the form must stay unchanged. */
  supported: boolean
  fields: Extracted
  mirror: boolean | null
  hinged: boolean
  /** Approximate proportions height : width : depth — never absolute sizes. */
  ratio: { h: number; w: number; d: number } | null
  notes: string[]
  note?: string
}

const PHOTO_PROMPT = `You see a photo of a piece of furniture, plus an optional employee description (Georgian or English).
Return ONLY JSON with exactly these keys:
{"object": string (short English name of the main object, e.g. "wardrobe", "sofa"),
 "type": "wardrobe"|"chest"|"kitchen"|"desk"|"table"|"bookshelf"|"sofa"|"other",
 "doors": integer|null, "drawers": integer|null, "shelves": integer|null, "dividers": integer|null,
 "hanging": boolean|null, "front": "open"|"hinged"|"sliding_glass"|null, "mirror": boolean|null,
 "color": "white"|"grey"|"anthracite"|"oak"|"walnut"|null,
 "sofaShape": "straight"|"curved"|null, "seats": integer|null, "armrests": "rounded"|"square"|null,
 "fabric": "grey"|"beige"|"green"|"blue"|"anthracite"|"terracotta"|null,
 "tableShape": "rect"|"square"|"round"|"oval"|null, "tableBase": "legs"|"pedestal"|null, "legMat": "wood"|"metal"|null,
 "ratio": {"h": number, "w": number, "d": number}|null}
Rules:
- type: chest = chest of drawers; kitchen = kitchen base cabinet; bookshelf = shelving unit / bookcase; sofa = upholstered sofa/couch; "other" for anything else (bed, chair, armchair, table lamp, ...).
- table = dining/kitchen table (desk = writing desk). Table only: tableShape, tableBase (pedestal = one central column), legMat, color = top colour.
- Sofa only: sofaShape, seats (seat cushions / places), armrests, fabric = closest colour; doors/shelves/color = null.
- Count only what is clearly visible. Not visible or unsure = null. Never guess.
- shelves = total visible shelves; dividers = vertical internal partitions; hanging = clothes rail visible.
- front: open (no doors), hinged (swing doors), sliding_glass (sliding glass doors).
- color = closest listed option.
- ratio = approximate proportions height : width : depth as relative numbers. NEVER output millimetres, centimetres or any absolute size.
Employee description: `

const RATIO_MAX = 20
const posNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= RATIO_MAX * 10 ? v : null)
const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 30 ? v : null)

export async function analyzePhoto(file: File, description: string): Promise<PhotoResult> {
  return analyzeImage(await resizeImage(file, 1024), description) // resize throws for non jpg/png
}

/** Analyse an already-resized image (base64 JPEG/PNG). */
export async function analyzeImage(img: { base64: string; dataUrl: string; mimeType: string }, description: string): Promise<PhotoResult> {
  const demo = (note: string): PhotoResult => ({
    mode: 'demo', imageUrl: img.dataUrl, object: null, supported: true, fields: regexParse(description),
    mirror: null, hinged: false, ratio: null, notes: [], note,
  })
  if (!hasKey()) return demo('Photo not analysed: no API key. Fields below come from the description (demo parser).')
  try {
    const { json, model } = await generateJSON([{ inlineData: { mimeType: img.mimeType, data: img.base64 } }, { text: PHOTO_PROMPT + (description.trim() || '(none)') }])
    const j = (json ?? {}) as Record<string, any>
    const object = typeof j.object === 'string' && j.object.trim() ? j.object.trim().slice(0, 40) : null
    const type = typeof j.type === 'string' && j.type in TEMPLATES ? (j.type as FurnitureType) : null
    const fields = empty() // only structure/colour from a photo — never dimensions
    fields.type = type
    fields.doors = count(j.doors)
    fields.drawers = count(j.drawers)
    fields.shelves = count(j.shelves)
    fields.dividers = count(j.dividers)
    fields.hanging = asBool(j.hanging)
    fields.color = asColor(j.color)
    fields.sofaShape = j.sofaShape === 'curved' || j.sofaShape === 'straight' ? j.sofaShape : null
    fields.seats = count(j.seats)
    fields.armrests = j.armrests === 'rounded' || j.armrests === 'square' ? j.armrests : null
    fields.fabric = asFabric(j.fabric)
    fields.tableShape = asShape(j.tableShape)
    fields.tableBase = j.tableBase === 'legs' || j.tableBase === 'pedestal' ? j.tableBase : null
    fields.legMat = j.legMat === 'wood' || j.legMat === 'metal' ? j.legMat : null
    if (type === 'table') fields.seats = null // chairs in a photo are not the order's seat count
    const notes: string[] = []
    if (j.front === 'sliding_glass') fields.front = 'glass'
    else if (j.front === 'open') fields.front = 'open'
    const hinged = j.front === 'hinged'
    if (hinged && type === 'bookshelf') notes.push('Hinged doors on a bookshelf are not supported yet — front left as is.')
    if (type === 'bookshelf' && fields.shelves !== null) {
      const per = Math.round(fields.shelves / ((fields.dividers ?? 0) + 1))
      notes.push(`${fields.shelves} shelves seen → ${per} per section.`)
      fields.shelves = per
    }
    const mirror = asBool(j.mirror)
    if (mirror) notes.push('Mirror detected — not modelled yet; add it to the order note.')
    const r = j.ratio && typeof j.ratio === 'object' ? j.ratio : null
    const ratio = r && posNum(r.h) && posNum(r.w) && posNum(r.d) ? { h: r.h, w: r.w, d: r.d } : null
    return { mode: 'gemini', model, imageUrl: img.dataUrl, object, supported: type !== null, fields: pruneForType(fields), mirror: type === 'sofa' || type === 'table' ? null : mirror, hinged: hinged && type !== 'sofa' && type !== 'table', ratio, notes }
  } catch (e) {
    return demo(`AI error: ${errMsg(e)} — photo not analysed; fields from the description (demo parser).`)
  }
}

/** Dimensions suggested from the photo ratio, anchored on a known height. Labelled "estimated — measure on site". */
export function estimateFromRatio(ratio: { h: number; w: number; d: number }, height: number) {
  const r10 = (v: number) => Math.round(v / 10) * 10
  return { height: r10(height), width: r10((height * ratio.w) / ratio.h), depth: r10((height * ratio.d) / ratio.h) }
}
