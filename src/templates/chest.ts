import { T } from '../i18n'
import type { FurnitureConfig } from '../types'
import type { Check, Shape, Template } from './types'
import { BACK_T, DOOR_GAP, addBack, addDrawerBoxes, backBox, box, drawerGroup, drawerSides3D, handleH, partList, slideLenFor } from './common'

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
  label: T.types.chest,
  labelKa: T.types.chest,
  keywords: /chest of drawers|dresser|commode|კომოდ/,
  defaults: { height: 1050, width: 800, depth: 420, doors: 0, shelves: 0, drawers: 5, hanging: false, back: true, dividers: 0, front: 'open' },
  fields: ['height', 'width', 'depth', 'drawers'],
  limits: { height: [400, 1600], width: [300, 1600], depth: [300, 700], drawers: [1, 10] },
  validate: (c) => (layout(c).frontH < MIN_FRONT ? { drawers: T.chest.frontsTooLow(MIN_FRONT) } : {}),
  sanitize: (c) => ({ ...c, drawers: Math.max(1, Math.min(c.drawers, Math.floor((c.height - 4) / (MIN_FRONT + DOOR_GAP)))) }),

  getParts(c) {
    const L = layout(c)
    const { list, add } = partList()
    add(T.common.side, 2, L.H, L.carcD, L.t)
    add(T.common.top, 1, L.innerW, L.carcD, L.t)
    add(T.common.bottom, 1, L.innerW, L.carcD, L.t)
    add(T.common.drawerFront, L.n, L.W - 2, L.frontH, L.t, 'DSP', 'all')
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
        message: T.chest.antiTip(c.height, ANTI_TIP_H, c.depth, ANTI_TIP_D),
        suggestion: T.chest.antiTipSug(ANTI_TIP_D),
        fix: { label: T.chest.antiTipFix(ANTI_TIP_D), patch: { depth: ANTI_TIP_D } },
      })
    else out.push({ id: 'antitip', severity: 'ok', message: T.chest.stable })
    const L = layout(c)
    if (L.innerW > 1000)
      out.push({ id: 'drawerw', severity: 'warning', message: T.chest.drawerW(Math.round(L.innerW)), suggestion: T.chest.drawerWSug })
    return out
  },

  getHardware(c) {
    const L = layout(c)
    return [
      { name: T.common.handle, qty: L.n, unit: T.u.pc, price: 'handle' },
      { name: T.common.slides(L.slideLen), qty: L.n, unit: T.u.pair, price: 'slide' },
      { name: T.common.antiTip, qty: needsAntiTip(c) ? 1 : 0, unit: T.u.set },
      { name: T.common.confirmat, qty: 8 + L.n * 4, unit: T.u.pc },
      { name: T.common.nails, qty: Math.ceil((2 * (c.height + c.width)) / 120), unit: T.u.pc },
    ]
  },

  getSteps(c) {
    const L = layout(c)
    return [
      T.chest.drill(L.n, Math.round(L.frontH), Math.round(L.frontH + DOOR_GAP)),
      T.chest.assemble,
      T.common.backCheck,
      T.chest.slides(L.n, L.slideLen, L.boxH),
      T.chest.fronts(L.n),
      ...(needsAntiTip(c) ? [T.chest.onSite] : []),
    ]
  },

  summary: (c) => T.chest.summary(c.drawers, Math.round(layout(c).frontH), needsAntiTip(c)),
}
