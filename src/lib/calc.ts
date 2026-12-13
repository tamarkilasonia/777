import { T } from '../i18n'
import type { FurnitureConfig, Part, Prices } from '../types'
import { getTemplate } from '../templates'
import type { HardwareItem } from '../templates/types'
import { packParts, SHEET_AREA_M2, type CutPlan } from './cutting'

/*
 * Shared, deterministic estimate for every furniture type (no AI).
 * The template supplies parts + hardware; this file does areas, edge banding,
 * cutting and cost.
 * - Edge banding: per-part edges from the template, +10% trimming allowance.
 * - DSP is billed by full sheets (as workshops buy them); HDF by area.
 */
export const EDGE_ALLOWANCE = 1.1

export interface CostLine {
  key?: string // stable id (dsp, hdf, …) — labels are translated
  label: string
  qty: number
  unit: string
  price: number
  total: number
}

export interface Estimate {
  parts: Part[]
  plan: CutPlan
  dspArea: number
  hdfArea: number
  glassArea: number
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

export function estimate(c: FurnitureConfig, prices: Prices): Estimate {
  const tpl = getTemplate(c.type)
  // quantity: every unit's parts and hardware go into one estimate (and one nested cutting plan)
  const q = Math.max(1, Math.round(c.quantity) || 1)
  const parts = tpl.getParts(c).map((p) => ({ ...p, qty: p.qty * q }))
  const plan = packParts(parts, 'DSP')
  const dspArea = area(parts, 'DSP')
  const hdfArea = area(parts, 'HDF')
  const glassArea = area(parts, 'Glass')
  const edgeM = (parts.reduce((s, p) => s + p.edgePerPiece * p.qty, 0) / 1000) * EDGE_ALLOWANCE
  const hardware = tpl.getHardware(c).filter((h) => h.qty > 0).map((h) => ({ ...h, qty: Math.round(h.qty * q * 1000) / 1000 }))
  const count = (k: HardwareItem['price']) => hardware.filter((h) => h.price === k).reduce((s, h) => s + h.qty, 0)
  const hinges = count('hinge')
  const handles = count('handle')
  const slides = count('slide')
  const trackM = count('track')

  const dspBilled = plan.sheetCount * SHEET_AREA_M2
  const lines: CostLine[] = [
    { key: 'dsp', label: T.lines.dsp(c.thickness, plan.sheetCount), qty: r2(dspBilled), unit: T.u.m2, price: prices.dsp, total: dspBilled * prices.dsp },
    { key: 'hdf', label: T.lines.hdf, qty: r2(hdfArea), unit: T.u.m2, price: prices.hdf, total: hdfArea * prices.hdf },
    { label: T.lines.edge, qty: r2(edgeM), unit: T.u.m, price: prices.edge, total: edgeM * prices.edge },
    { label: T.lines.hinges, qty: hinges, unit: T.u.pc, price: prices.hinge, total: hinges * prices.hinge },
    { label: T.lines.handles, qty: handles, unit: T.u.pc, price: prices.handle, total: handles * prices.handle },
    { label: T.lines.slides, qty: slides, unit: T.u.pair, price: prices.slide, total: slides * prices.slide },
    { label: T.lines.glass, qty: r2(glassArea), unit: T.u.m2, price: prices.glass, total: glassArea * prices.glass },
    { label: T.lines.track, qty: r2(trackM), unit: T.u.m, price: prices.track, total: trackM * prices.track },
    // upholstered (rough, illustrative)
    ...(['plywood', 'foam', 'fabric', 'leg'] as const).map((k) => {
      const item = hardware.find((h) => h.price === k)
      const qty = count(k)
      const label = T.lines[k]
      return { label, qty: k === 'foam' ? Math.round(qty * 1000) / 1000 : r2(qty), unit: item?.unit ?? '', price: prices[k], total: qty * prices[k] }
    }),
    // dining table base (bought parts)
    ...(['tableLegWood', 'tableLegMetal', 'pedestal'] as const).map((k) => {
      const qty = count(k)
      const label = T.lines[k]
      return { label, qty, unit: T.u.pc, price: prices[k], total: qty * prices[k] }
    }),
  ].filter((l) => l.qty > 0)
  const total = lines.reduce((s, l) => s + l.total, 0)

  return { parts, plan, dspArea, hdfArea, glassArea, edgeM, hinges, handles, slides, hardware, lines, total }
}

export const gel = (v: number) => T.money(v.toLocaleString('en-US', { maximumFractionDigits: 0 }))
