import { T } from '../i18n'
import type { FurnitureConfig } from '../types'
import type { Check, Shape, Template } from './types'
import { addDrawerBoxes, box, drawerGroup, drawerSides3D, handleH, partList, slideLenFor } from './common'

/*
 * Desk (მაგიდა): top on two full-depth side panels, modesty panel between the sides.
 * - Top: full width × full depth, sits ON the sides (sides = height - t).
 * - Modesty panel: 300 mm high, under the top, 50 mm in from the back.
 * - Optional drawer unit (drawers > 0): 400 mm opening on the right, made of an
 *   inner side panel + unit bottom, hung under the top; drawers on a 150 mm pitch,
 *   fronts inset 20 mm. The inner side also supports the top.
 * - Support span = clear width between the panels that carry the top.
 */
const MODESTY_H = 300
const UNIT_W = 400
const PITCH = 150
const FRONT_H = 146
const BOX_H = 100
const SETBACK = 20
const MAX_SPAN = 1200

function layout(c: FurnitureConfig) {
  const { height: H, width: W, depth: D, thickness: t, drawers: n } = c
  const legH = H - t
  const unitX = W - t - UNIT_W - t // x of the inner unit side
  const span = n > 0 ? unitX - t : W - 2 * t
  const unitD = D - 50
  const unitBottomY = legH - n * PITCH - t
  return { H, W, D, t, n, legH, unitX, span, unitD, unitBottomY, slideLen: Math.min(500, slideLenFor(unitD - SETBACK - 10)) }
}

export const desk: Template = {
  id: 'desk',
  label: T.types.desk,
  labelKa: T.types.desk,
  keywords: /\bdesk\b|writing table|computer table|office table|საწერ|კომპიუტერის მაგიდ|სამუშაო მაგიდ/,
  defaults: { height: 750, width: 1400, depth: 700, doors: 0, shelves: 0, drawers: 3, hanging: false, back: false, dividers: 0, front: 'open' },
  fields: ['height', 'width', 'depth', 'drawers'],
  fieldLabels: { drawers: T.desk.drawersLabel },
  limits: { height: [600, 900], width: [600, 2400], depth: [400, 1000], drawers: [0, 4] },
  validate: (c) => (c.drawers > 0 && c.width < UNIT_W + 600 ? { drawers: T.desk.tooNarrow(UNIT_W) } : {}),

  getParts(c) {
    const L = layout(c)
    const { list, add } = partList()
    add(T.desk.top, 1, L.W, L.D, L.t, 'DSP', 'all')
    add(T.common.side, 2, L.legH, L.D, L.t, 'DSP', 'all')
    add(T.desk.modesty, 1, (L.n > 0 ? L.unitX : L.W - L.t) - L.t, MODESTY_H, L.t)
    if (L.n > 0) {
      add(T.desk.unitSide, 1, L.legH, L.unitD, L.t)
      add(T.desk.unitBottom, 1, UNIT_W, L.unitD, L.t)
      add(T.common.drawerFront, L.n, UNIT_W - 4, FRONT_H, L.t, 'DSP', 'all')
      addDrawerBoxes(add, L.n, UNIT_W, L.slideLen, BOX_H, L.t)
    }
    return list
  },

  get3D(c) {
    const L = layout(c)
    const { t, W, D } = L
    const out: Shape[] = [
      box(0, L.legH, 0, W, t, D),
      box(0, 0, 0, t, L.legH, D),
      box(W - t, 0, 0, t, L.legH, D),
      box(t, L.legH - MODESTY_H, 50, (L.n > 0 ? L.unitX : W - t) - t, MODESTY_H, t),
    ]
    if (L.n > 0) {
      const ox = L.unitX + t
      out.push(box(L.unitX, 0, D - L.unitD, t, L.legH, L.unitD))
      out.push(box(ox, L.unitBottomY, D - L.unitD, UNIT_W, t, L.unitD))
      const zFront = D - SETBACK - t
      for (let k = 0; k < L.n; k++) {
        const y = L.legH - (k + 1) * PITCH + 2
        out.push(drawerGroup(`drawer${k}`, box(ox + 2, y, zFront, UNIT_W - 4, FRONT_H, t), L.slideLen,
          ...drawerSides3D(ox, UNIT_W, y + 20, L.slideLen, BOX_H, zFront, t),
          handleH(ox + UNIT_W / 2, y + FRONT_H / 2, zFront + t)))
      }
    }
    return out
  },

  getChecks(c) {
    const L = layout(c)
    const out: Check[] = []
    if (L.span > MAX_SPAN) {
      const withUnit = layout({ ...c, drawers: 3 }).span
      out.push({
        id: 'span', severity: 'warning',
        message: T.desk.span(Math.round(L.span), MAX_SPAN, c.thickness),
        suggestion: c.drawers === 0 && withUnit <= MAX_SPAN ? T.desk.spanSugUnit : T.desk.spanSug,
        fix: c.drawers === 0 && withUnit <= MAX_SPAN ? { label: T.desk.addUnit, patch: { drawers: 3 } } : undefined,
      })
    } else out.push({ id: 'span', severity: 'ok', message: T.desk.spanOk(Math.round(L.span), MAX_SPAN) })
    return out
  },

  getHardware(c) {
    const L = layout(c)
    return [
      { name: T.common.handle, qty: L.n, unit: T.u.pc, price: 'handle' },
      { name: T.common.slides(L.slideLen), qty: L.n, unit: T.u.pair, price: 'slide' },
      { name: T.desk.glides, qty: L.n ? 6 : 4, unit: T.u.pc },
      { name: T.common.confirmat, qty: 8 + (L.n ? 8 : 0) + L.n * 4, unit: T.u.pc },
      { name: T.desk.brackets, qty: L.n ? 6 : 4, unit: T.u.pc },
    ]
  },

  getSteps(c) {
    const L = layout(c)
    return [
      T.desk.drill(L.n, L.slideLen),
      T.desk.frame,
      ...(L.n ? [T.desk.unit(Math.round(L.unitX), L.n)] : []),
      T.desk.topStep(L.n ? 6 : 4),
    ]
  },

  summary: (c) => T.desk.summary(c.drawers, Math.round(layout(c).span)),
}
