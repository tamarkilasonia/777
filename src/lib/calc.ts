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
  const parts = tpl.getParts(c)
  const plan = packParts(parts, 'DSP')
  const dspArea = area(parts, 'DSP')
  const hdfArea = area(parts, 'HDF')
  const glassArea = area(parts, 'Glass')
  const edgeM = (parts.reduce((s, p) => s + p.edgePerPiece * p.qty, 0) / 1000) * EDGE_ALLOWANCE
  const hardware = tpl.getHardware(c).filter((h) => h.qty > 0)
  const count = (k: HardwareItem['price']) => hardware.filter((h) => h.price === k).reduce((s, h) => s + h.qty, 0)
  const hinges = count('hinge')
  const handles = count('handle')
  const slides = count('slide')
  const trackM = count('track')

  const dspBilled = plan.sheetCount * SHEET_AREA_M2
  const lines: CostLine[] = [
    { label: `DSP ${c.thickness} mm — ${plan.sheetCount} sheet(s)`, qty: r2(dspBilled), unit: 'm²', price: prices.dsp, total: dspBilled * prices.dsp },
    { label: 'HDF 3 mm (backs, drawer bottoms)', qty: r2(hdfArea), unit: 'm²', price: prices.hdf, total: hdfArea * prices.hdf },
    { label: 'Edge banding (+10%)', qty: r2(edgeM), unit: 'm', price: prices.edge, total: edgeM * prices.edge },
    { label: 'Hinges', qty: hinges, unit: 'pc', price: prices.hinge, total: hinges * prices.hinge },
    { label: 'Handles', qty: handles, unit: 'pc', price: prices.handle, total: handles * prices.handle },
    { label: 'Drawer slides', qty: slides, unit: 'pair', price: prices.slide, total: slides * prices.slide },
    { label: 'Glass 4 mm (illustrative)', qty: r2(glassArea), unit: 'm²', price: prices.glass, total: glassArea * prices.glass },
    { label: 'Aluminium track (illustrative)', qty: r2(trackM), unit: 'm', price: prices.track, total: trackM * prices.track },
    // upholstered (rough, illustrative)
    ...(['plywood', 'foam', 'fabric', 'leg'] as const).map((k) => {
      const item = hardware.find((h) => h.price === k)
      const qty = count(k)
      const label = { plywood: 'Plywood frame (rough)', foam: 'Foam (rough)', fabric: 'Fabric +15% waste (rough)', leg: 'Legs' }[k]
      return { label, qty: k === 'foam' ? Math.round(qty * 1000) / 1000 : r2(qty), unit: item?.unit ?? '', price: prices[k], total: qty * prices[k] }
    }),
    // dining table base (bought parts)
    ...(['tableLegWood', 'tableLegMetal', 'pedestal'] as const).map((k) => {
      const qty = count(k)
      const label = { tableLegWood: 'Table legs (wood)', tableLegMetal: 'Table legs (metal)', pedestal: 'Pedestal (column + base disc)' }[k]
      return { label, qty, unit: 'pc', price: prices[k], total: qty * prices[k] }
    }),
  ].filter((l) => l.qty > 0)
  const total = lines.reduce((s, l) => s + l.total, 0)

  return { parts, plan, dspArea, hdfArea, glassArea, edgeM, hinges, handles, slides, hardware, lines, total }
}

export const gel = (v: number) => `${v.toLocaleString('en-US', { maximumFractionDigits: 0 })} GEL`
