import { T as Tx } from '../i18n'
import type { FurnitureConfig, TableShape } from '../types'
import type { Check, CylShape, HardwareItem, Mat, Shape, Template } from './types'
import { box, partList } from './common'

/*
 * Dining table (სასადილო მაგიდა). width = length L, depth = width W (round: diameter, W = L).
 * - Top: cut from a rectangular DSP blank (bounding box L × W), then to shape (CNC / jigsaw).
 * - Edge banding = perimeter (rect 2(L+W), circle πD, ellipse Ramanujan) — flexible band on curves.
 * - Base: 4 legs (wood / metal, bought, priced per leg), optional apron (DSP rails between the legs),
 *   or a pedestal (centre column + base disc) for round / oval tops.
 * - Seat capacity = perimeter / 600 mm per seat.
 */
const SEAT_W = 600 // mm of perimeter per seat
const MAX_SPAN = 1200 // unsupported top between legs without an apron
const LEG = { wood: 60, metal: 50 } // leg section mm
const INSET = 60 // leg distance from the top edge (rect / square)
const ELLIPSE_K = 0.6 // round / oval: leg centres at ±0.6 of the semi-axes (inside the top)
const APRON_H = 80
const COLUMN_R = 50
const DISC_H = 25

const curved = (s: TableShape) => s === 'round' || s === 'oval'
const square = (s: TableShape) => s === 'round' || s === 'square'
const r10up = (v: number) => Math.ceil(v / 10) * 10

/** Ellipse perimeter, Ramanujan's approximation (exact for a circle). */
export const ellipsePerimeter = (L: number, W: number) => {
  const a = L / 2
  const b = W / 2
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))
}

export function perimeter(shape: TableShape, L: number, W: number) {
  if (shape === 'round') return Math.PI * L
  if (shape === 'oval') return ellipsePerimeter(L, W)
  if (shape === 'square') return 4 * L
  return 2 * (L + W)
}

/** Smallest size (10 mm steps) that seats `seats` people; W kept for rect / oval. */
function minSize(shape: TableShape, seats: number, W: number): { width: number; depth: number } {
  const P = seats * SEAT_W
  if (shape === 'round') { const d = r10up(P / Math.PI); return { width: d, depth: d } }
  if (shape === 'square') { const s = r10up(P / 4); return { width: s, depth: s } }
  if (shape === 'rect') return { width: Math.max(W, r10up(P / 2 - W)), depth: W }
  let L = W // oval: smallest L ≥ W with perimeter ≥ P
  while (ellipsePerimeter(L, W) < P && L < 5000) L += 10
  return { width: L, depth: W }
}

function layout(c: FurnitureConfig) {
  const shape = c.tableShape
  const L = c.width
  const W = square(shape) ? L : c.depth
  const t = c.thickness
  const pedestal = c.tableBase === 'pedestal' && curved(shape)
  const leg = LEG[c.legMat]
  const legH = c.height - t
  // leg centres relative to the table centre
  const X = curved(shape) ? (ELLIPSE_K * L) / 2 : L / 2 - INSET - leg / 2
  const Z = curved(shape) ? (ELLIPSE_K * W) / 2 : W / 2 - INSET - leg / 2
  const span = Math.max(2 * X, 2 * Z) - leg // clear distance between adjacent legs
  const apron = c.apron && !pedestal
  const P = perimeter(shape, L, W)
  const capacity = Math.floor(P / SEAT_W)
  return { shape, L, W, t, pedestal, leg, legH, X, Z, span, apron, P, capacity }
}

const SHAPE_LABEL: Record<TableShape, string> = Tx.table.shapes
const PRESETS: Record<TableShape, { width: number; depth: number }> = {
  rect: { width: 1600, depth: 900 },
  square: { width: 900, depth: 900 },
  round: { width: 1200, depth: 1200 },
  oval: { width: 1800, depth: 1000 },
}

const cyl = (cx: number, y: number, cz: number, rx: number, rz: number, h: number, mat: Mat): CylShape => ({ kind: 'cyl', cx, y, cz, rx, rz, h, mat })

