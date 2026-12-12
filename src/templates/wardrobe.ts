import type { FurnitureConfig } from '../types'
import type { Check, HardwareItem, Shape, Template } from './types'
import {
  BACK_T, DOOR_GAP, SHELF_SETBACK, addBack, addDrawerBoxes, backBox, box, drawerSides3D, handleH, handleV,
  TILT_STEP, doorGroup, drawerGroup, hingeInfo, hingesPerDoor, partList, plural, slideLenFor,
} from './common'

/*
 * Wardrobe construction (one fixed construction, deterministic):
 * - `depth` = carcass depth incl. the 3 mm HDF back; DSP panels are depth - 3.
 *   Overlay doors sit in front of the carcass.
 * - Sides full height; top and bottom BETWEEN the sides.
 * - Dividers = ceil(doors/2) - 1, full height between top and bottom.
 * - Section widths proportional to the doors in each section (2 per section,
 *   the last gets the remainder).
 * - Hanging section (if enabled) = the LAST section: rail, no shelves.
 * - Shelves spread evenly over the other sections, set back 20 mm, 1 mm clearance
 *   per side, evenly spaced vertically.
 * - Drawers: internal, bottom of the FIRST section, 200 mm pitch, 190 mm fronts,
 *   150 mm boxes.
 * - Overlay doors: 2 mm gaps, 1 mm reveal at outer edges, 2 mm top and bottom.
 */

export const DRAWER_PITCH = 200
export const DRAWER_FRONT_H = 190
export const DRAWER_BOX_H = 150
export const RAIL_DROP = 60
const MAX_SHELF_SPAN = 800
const MAX_DOOR_W = 600

export interface Section {
  index: number
  x0: number
  width: number
  doors: number
  hanging: boolean
  drawers: number
  zoneBottom: number
  shelfYs: number[]
}

export function buildLayout(c: FurnitureConfig) {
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
    sections.push({ index: i, x0: x, width, doors: dps[i], hanging: c.hanging && i === nSec - 1, drawers, zoneBottom: drawers > 0 ? t + drawers * DRAWER_PITCH : t, shelfYs: [] })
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

  const doorW = (W - 2 - DOOR_GAP * (c.doors - 1)) / c.doors
  const doors = Array.from({ length: c.doors }, (_, i) => ({ x0: 1 + i * (doorW + DOOR_GAP), width: doorW }))
  return {
    H, W, D, t, carcD, innerW, sections, dividerXs, doors,
    doorH: H - 2 * DOOR_GAP, railY: H - t - RAIL_DROP, shelvesDropped, slideLen: slideLenFor(carcD - SHELF_SETBACK),
  }
}

const maxShelfSpan = (c: FurnitureConfig) => Math.max(0, ...buildLayout(c).sections.filter((s) => s.shelfYs.length).map((s) => s.width))

