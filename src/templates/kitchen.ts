import type { FurnitureConfig } from '../types'
import type { Check, Shape, Template } from './types'
import {
  BACK_T, DOOR_GAP, SHELF_SETBACK, addBack, addDrawerBoxes, backBox, box, doorGroup, drawerGroup, drawerSides3D, handleH, handleV, hingeInfo,
  hingesPerDoor, partList, plural, slideLenFor,
} from './common'

/*
 * Kitchen base cabinet (სამზარეულოს კარადა). `height` = carcass without countertop.
 * - Sides full height; bottom between sides; NO full top: two 100 mm rails
 *   (front + back) between the sides carry the countertop. 3 mm HDF back.
 * - Stands on 4 adjustable 100 mm legs (hardware, shown in 3D below the carcass).
 * - 1–2 overlay doors; optional drawer at the top (140 mm front) above the doors.
 * - Shelves set back 20 mm, evenly spaced in the door zone.
 */
const LEG = 100
const RAIL_W = 100
const DRAWER_FRONT = 140
const DRAWER_BOX = 90
const MAX_SINGLE_DOOR = 600

function layout(c: FurnitureConfig) {
  const { height: H, width: W, depth: D, thickness: t } = c
  const carcD = D - BACK_T
  const innerW = W - 2 * t
  const hasDrawer = c.drawers > 0
  const doorH = H - 2 * DOOR_GAP - (hasDrawer ? DRAWER_FRONT + DOOR_GAP : 0)
  const doorW = (W - 2 - DOOR_GAP * (c.doors - 1)) / c.doors
  const shelfYs = Array.from({ length: c.shelves }, (_, k) => t + ((doorH - t) * (k + 1)) / (c.shelves + 1) - t / 2)
  return { H, W, D, t, carcD, innerW, hasDrawer, doorH, doorW, shelfYs, slideLen: Math.min(500, slideLenFor(carcD - 10)) }
}