export const table: Template = {
  id: 'table',
  label: Tx.types.table,
  labelKa: Tx.types.table,
  keywords: /dining|\btable\b|მაგიდ|სასადილო/,
  defaults: { height: 750, width: 1600, depth: 900, thickness: 18, tableShape: 'rect', tableBase: 'legs', legMat: 'wood', apron: true, seats: 6, baseDia: 600, doors: 0, shelves: 0, drawers: 0, hanging: false, back: false, dividers: 0, front: 'open' },
  fields: ['height', 'width', 'depth', 'tableShape', 'tableBase', 'legMat', 'apron', 'baseDia', 'seats'],
  fieldLabels: (c) => ({
    width: c.tableShape === 'round' ? Tx.table.labels.diameter : c.tableShape === 'square' ? Tx.table.labels.side : Tx.table.labels.length,
    depth: Tx.table.labels.width,
    thickness: Tx.table.labels.thickness,
    seats: Tx.table.labels.seats,
  }),
  hideDepth: (c) => square(c.tableShape),
  thicknesses: [18, 25],
  optionsTitle: Tx.table.optionsTitle,
  limits: { height: [650, 800], width: [600, 2800], depth: [600, 2000], seats: [2, 16], baseDia: [300, 900] },

  sanitize(c) {
    const out = { ...c }
    if (!['rect', 'square', 'round', 'oval'].includes(out.tableShape)) out.tableShape = 'rect'
    if (out.tableBase !== 'pedestal' || !curved(out.tableShape)) out.tableBase = 'legs'
    if (out.legMat !== 'metal') out.legMat = 'wood'
    if (typeof out.apron !== 'boolean') out.apron = true
    if (![18, 25].includes(out.thickness)) out.thickness = 18
    if (square(out.tableShape)) out.depth = out.width
    return out
  },

  adjust(c, patch) {
    const out = { ...patch }
    const shape = out.tableShape ?? c.tableShape
    if (out.tableShape && out.tableShape !== c.tableShape) {
      out.width ??= PRESETS[shape].width
      out.depth ??= PRESETS[shape].depth
      if (!curved(shape)) out.tableBase = 'legs'
    }
    if (square(shape) && out.width !== undefined) out.depth = out.width
    return out
  },

  getParts(c) {
    const T = layout(c)
    const { list, add } = partList()
    add(!curved(T.shape) ? Tx.table.top : Tx.table.blank, 1, T.L, T.W, T.t, 'DSP', 'none')
    const top = list[list.length - 1]
    top.edgePerPiece = Math.round(T.P)
    top.edgeNote = curved(T.shape) ? Tx.table.edgeCurved : Tx.common.edge.all
    if (T.apron) {
      add(Tx.table.apronLong, 2, 2 * T.X - T.leg, APRON_H, T.t)
      add(Tx.table.apronShort, 2, 2 * T.Z - T.leg, APRON_H, T.t)
    }
    return list
  },

  get3D(c) {
    const T = layout(c)
    const cx = T.L / 2
    const cz = T.W / 2
    const out: Shape[] = []
    if (T.shape === 'rect' || T.shape === 'square') out.push(box(0, T.legH, 0, T.L, T.t, T.W))
    else out.push(cyl(cx, T.legH, cz, T.L / 2, T.W / 2, T.t, 'body'))
    const legMat: Mat = c.legMat === 'metal' ? 'metal' : 'wood'
    if (T.pedestal) {
      out.push(cyl(cx, 0, cz, c.baseDia / 2, c.baseDia / 2, DISC_H, legMat))
      out.push(cyl(cx, DISC_H, cz, COLUMN_R, COLUMN_R, T.legH - DISC_H - 15, legMat))
      out.push(cyl(cx, T.legH - 15, cz, 150, 150, 15, 'metal')) // top plate
    } else {
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        out.push(box(cx + sx * T.X - T.leg / 2, 0, cz + sz * T.Z - T.leg / 2, T.leg, T.legH, T.leg, legMat))
      if (T.apron) {
        const y = T.legH - APRON_H
        for (const sz of [-1, 1]) out.push(box(cx - T.X + T.leg / 2, y, cz + sz * T.Z - T.t / 2, 2 * T.X - T.leg, APRON_H, T.t))
        for (const sx of [-1, 1]) out.push(box(cx + sx * T.X - T.t / 2, y, cz - T.Z + T.leg / 2, T.t, APRON_H, 2 * T.Z - T.leg))
      }
    }
    return out
  },

  getChecks(c) {
    const T = layout(c)
    const out: Check[] = []
    // seat capacity
    if (c.seats > T.capacity) {
      const m = minSize(T.shape, c.seats, T.W)
      const fits = m.width <= 2800 && m.depth <= 2000
      const size = T.shape === 'round' ? `Ø${m.width} ${Tx.u.mm}` : T.shape === 'square' ? `${m.width}×${m.width} ${Tx.u.mm}` : `${m.width}×${m.depth} ${Tx.u.mm}`
      out.push({
        id: 'seats', severity: 'warning',
        message: Tx.table.seats(c.seats, c.seats * SEAT_W, SEAT_W, Math.round(T.P), T.capacity),
        suggestion: fits ? Tx.table.seatsSug(c.seats, size, T.capacity) : Tx.table.seatsSugBig(T.capacity),
        fix: fits ? { label: size, patch: m } : { label: Tx.table.useSeats(T.capacity), patch: { seats: T.capacity } },
      })
    } else out.push({ id: 'seats', severity: 'ok', message: Tx.table.seatsOk(c.seats, T.capacity, Math.round(T.P), SEAT_W) })
    // leg span
    if (!T.pedestal) {
      if (T.span > MAX_SPAN && !T.apron)
        out.push({
          id: 'span', severity: 'warning',
          message: Tx.table.span(Math.round(T.span), MAX_SPAN, c.thickness),
          suggestion: Tx.table.spanSug,
          fix: { label: Tx.table.addApron, patch: { apron: true } },
        })
      else out.push({ id: 'span', severity: 'ok', message: T.apron ? Tx.table.spanOkApron(Math.round(T.span)) : Tx.table.spanOk(Math.round(T.span), MAX_SPAN) })
    } else {
      // pedestal stability
      const size = Math.max(T.L, T.W)
      const need = Math.min(900, r10up(size / 2))
      if (c.baseDia < size / 2)
        out.push({
          id: 'pedestal', severity: 'warning',
          message: Tx.table.pedestal(c.baseDia, Math.round(size)),
          suggestion: size / 2 <= 900 ? Tx.table.pedestalSug(need) : Tx.table.pedestalSugBig,
          fix: size / 2 <= 900 ? { label: Tx.table.pedestalFix(need), patch: { baseDia: need } } : { label: Tx.table.use4, patch: { tableBase: 'legs' } },
        })
      else out.push({ id: 'pedestal', severity: 'ok', message: Tx.table.pedestalOk(c.baseDia) })
    }
    if (curved(T.shape))
      out.push({ id: 'shape', severity: 'info', message: Tx.table.shapeInfo(SHAPE_LABEL[T.shape], T.L, T.W, Math.round(T.P)) })
    return out
  },

  getHardware(c) {
    const T = layout(c)
    const items: HardwareItem[] = T.pedestal
      ? [
          { name: Tx.table.hwPedestal(c.legMat, c.baseDia), qty: 1, unit: Tx.u.pc, price: 'pedestal' },
          { name: Tx.table.hwPlate, qty: 1, unit: Tx.u.set },
          { name: Tx.table.hwLevelers, qty: 3, unit: Tx.u.pc },
        ]
      : [
          { name: Tx.table.hwLeg(c.legMat, T.leg, Math.round(T.legH)), qty: 4, unit: Tx.u.pc, price: c.legMat === 'metal' ? 'tableLegMetal' : 'tableLegWood' },
          { name: T.apron ? Tx.table.hwApronBrackets : Tx.table.hwLegPlates, qty: 4, unit: Tx.u.pc },
          { name: Tx.table.hwGlides, qty: 4, unit: Tx.u.pc },
        ]
    items.push({ name: Tx.table.hwScrews, qty: T.pedestal ? 8 : T.apron ? 12 : 16, unit: Tx.u.pc })
    return items
  },

  getSteps(c) {
    const T = layout(c)
    return [
      ...(T.shape === 'rect' ? [] : [Tx.table.cutShape(SHAPE_LABEL[T.shape], T.L, T.W)]),
      ...(curved(T.shape) ? [Tx.table.edgeStep] : []),
      T.pedestal
        ? Tx.table.pedestalStep(c.baseDia)
        : T.apron
          ? Tx.table.apronStep(Math.round(2 * T.X - T.leg), Math.round(2 * T.Z - T.leg), c.legMat)
          : Tx.table.platesStep(INSET, curved(T.shape), c.legMat),
      Tx.table.finish,
    ]
  },

  summary(c) {
    const T = layout(c)
    const size = T.shape === 'round' ? `Ø${T.L}` : `${T.L}×${T.W}`
    const base = T.pedestal ? Tx.table.basePedestal(c.legMat, c.baseDia) : Tx.table.baseLegs(c.legMat, T.apron)
    return Tx.table.summary(SHAPE_LABEL[T.shape], size, c.thickness, base, c.seats, T.capacity)
  },
}
