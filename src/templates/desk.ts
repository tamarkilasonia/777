import type { FurnitureConfig } from '../types'
import type { Check, Shape, Template } from './types'
import { addDrawerBoxes, box, drawerGroup, drawerSides3D, handleH, partList, plural, slideLenFor } from './common'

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
  label: 'Desk',
  labelKa: 'მაგიდა',
  keywords: /\bdesk\b|writing table|computer table|office table|საწერ|კომპიუტერის მაგიდ|სამუშაო მაგიდ/,
  defaults: { height: 750, width: 1400, depth: 700, doors: 0, shelves: 0, drawers: 3, hanging: false, back: false, dividers: 0, front: 'open' },
  fields: ['height', 'width', 'depth', 'drawers'],
  fieldLabels: { drawers: 'Drawers (unit)' },
  limits: { height: [600, 900], width: [600, 2400], depth: [400, 1000], drawers: [0, 4] },
  validate: (c) => (c.drawers > 0 && c.width < UNIT_W + 600 ? { drawers: `Desk too narrow for a ${UNIT_W} mm drawer unit` } : {}),

  getParts(c) {
    const L = layout(c)
    const { list, add } = partList()
    add('Desk top', 1, L.W, L.D, L.t, 'DSP', 'all')
    add('Side panel', 2, L.legH, L.D, L.t, 'DSP', 'all')
    add('Modesty panel', 1, (L.n > 0 ? L.unitX : L.W - L.t) - L.t, MODESTY_H, L.t)
    if (L.n > 0) {
      add('Unit side panel', 1, L.legH, L.unitD, L.t)
      add('Unit bottom', 1, UNIT_W, L.unitD, L.t)
      add('Drawer front', L.n, UNIT_W - 4, FRONT_H, L.t, 'DSP', 'all')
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
        message: `Top span ${Math.round(L.span)} mm > ${MAX_SPAN} mm without support — ${c.thickness} mm top will sag.`,
        suggestion: c.drawers === 0 && withUnit <= MAX_SPAN ? 'Add the drawer unit (its side panel supports the top), or use a 25 mm top / steel stiffener.' : 'Add a middle support panel or a steel stiffener under the top.',
        fix: c.drawers === 0 && withUnit <= MAX_SPAN ? { label: 'Add drawer unit', patch: { drawers: 3 } } : undefined,
      })
    } else out.push({ id: 'span', severity: 'ok', message: `Top span ${Math.round(L.span)} mm ≤ ${MAX_SPAN} mm.` })
    return out
  },

  getHardware(c) {
    const L = layout(c)
    return [
      { name: 'Handle', qty: L.n, unit: 'pc', price: 'handle' },
      { name: `Drawer slides ${L.slideLen} mm`, qty: L.n, unit: 'pair', price: 'slide' },
      { name: 'Floor glides', qty: L.n ? 6 : 4, unit: 'pc' },
      { name: 'Confirmat screws 7×50', qty: 8 + (L.n ? 8 : 0) + L.n * 4, unit: 'pc' },
      { name: 'Top fixing brackets', qty: L.n ? 6 : 4, unit: 'pc' },
    ]
  },

  getSteps(c) {
    const L = layout(c)
    return [
      `Drill: confirmat holes in sides for the modesty panel${L.n ? `; slide holes (${L.slideLen} mm) in the right side and unit side` : ''}.`,
      'Assemble the frame lying down: side panels + modesty panel (50 mm from the back edge).',
      ...(L.n ? [`Fit the unit side at ${Math.round(L.unitX)} mm from the left and the unit bottom; mount ${L.n} pair(s) of slides, assemble ${plural(L.n, 'drawer')}, fit fronts and handles.`] : []),
      `Turn upright, fix the top with ${L.n ? 6 : 4} brackets from below; fit floor glides.`,
    ]
  },

  summary: (c) => `Drawer unit: ${c.drawers ? `${c.drawers} drawers` : 'none'} · Top span: ${Math.round(layout(c).span)} mm`,
}