export const kitchen: Template = {
  id: 'kitchen',
  label: 'Kitchen base',
  labelKa: 'სამზარეულოს კარადა',
  keywords: /kitchen|base cabinet|base unit|სამზარეულო/,
  defaults: { height: 720, width: 600, depth: 560, doors: 1, shelves: 1, drawers: 1, hanging: false, back: true, dividers: 0, front: 'open' },
  fields: ['height', 'width', 'depth', 'doors', 'shelves', 'drawers'],
  fieldLabels: { drawers: 'Drawer (0/1)' },
  limits: { height: [600, 900], width: [300, 1200], depth: [300, 650], doors: [1, 2], shelves: [0, 3], drawers: [0, 1] },

  getParts(c) {
    const L = layout(c)
    const { list, add } = partList()
    add('Side panel', 2, L.H, L.carcD, L.t)
    add('Bottom', 1, L.innerW, L.carcD, L.t)
    add('Top rail', 2, L.innerW, RAIL_W, L.t)
    add('Shelf', c.shelves, L.innerW - 2, L.carcD - SHELF_SETBACK, L.t)
    add('Door', c.doors, L.doorH, L.doorW, L.t, 'DSP', 'all')
    if (L.hasDrawer) {
      add('Drawer front', 1, L.W - 2, DRAWER_FRONT, L.t, 'DSP', 'all')
      addDrawerBoxes(add, 1, L.innerW, L.slideLen, DRAWER_BOX, L.t)
    }
    addBack(add, L.H, L.W)
    return list
  },

  get3D(c) {
    const L = layout(c)
    const { t, H, W, D } = L
    const y0 = LEG
    const out: Shape[] = [
      ...[[40, 40], [W - 80, 40], [40, D - 120], [W - 80, D - 120]].map(([x, z]) => box(x, 0, z, 40, LEG, 40, 'metal')),
      { ...backBox(H, W), y: y0 + 2 },
      box(0, y0, BACK_T, t, H, L.carcD),
      box(W - t, y0, BACK_T, t, H, L.carcD),
      box(t, y0, BACK_T, L.innerW, t, L.carcD),
      box(t, y0 + H - t, D - RAIL_W, L.innerW, t, RAIL_W), // front rail
      box(t, y0 + H - t, BACK_T, L.innerW, t, RAIL_W), // back rail
      ...L.shelfYs.map((y) => box(t + 1, y0 + y, BACK_T, L.innerW - 2, t, L.carcD - SHELF_SETBACK)),
    ]
    const doorY = y0 + DOOR_GAP
    for (let i = 0; i < c.doors; i++) {
      const x0 = 1 + i * (L.doorW + DOOR_GAP)
      const right = c.doors === 2 ? i === 0 : false // pair opens in the middle; single door hinged right, handle left
      out.push(doorGroup(`door${i}`, box(x0, doorY, D, L.doorW, L.doorH, t), right ? 'left' : 'right',
        handleV(right ? x0 + L.doorW - 44 : x0 + 44, doorY + L.doorH - 130, D + t)))
    }
    if (L.hasDrawer) {
      const y = doorY + L.doorH + DOOR_GAP
      out.push(drawerGroup('drawer0', box(1, y, D, W - 2, DRAWER_FRONT, t), L.slideLen,
        ...drawerSides3D(t, L.innerW, y + 20, L.slideLen, DRAWER_BOX, D, t),
        handleH(W / 2, y + DRAWER_FRONT / 2, D + t)))
    }
    return out
  },

  getChecks(c) {
    const L = layout(c)
    const out: Check[] = [hingeInfo(L.doorH, c.doors)]
    if (c.doors === 1 && L.doorW > MAX_SINGLE_DOOR)
      out.push({
        id: 'doorw', severity: 'warning',
        message: `Single door ${Math.round(L.doorW)} mm wide > ${MAX_SINGLE_DOOR} mm — heavy, sags on hinges and blocks the aisle when open.`,
        suggestion: `Use 2 doors (≈ ${Math.round((c.width - 4) / 2)} mm each).`,
        fix: { label: 'Use 2 doors', patch: { doors: 2 } },
      })
    else out.push({ id: 'doorw', severity: 'ok', message: `Door width ${Math.round(L.doorW)} mm OK.` })
    return out
  },

  getHardware(c) {
    const L = layout(c)
    const hpd = hingesPerDoor(L.doorH)
    return [
      { name: `Hinge, 110° clip-on (${hpd} per door)`, qty: c.doors * hpd, unit: 'pc', price: 'hinge' },
      { name: 'Handle', qty: c.doors + c.drawers, unit: 'pc', price: 'handle' },
      { name: `Drawer slides ${L.slideLen} mm`, qty: c.drawers, unit: 'pair', price: 'slide' },
      { name: `Adjustable legs ${LEG} mm`, qty: 4, unit: 'pc' },
      { name: 'Shelf supports', qty: c.shelves * 4, unit: 'pc' },
      { name: 'Confirmat screws 7×50', qty: 8 + c.drawers * 4, unit: 'pc' },
      { name: 'Back panel nails', qty: Math.ceil((2 * (c.height + c.width)) / 120), unit: 'pc' },
    ]
  },

  getSteps(c) {
    const L = layout(c)
    return [
      `Drill: hinge cups (${hingesPerDoor(L.doorH)} per door), hinge plates on sides${c.shelves ? ', shelf-pin holes' : ''}${L.hasDrawer ? `, slide holes (${L.slideLen} mm) at the top` : ''}.`,
      'Assemble carcass: sides + bottom + front and back top rails with confirmat screws.',
      'Check diagonals (±2 mm), nail the 3 mm HDF back, screw on 4 adjustable legs.',
      ...(L.hasDrawer ? ['Mount slides, assemble the drawer box, fit the front and handle.'] : []),
      ...(c.shelves ? [`Insert ${plural(c.shelves, 'shelf', 'shelves')} on pins.`] : []),
      `Hang ${plural(c.doors, 'door')}, adjust 2 mm gaps, mount handles.`,
      'Countertop not included — fitted on site after levelling the legs.',
    ]
  },

  summary: (c) => `Doors: ${c.doors} · Shelves: ${c.shelves} · Drawer: ${c.drawers ? 'yes' : 'no'} · Height ${c.height} + ${LEG} mm legs, without countertop`,
}
