import type { Part, Prices, WardrobeConfig } from '../types'
import { packParts, SHEET_AREA_M2, SHEET_W, type CutPlan } from './cutting'

/*
 * Deterministic construction model (no AI). One fixed construction:
 * - All dimensions in mm. Origin: left outer edge (x), floor (y), back (z).
 * - `depth` = carcass depth incl. the 3 mm HDF back; DSP panels are depth - 3.
 *   Overlay doors sit in front of the carcass (add t to the total depth).
 * - Sides run full height. Top and bottom sit BETWEEN the sides.
 * - Back: 3 mm HDF nailed on the rear, 2 mm smaller than the carcass on each edge;
 *   split into several pieces if wider than an HDF sheet.
 * - Dividers = ceil(doors/2) - 1, full height between top and bottom.
 * - Section widths are proportional to the number of doors in each section
 *   (2 doors per section, the last one gets the remainder).
 * - Hanging section (if enabled) = the LAST section: a rail, no shelves.
 * - Shelves are spread evenly over non-hanging sections, set back 20 mm,
 *   1 mm clearance per side, evenly spaced vertically.
 * - Drawers sit at the bottom of the FIRST section (internal, behind the doors),
 *   200 mm pitch, 190 mm fronts, 150 mm boxes, 13 mm slide clearance per side.
 * - Overlay doors: 2 mm gaps between doors, 1 mm reveal at outer edges,
 *   2 mm top and bottom.
 * - Edge banding: visible front edges of the carcass, all 4 edges of doors and
 *   drawer fronts, top edge of drawer boxes; +10% trimming allowance.
 * - DSP is billed by full sheets (as workshops buy them); HDF by area.
 */

export const BACK_T = 3
export const DRAWER_PITCH = 200
export const DRAWER_FRONT_H = 190
export const DRAWER_BOX_H = 150
export const SLIDE_CLEAR = 13
export const SHELF_SETBACK = 20
export const RAIL_DROP = 60
export const DOOR_GAP = 2
export const EDGE_ALLOWANCE = 1.1

export interface Section {
  index: number
  x0: number
  width: number
  doors: number
  hanging: boolean
  drawers: number
  zoneBottom: number // y where the free space starts (above drawers)
  shelfYs: number[] // bottom face y of each shelf
}

export interface Layout {
  H: number
  W: number
  D: number
  t: number
  carcD: number
  innerW: number
  sections: Section[]
  dividerXs: number[]
  doors: { x0: number; width: number }[]
  doorH: number
  railY: number
  shelvesDropped: number
  slideLen: number
}

export function hingesPerDoor(doorH: number): number {
  return doorH <= 900 ? 2 : doorH <= 1600 ? 3 : doorH <= 2000 ? 4 : 5
}

export function buildLayout(c: WardrobeConfig): Layout {
  const { height: H, width: W, depth: D, thickness: t } = c
  const carcD = D - BACK_T
  const innerW = W - 2 * t
  const nd = Math.max(0, Math.ceil(c.doors / 2) - 1)
  const nSec = nd + 1
  const base = Math.floor(c.doors / nSec)
  const rem = c.doors % nSec
  const dps = Array.from({ length: nSec }, (_, i) => base + (i < rem ? 1 : 0))
  const clear = innerW - nd * t

  const sections: Section[] = []
  const dividerXs: number[] = []
  let x = t
  for (let i = 0; i < nSec; i++) {
    const width = (clear * dps[i]) / c.doors
    const drawers = i === 0 ? c.drawers : 0
    sections.push({
      index: i,
      x0: x,
      width,
      doors: dps[i],
      hanging: c.hanging && i === nSec - 1,
      drawers,
      zoneBottom: drawers > 0 ? t + drawers * DRAWER_PITCH : t,
      shelfYs: [],
    })
    x += width
    if (i < nd) {
      dividerXs.push(x)
      x += t
    }
  }

  const shelfSecs = sections.filter((s) => !s.hanging)
  const shelvesDropped = shelfSecs.length ? 0 : c.shelves
  shelfSecs.forEach((s, i) => {
    const n = Math.floor(c.shelves / shelfSecs.length) + (i < c.shelves % shelfSecs.length ? 1 : 0)
    const top = H - t
    for (let k = 0; k < n; k++) s.shelfYs.push(s.zoneBottom + ((top - s.zoneBottom) * (k + 1)) / (n + 1) - t / 2)
  })

  const doorW = (W - 2 * 1 - DOOR_GAP * (c.doors - 1)) / c.doors
  const doors = Array.from({ length: c.doors }, (_, i) => ({ x0: 1 + i * (doorW + DOOR_GAP), width: doorW }))
  const slideLen = Math.min(600, Math.max(250, Math.floor((carcD - SHELF_SETBACK) / 50) * 50))

  return { H, W, D, t, carcD, innerW, sections, dividerXs, doors, doorH: H - 2 * DOOR_GAP, railY: H - t - RAIL_DROP, shelvesDropped, slideLen }
}