export const wardrobe: Template = {
  id: 'wardrobe',
  label: 'Wardrobe',
  labelKa: 'კარადა',
  keywords: /wardrobe|closet|armoire|კარად|გარდერობ/,
  defaults: { height: 2200, width: 1800, depth: 600, doors: 3, shelves: 5, drawers: 2, hanging: true, back: true, dividers: 0, front: 'open' },
  fields: ['height', 'width', 'depth', 'ceiling', 'doors', 'shelves', 'drawers', 'hanging'],
  limits: { height: [600, 3000], width: [300, 4000], depth: [300, 900], doors: [1, 8], shelves: [0, 30], drawers: [0, 6] },
  validate: (c) => (c.drawers * DRAWER_PITCH > c.height * 0.6 ? { drawers: 'Too many drawers for this height' } : {}),
  sanitize: (c) => ({ ...c, drawers: Math.min(c.drawers, Math.floor((c.height * 0.6) / DRAWER_PITCH)) }),

  getParts(c) {
    const L = buildLayout(c)
    const { list, add } = partList()
    const t = L.t
    add('Side panel', 2, L.H, L.carcD, t)
    add('Top', 1, L.innerW, L.carcD, t)
    add('Bottom', 1, L.innerW, L.carcD, t)
    add('Divider', L.dividerXs.length, L.H - 2 * t, L.carcD, t)
    const shelfGroups = new Map<number, number>()
    for (const s of L.sections) if (s.shelfYs.length) {
      const len = Math.round(s.width - 2)
      shelfGroups.set(len, (shelfGroups.get(len) ?? 0) + s.shelfYs.length)
    }
    for (const [len, qty] of shelfGroups) add('Shelf', qty, len, L.carcD - SHELF_SETBACK, t)
    add('Door', L.doors.length, L.doorH, L.doors[0].width, t, 'DSP', 'all')
    const s0 = L.sections[0]
    add('Drawer front', s0.drawers, s0.width - 4, DRAWER_FRONT_H, t, 'DSP', 'all')
    addDrawerBoxes(add, s0.drawers, s0.width, L.slideLen, DRAWER_BOX_H, t)
    addBack(add, L.H, L.W)
    return list
  },

  get3D(c) {
    const L = buildLayout(c)
    const { t, H, W, D } = L
    const out: Shape[] = [
      backBox(H, W),
      box(0, 0, BACK_T, t, H, L.carcD),
      box(W - t, 0, BACK_T, t, H, L.carcD),
      box(t, H - t, BACK_T, L.innerW, t, L.carcD),
      box(t, 0, BACK_T, L.innerW, t, L.carcD),
      ...L.dividerXs.map((dx) => box(dx, t, BACK_T, t, H - 2 * t, L.carcD)),
      ...L.sections.flatMap((s) => s.shelfYs.map((y) => box(s.x0 + 1, y, BACK_T, s.width - 2, t, L.carcD - SHELF_SETBACK))),
    ]
    const s0 = L.sections[0]
    const frontZ = D - 5 - t // internal drawer fronts, 5 mm behind the carcass front
    for (let k = 0; k < s0.drawers; k++) {
      const y = t + k * DRAWER_PITCH
      out.push(drawerGroup(`drawer${k}`, box(s0.x0 + 2, y + 5, frontZ, s0.width - 4, DRAWER_FRONT_H, t), L.slideLen,
        ...drawerSides3D(s0.x0, s0.width, y + 15, L.slideLen, DRAWER_BOX_H, frontZ, t),
        handleH(s0.x0 + s0.width / 2, y + 5 + DRAWER_FRONT_H / 2, frontZ + t)))
    }
    const hang = L.sections.find((s) => s.hanging)
    if (hang) out.push({ kind: 'rail', x: hang.x0, y: L.railY, z: D / 2, len: hang.width })
    L.doors.forEach((d, i) => {
      const right = i % 2 === 0 && i !== L.doors.length - 1 // handle on the opening edge
      // hinge on the side opposite the handle: pairs open in the middle, a lone door hinges on its outer side
      out.push(doorGroup(`door${i}`, box(d.x0, 2, D + 1, d.width, L.doorH, t), right ? 'left' : 'right',
        handleV(right ? d.x0 + d.width - 44 : d.x0 + 44, Math.min(1050, H / 2), D + 1 + t)))
    })
    return out
  },

  getChecks(c) {
    const L = buildLayout(c)
    const out: Check[] = []
    const sagging = L.sections.filter((s) => s.shelfYs.length && s.width > MAX_SHELF_SPAN)
    if (sagging.length) {
      let doors = c.doors
      while (doors < 8 && maxShelfSpan({ ...c, doors }) > MAX_SHELF_SPAN) doors++
      const ok = maxShelfSpan({ ...c, doors }) <= MAX_SHELF_SPAN
      out.push({
        id: 'span', severity: 'warning',
        message: `Shelf span ${sagging.map((s) => Math.round(s.width)).join(', ')} mm > ${MAX_SHELF_SPAN} mm — ${c.thickness} mm DSP shelves will sag.`,
        suggestion: ok ? `Add a divider: use ${doors} doors (adds ${Math.ceil(doors / 2) - 1 - L.dividerXs.length} divider).` : 'Add a vertical divider or use thicker shelves.',
        fix: ok && doors !== c.doors ? { label: `Use ${doors} doors`, patch: { doors } } : undefined,
      })
    } else if (L.sections.some((s) => s.shelfYs.length)) {
      out.push({ id: 'span', severity: 'ok', message: `Shelf spans ≤ ${MAX_SHELF_SPAN} mm.` })
    }
    out.push(hingeInfo(L.doorH, c.doors))
    const doorW = L.doors[0].width
    if (doorW > MAX_DOOR_W) {
      let k = c.doors
      while (k < 8 && (c.width - 2 - 2 * (k - 1)) / k > MAX_DOOR_W) k++
      out.push({
        id: 'doorw', severity: 'warning',
        message: `Door width ${Math.round(doorW)} mm > ${MAX_DOOR_W} mm — heavy door, hinge overload and large swing.`,
        suggestion: `Use ${k} doors (≈ ${Math.round((c.width - 2 - 2 * (k - 1)) / k)} mm each).`,
        fix: k !== c.doors ? { label: `Use ${k} doors`, patch: { doors: k } } : undefined,
      })
    } else {
      out.push({ id: 'doorw', severity: 'ok', message: `Door width ${Math.round(doorW)} mm ≤ ${MAX_DOOR_W} mm.` })
    }
    if (L.shelvesDropped)
      out.push({
        id: 'dropped', severity: 'warning',
        message: `Only one section and it is hanging — ${L.shelvesDropped} shelves are ignored.`,
        suggestion: 'Add doors (more sections) or turn off the hanging section.',
        fix: { label: 'Use 3 doors', patch: { doors: Math.max(3, c.doors) } },
      })
    const hs = L.sections.find((s) => s.hanging)
    if (hs && L.railY - hs.zoneBottom < 1000)
      out.push({
        id: 'hangh', severity: 'warning',
        message: `Only ${Math.round(L.railY - hs.zoneBottom)} mm free below the rail — too short for shirts (≥ 1000 mm).`,
        suggestion: 'Move drawers to another section (add doors) or reduce drawer count.',
      })
    return out
  },

  getHardware(c): HardwareItem[] {
    const L = buildLayout(c)
    const shelves = L.sections.reduce((s, x) => s + x.shelfYs.length, 0)
    const hang = L.sections.find((s) => s.hanging)
    const hpd = hingesPerDoor(L.doorH)
    return [
      { name: `Hinge, 110° clip-on (${hpd} per door)`, qty: c.doors * hpd, unit: 'pc', price: 'hinge' },
      { name: 'Handle', qty: c.doors + c.drawers, unit: 'pc', price: 'handle' },
      { name: `Drawer slides ${L.slideLen} mm`, qty: c.drawers, unit: 'pair', price: 'slide' },
      { name: 'Hanging rail Ø25', qty: hang ? Math.round(hang.width) / 1000 : 0, unit: 'm' },
      { name: 'Rail holders', qty: hang ? 2 : 0, unit: 'pc' },
      { name: 'Shelf supports', qty: shelves * 4, unit: 'pc' },
      { name: 'Confirmat screws 7×50', qty: 8 + L.dividerXs.length * 4 + c.drawers * 4, unit: 'pc' },
      { name: 'Back panel nails', qty: Math.ceil((2 * (c.height + c.width)) / 120), unit: 'pc' },
    ]
  },

  getSteps(c, ctx) {
    const L = buildLayout(c)
    const shelves = L.sections.reduce((s, x) => s + x.shelfYs.length, 0)
    const hang = L.sections.find((s) => s.hanging)
    return [
      `Drill: 35 mm hinge cups — ${ctx.hinges / Math.max(1, c.doors)} per door; hinge plates on sides${L.dividerXs.length ? '/dividers' : ''}${shelves ? '; shelf-pin holes' : ''}${c.drawers ? `; slide holes in section 1 (${c.drawers} × ${L.slideLen} mm)` : ''}.`,
      'Assemble carcass lying on its back: sides + top + bottom (top/bottom between sides) with confirmat screws.',
      ...(L.dividerXs.length ? [`Fit ${plural(L.dividerXs.length, 'divider')} at ${L.dividerXs.map((x) => Math.round(x)).join(', ')} mm from the left outer edge.`] : []),
      `Check both diagonals are equal (±2 mm), then nail the 3 mm HDF back${Math.ceil((c.width - 4) / 2070) > 1 ? ' (split, joint on a divider)' : ''}.`,
      TILT_STEP,
      ...(c.drawers ? [`Mount ${c.drawers} pair(s) of slides in section 1; assemble ${plural(c.drawers, 'drawer box', 'drawer boxes')} and fit fronts and handles.`] : []),
      ...(shelves ? [`Insert ${plural(shelves, 'shelf', 'shelves')} on pins (${shelves * 4} supports).`] : []),
      ...(hang ? [`Mount hanging rail (${Math.round(hang.width)} mm) at ${Math.round(L.railY)} mm from the floor.`] : []),
      `Hang ${c.doors} doors, adjust to 2 mm gaps, mount ${c.doors} handles.`,
    ]
  },

  summary(c) {
    const L = buildLayout(c)
    const shelves = L.sections.reduce((s, x) => s + x.shelfYs.length, 0)
    return `Doors: ${c.doors} · Shelves: ${shelves} · Drawers: ${c.drawers} · Hanging: ${c.hanging ? 'yes' : 'no'}`
  },
}
