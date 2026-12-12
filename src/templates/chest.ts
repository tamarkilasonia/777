import type { FurnitureConfig } from '../types'
import type { Check, Shape, Template } from './types'
import { BACK_T, DOOR_GAP, addBack, addDrawerBoxes, backBox, box, drawerGroup, drawerSides3D, handleH, partList, plural, slideLenFor } from './common'

/*
 * Chest of drawers (კომოდი): drawers only.
 * - Sides full height; top and bottom between the sides; 3 mm HDF back.
 * - Overlay drawer fronts cover the whole front: 2 mm gaps, 2 mm top/bottom,
 *   1 mm reveal at the sides; equal front heights.
 * - Drawer boxes: height = front - 50 (80–250 mm), slides as deep as fits.
 */
const MIN_FRONT = 100
const ANTI_TIP_H = 1000
const ANTI_TIP_D = 450

function layout(c: FurnitureConfig) {
  const { height: H, width: W, depth: D, thickness: t, drawers: n } = c
  const carcD = D - BACK_T
  const innerW = W - 2 * t
  const frontH = (H - 2 * DOOR_GAP - DOOR_GAP * (n - 1)) / n
  const boxH = Math.min(250, Math.max(80, Math.round((frontH - 50) / 10) * 10))
  const slideLen = slideLenFor(carcD - 10)
  return { H, W, D, t, n, carcD, innerW, frontH, boxH, slideLen, frontY: (k: number) => DOOR_GAP + k * (frontH + DOOR_GAP) }
}

const needsAntiTip = (c: FurnitureConfig) => c.height > ANTI_TIP_H && c.depth < ANTI_TIP_D

export const chest: Template = {
  id: 'chest',
  label: 'Chest of drawers',
  labelKa: 'კომოდი',
  keywords: /chest of drawers|dresser|commode|კომოდ/,
  defaults: { height: 1050, width: 800, depth: 420, doors: 0, shelves: 0, drawers: 5, hanging: false, back: true, dividers: 0, front: 'open' },
  fields: ['height', 'width', 'depth', 'drawers'],
  limits: { height: [400, 1600], width: [300, 1600], depth: [300, 700], drawers: [1, 10] },
  validate: (c) => (layout(c).frontH < MIN_FRONT ? { drawers: `Fronts would be < ${MIN_FRONT} mm high` } : {}),
  sanitize: (c) => ({ ...c, drawers: Math.max(1, Math.min(c.drawers, Math.floor((c.height - 4) / (MIN_FRONT + DOOR_GAP)))) }),

  getParts(c) {
    const L = layout(c)
    const { list, add } = partList()
    add('Side panel', 2, L.H, L.carcD, L.t)
    add('Top', 1, L.innerW, L.carcD, L.t)
    add('Bottom', 1, L.innerW, L.carcD, L.t)
    add('Drawer front', L.n, L.W - 2, L.frontH, L.t, 'DSP', 'all')
    addDrawerBoxes(add, L.n, L.innerW, L.slideLen, L.boxH, L.t)
    addBack(add, L.H, L.W)
    return list
  },

  get3D(c) {
    const L = layout(c)
    const { t, H, W, D } = L
    const out: Shape[] = [
      backBox(H, W),
      box(0, 0, BACK_T, t, H, L.carcD),
      box(W - t, 0, BACK_T, t, H, L.carcD),
      box(t, H - t, BACK_T, L.innerW, t, L.carcD),
      box(t, 0, BACK_T, L.innerW, t, L.carcD),
    ]
    for (let k = 0; k < L.n; k++) {
      const y = L.frontY(k)
      out.push(drawerGroup(`drawer${k}`, box(1, y, D, W - 2, L.frontH, t), L.slideLen,
        ...drawerSides3D(t, L.innerW, Math.max(t + 5, y + 20), L.slideLen, L.boxH, D, t),
        handleH(W / 2, y + L.frontH / 2, D + t)))
    }
    return out
  },

  getChecks(c) {
    const out: Check[] = []
    if (needsAntiTip(c))
      out.push({
        id: 'antitip', severity: 'warning',
        message: `Height ${c.height} mm > ${ANTI_TIP_H} mm with depth ${c.depth} mm < ${ANTI_TIP_D} mm — anti-tip wall fixing required.`,
        suggestion: `Supply and install an anti-tip wall bracket (added to hardware), or increase depth to ${ANTI_TIP_D} mm.`,
        fix: { label: `Depth ${ANTI_TIP_D}`, patch: { depth: ANTI_TIP_D } },
      })
    else out.push({ id: 'antitip', severity: 'ok', message: 'Stable proportions — no anti-tip fixing required.' })
    const L = layout(c)
    if (L.innerW > 1000)
      out.push({ id: 'drawerw', severity: 'warning', message: `Drawer width ${Math.round(L.innerW)} mm > 1000 mm — wide drawers tend to rack and jam.`, suggestion: 'Use reinforced slides or split into two columns.' })
    return out
  },

  getHardware(c) {
    const L = layout(c)
    return [
      { name: 'Handle', qty: L.n, unit: 'pc', price: 'handle' },
      { name: `Drawer slides ${L.slideLen} mm`, qty: L.n, unit: 'pair', price: 'slide' },
      { name: 'Anti-tip wall bracket', qty: needsAntiTip(c) ? 1 : 0, unit: 'set' },
      { name: 'Confirmat screws 7×50', qty: 8 + L.n * 4, unit: 'pc' },
      { name: 'Back panel nails', qty: Math.ceil((2 * (c.height + c.width)) / 120), unit: 'pc' },
    ]
  },

  getSteps(c) {
    const L = layout(c)
    return [
      `Drill slide holes on both sides: ${plural(L.n, 'drawer')}, fronts ${Math.round(L.frontH)} mm high on a ${Math.round(L.frontH + DOOR_GAP)} mm pitch.`,
      'Assemble carcass: sides + top + bottom (top/bottom between sides) with confirmat screws.',
      'Check both diagonals are equal (±2 mm), then nail the 3 mm HDF back.',
      `Mount ${L.n} pair(s) of ${L.slideLen} mm slides; assemble ${plural(L.n, 'drawer box', 'drawer boxes')} (${L.boxH} mm high).`,
      `Fit ${L.n} fronts with 2 mm gaps, then ${L.n} handles.`,
      ...(needsAntiTip(c) ? ['On site: fix to the wall with the anti-tip bracket before loading drawers.'] : []),
    ]
  },

  summary: (c) => `Drawers: ${c.drawers} · Front height: ${Math.round(layout(c).frontH)} mm${needsAntiTip(c) ? ' · Anti-tip bracket required' : ''}`,
}