export function buildParts(c: WardrobeConfig, L: Layout = buildLayout(c)): Part[] {
  const parts: Part[] = []
  const t = L.t
  const add = (name: string, qty: number, len: number, wid: number, th: number, material: Part['material'], edge: (l: number, w: number) => number, edgeNote: string) => {
    if (qty <= 0) return
    const l = Math.round(len)
    const w = Math.round(wid)
    parts.push({ id: String(parts.length + 1), name, qty, L: l, W: w, t: th, material, edgePerPiece: edge(l, w), edgeNote })
  }
  const front = (l: number) => l
  const all = (l: number, w: number) => 2 * (l + w)
  const none = () => 0

  add('Side panel', 2, L.H, L.carcD, t, 'DSP', front, '1 long')
  add('Top', 1, L.innerW, L.carcD, t, 'DSP', front, '1 long')
  add('Bottom', 1, L.innerW, L.carcD, t, 'DSP', front, '1 long')
  add('Divider', L.dividerXs.length, L.H - 2 * t, L.carcD, t, 'DSP', front, '1 long')

  // Shelves grouped by identical size
  const shelfGroups = new Map<number, number>()
  for (const s of L.sections) if (s.shelfYs.length) {
    const len = Math.round(s.width - 2)
    shelfGroups.set(len, (shelfGroups.get(len) ?? 0) + s.shelfYs.length)
  }
  for (const [len, qty] of shelfGroups) add('Shelf', qty, len, L.carcD - SHELF_SETBACK, t, 'DSP', front, '1 long')

  add('Door', L.doors.length, L.doorH, L.doors[0].width, t, 'DSP', all, 'all 4')

  const s0 = L.sections[0]
  const n = s0.drawers
  add('Drawer front', n, s0.width - 4, DRAWER_FRONT_H, t, 'DSP', all, 'all 4')
  add('Drawer side', 2 * n, L.slideLen, DRAWER_BOX_H, t, 'DSP', front, '1 long')
  add('Drawer back', n, s0.width - 2 * SLIDE_CLEAR - 2 * t, DRAWER_BOX_H, t, 'DSP', front, '1 long')
  add('Drawer bottom', n, s0.width - 2 * SLIDE_CLEAR, L.slideLen, BACK_T, 'HDF', none, '—')

  const backPieces = Math.ceil((L.W - 4) / SHEET_W)
  add(backPieces > 1 ? 'Back panel (split)' : 'Back panel', backPieces, L.H - 4, (L.W - 4) / backPieces, BACK_T, 'HDF', none, '—')
  return parts
}

export interface CostLine {
  label: string
  qty: number
  unit: string
  price: number
  total: number
}

export interface HardwareItem {
  name: string
  qty: number
  unit: string
  priced: boolean
}

export interface Estimate {
  layout: Layout
  parts: Part[]
  plan: CutPlan
  dspArea: number
  hdfArea: number
  edgeM: number
  hinges: number
  handles: number
  slides: number
  hardware: HardwareItem[]
  lines: CostLine[]
  total: number
}

const area = (parts: Part[], m: Part['material']) => parts.filter((p) => p.material === m).reduce((s, p) => s + (p.L * p.W * p.qty) / 1e6, 0)
const r2 = (v: number) => Math.round(v * 100) / 100

export function estimate(c: WardrobeConfig, prices: Prices): Estimate {
  const layout = buildLayout(c)
  const parts = buildParts(c, layout)
  const plan = packParts(parts, 'DSP')
  const dspArea = area(parts, 'DSP')
  const hdfArea = area(parts, 'HDF')
  const edgeM = (parts.reduce((s, p) => s + p.edgePerPiece * p.qty, 0) / 1000) * EDGE_ALLOWANCE
  const hinges = layout.doors.length * hingesPerDoor(layout.doorH)
  const handles = layout.doors.length + c.drawers // drawers are internal, each gets a handle
  const slides = c.drawers
  const shelves = layout.sections.reduce((s, x) => s + x.shelfYs.length, 0)
  const hanging = layout.sections.find((s) => s.hanging)

  const hardware: HardwareItem[] = [
    { name: `Hinge, 110° clip-on (${hingesPerDoor(layout.doorH)} per door)`, qty: hinges, unit: 'pc', priced: true },
    { name: 'Handle', qty: handles, unit: 'pc', priced: true },
    { name: `Drawer slides ${layout.slideLen} mm`, qty: slides, unit: 'pair', priced: true },
    { name: 'Hanging rail Ø25', qty: hanging ? r2(hanging.width / 1000) : 0, unit: 'm', priced: false },
    { name: 'Rail holders', qty: hanging ? 2 : 0, unit: 'pc', priced: false },
    { name: 'Shelf supports', qty: shelves * 4, unit: 'pc', priced: false },
    { name: 'Confirmat screws 7×50', qty: 8 + layout.dividerXs.length * 4 + c.drawers * 4, unit: 'pc', priced: false },
    { name: 'Back panel nails', qty: Math.ceil((2 * (c.height + c.width)) / 120), unit: 'pc', priced: false },
  ].filter((h) => h.qty > 0)

  const dspBilled = plan.sheetCount * SHEET_AREA_M2
  const lines: CostLine[] = [
    { label: `DSP ${c.thickness} mm — ${plan.sheetCount} sheet(s)`, qty: r2(dspBilled), unit: 'm²', price: prices.dsp, total: dspBilled * prices.dsp },
    { label: 'HDF 3 mm (back, drawer bottoms)', qty: r2(hdfArea), unit: 'm²', price: prices.hdf, total: hdfArea * prices.hdf },
    { label: 'Edge banding (+10%)', qty: r2(edgeM), unit: 'm', price: prices.edge, total: edgeM * prices.edge },
    { label: 'Hinges', qty: hinges, unit: 'pc', price: prices.hinge, total: hinges * prices.hinge },
    { label: 'Handles', qty: handles, unit: 'pc', price: prices.handle, total: handles * prices.handle },
    { label: 'Drawer slides', qty: slides, unit: 'pair', price: prices.slide, total: slides * prices.slide },
  ].filter((l) => l.qty > 0)
  const total = lines.reduce((s, l) => s + l.total, 0)

  return { layout, parts, plan, dspArea, hdfArea, edgeM, hinges, handles, slides, hardware, lines, total }
}

export const gel = (v: number) => `${v.toLocaleString('en-US', { maximumFractionDigits: 0 })} GEL`
