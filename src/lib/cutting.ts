import type { Part } from '../types'

/*
 * Simplified cutting layout: shelf (strip) packing, which is guillotine-compatible
 * (every strip is one full-length cut, every piece one cross cut).
 * Rotation allowed (grain direction ignored). Not an industrial optimizer.
 */
export const SHEET_L = 2800
export const SHEET_W = 2070
export const KERF = 4
export const SHEET_AREA_M2 = (SHEET_L * SHEET_W) / 1e6

export interface Placement {
  x: number
  y: number
  w: number
  h: number
  label: string
  dims: string
  rotated: boolean
}

interface Strip {
  y: number
  h: number
  usedW: number
}

export interface SheetLayout {
  placements: Placement[]
  strips: Strip[]
  usedH: number
}

export interface CutPlan {
  sheets: SheetLayout[]
  sheetCount: number
  usedArea: number // m2
  totalArea: number // m2
  wasteArea: number // m2
  utilization: number // 0..1
  oversize: string[]
}

interface Piece {
  w: number // along sheet length
  h: number // along sheet width
  label: string
  dims: string
}

export function packParts(parts: Part[], material: Part['material'] = 'DSP'): CutPlan {
  const pieces: Piece[] = []
  const oversize: string[] = []
  for (const p of parts) {
    if (p.material !== material) continue
    const long = Math.max(p.L, p.W)
    const short = Math.min(p.L, p.W)
    for (let i = 0; i < p.qty; i++) {
      const dims = `${p.L}×${p.W}`
      if (long <= SHEET_L && short <= SHEET_W) pieces.push({ w: long, h: short, label: p.name, dims })
      else if (long <= SHEET_W && short <= SHEET_L) pieces.push({ w: short, h: long, label: p.name, dims })
      else {
        oversize.push(`${p.name} ${dims}`)
        break
      }
    }
  }
  // Try a few orderings, keep the one with fewest sheets (then emptiest last sheet).
  const orders: ((a: Piece, b: Piece) => number)[] = [
    (a, b) => b.h - a.h || b.w - a.w,
    (a, b) => b.w - a.w || b.h - a.h,
    (a, b) => b.w * b.h - a.w * a.h,
  ]
  let sheets: SheetLayout[] = []
  let bestScore = Infinity
  for (const order of orders) {
    const s = shelfPack([...pieces].sort(order))
    const last = s[s.length - 1]
    const score = s.length * 1e9 + (last ? last.placements.reduce((a, p) => a + p.w * p.h, 0) / 1e3 : 0)
    if (score < bestScore) {
      bestScore = score
      sheets = s
    }
  }
  return finish(pieces, sheets, oversize)
}

function shelfPack(pieces: Piece[]): SheetLayout[] {
  const sheets: SheetLayout[] = []
  for (const p of pieces) {
    // 1) best-fit into an existing strip (either orientation)
    let best: { sheet: SheetLayout; strip: Strip; w: number; h: number; rot: boolean; slack: number } | null = null
    for (const sheet of sheets) {
      for (const strip of sheet.strips) {
        for (const [w, h, rot] of [[p.w, p.h, false], [p.h, p.w, true]] as const) {
          if (h <= strip.h && strip.usedW + w <= SHEET_L) {
            const slack = strip.h - h
            if (!best || slack < best.slack) best = { sheet, strip, w, h, rot, slack }
          }
        }
      }
    }
    if (best) {
      best.sheet.placements.push({ x: best.strip.usedW, y: best.strip.y, w: best.w, h: best.h, label: p.label, dims: p.dims, rotated: best.rot })
      best.strip.usedW += best.w + KERF
      continue
    }
    // 2) open a new strip on a sheet with room, else a new sheet
    let sheet = sheets.find((s) => s.usedH + p.h <= SHEET_W)
    if (!sheet) {
      sheet = { placements: [], strips: [], usedH: 0 }
      sheets.push(sheet)
    }
    const strip: Strip = { y: sheet.usedH, h: p.h, usedW: p.w + KERF }
    sheet.strips.push(strip)
    sheet.usedH += p.h + KERF
    sheet.placements.push({ x: 0, y: strip.y, w: p.w, h: p.h, label: p.label, dims: p.dims, rotated: false })
  }
  return sheets
}

function finish(pieces: Piece[], sheets: SheetLayout[], oversize: string[]): CutPlan {

  const usedArea = pieces.reduce((s, p) => s + p.w * p.h, 0) / 1e6
  const totalArea = sheets.length * SHEET_AREA_M2
  return {
    sheets,
    sheetCount: sheets.length,
    usedArea,
    totalArea,
    wasteArea: Math.max(0, totalArea - usedArea),
    utilization: totalArea ? usedArea / totalArea : 0,
    oversize,
  }
}
