import type { FurnitureConfig } from '../types'
import type { Check, Shape, Template } from './types'
import { BACK_T, TILT_STEP, addBack, backBox, box, partList, plural } from './common'

/*
 * Bookshelf (სტელაჟი): open shelves, no doors.
 * - Sides full height; top and bottom between sides.
 * - `dividers` vertical panels split the width into equal sections.
 * - `shelves` = adjustable shelves PER SECTION, evenly spaced, set back 10 mm.
 * - Optional 3 mm HDF back (when off, panels use the full depth).
 */
const MAX_SPAN = 700
const ANTI_TIP_H = 1800
const SETBACK = 10

function layout(c: FurnitureConfig) {
  const { height: H, width: W, depth: D, thickness: t, dividers: nd, shelves } = c
  const carcD = c.back ? D - BACK_T : D
  const z0 = D - carcD
  const innerW = W - 2 * t
  const secW = (innerW - nd * t) / (nd + 1)
  const secX = Array.from({ length: nd + 1 }, (_, i) => t + i * (secW + t))
  const shelfYs = Array.from({ length: shelves }, (_, k) => t + ((H - 2 * t) * (k + 1)) / (shelves + 1) - t / 2)
  return { H, W, D, t, nd, carcD, z0, innerW, secW, secX, shelfYs, total: shelves * (nd + 1) }
}

const spanOf = (c: FurnitureConfig, dividers: number) => layout({ ...c, dividers }).secW

export const bookshelf: Template = {
  id: 'bookshelf',
  label: 'Bookshelf',
  labelKa: 'სტელაჟი',
  keywords: /bookshel|bookcase|shelving unit|shelf unit|სტელაჟ|წიგნების თარო/,
  defaults: { height: 2000, width: 800, depth: 300, doors: 0, shelves: 4, drawers: 0, hanging: false, back: true, dividers: 0 },
  fields: ['height', 'width', 'depth', 'ceiling', 'shelves', 'dividers', 'back'],
  fieldLabels: { shelves: 'Shelves / section' },
  limits: { height: [300, 2800], width: [300, 2400], depth: [200, 500], shelves: [0, 12], dividers: [0, 6] },

  getParts(c) {
    const L = layout(c)
    const { list, add } = partList()
    add('Side panel', 2, L.H, L.carcD, L.t)
    add('Top', 1, L.innerW, L.carcD, L.t)
    add('Bottom', 1, L.innerW, L.carcD, L.t)
    add('Divider', L.nd, L.H - 2 * L.t, L.carcD, L.t)
    add('Shelf', L.total, L.secW - 2, L.carcD - SETBACK, L.t)
    if (c.back) addBack(add, L.H, L.W)
    return list
  },

  get3D(c) {
    const L = layout(c)
    const { t, H, W, z0 } = L
    const out: Shape[] = [
      box(0, 0, z0, t, H, L.carcD),
      box(W - t, 0, z0, t, H, L.carcD),
      box(t, H - t, z0, L.innerW, t, L.carcD),
      box(t, 0, z0, L.innerW, t, L.carcD),
      ...L.secX.slice(1).map((x) => box(x - t, t, z0, t, H - 2 * t, L.carcD)),
      ...L.secX.flatMap((x) => L.shelfYs.map((y) => box(x + 1, y, z0, L.secW - 2, t, L.carcD - SETBACK))),
    ]
    if (c.back) out.unshift(backBox(H, W))
    return out
  },

  getChecks(c) {
    const L = layout(c)
    const out: Check[] = []
    if (L.total > 0 && L.secW > MAX_SPAN) {
      let k = c.dividers
      while (k < 6 && spanOf(c, k) > MAX_SPAN) k++
      out.push({
        id: 'span', severity: 'warning',
        message: `Shelf span ${Math.round(L.secW)} mm > ${MAX_SPAN} mm — books are heavy, ${c.thickness} mm shelves will sag.`,
        suggestion: `Add ${plural(k - c.dividers, 'divider')} (span ≈ ${Math.round(spanOf(c, k))} mm).`,
        fix: k !== c.dividers ? { label: `${plural(k, 'divider')}`, patch: { dividers: k } } : undefined,
      })
    } else if (L.total > 0) out.push({ id: 'span', severity: 'ok', message: `Shelf span ${Math.round(L.secW)} mm ≤ ${MAX_SPAN} mm.` })
    if (c.height > ANTI_TIP_H)
      out.push({
        id: 'antitip', severity: 'warning',
        message: `Height ${c.height} mm > ${ANTI_TIP_H} mm — tall and shallow, tips over when loaded.`,
        suggestion: 'Anti-tip wall fixing required (bracket added to hardware).',
      })
    if (!c.back)
      out.push({
        id: 'racking', severity: 'info',
        message: 'No back panel — the frame can rack sideways.',
        suggestion: 'Fix at least one shelf with confirmat screws, or add the HDF back.',
        fix: { label: 'Add back', patch: { back: true } },
      })
    return out
  },

  getHardware(c) {
    const L = layout(c)
    return [
      { name: 'Shelf supports', qty: L.total * 4, unit: 'pc' },
      { name: 'Anti-tip wall bracket', qty: c.height > ANTI_TIP_H ? 1 : 0, unit: 'set' },
      { name: 'Confirmat screws 7×50', qty: 8 + L.nd * 4, unit: 'pc' },
      { name: 'Back panel nails', qty: c.back ? Math.ceil((2 * (c.height + c.width)) / 120) : 0, unit: 'pc' },
    ]
  },

  getSteps(c) {
    const L = layout(c)
    return [
      `Drill shelf-pin rows in sides${L.nd ? ' and dividers' : ''}; confirmat holes for top/bottom${L.nd ? '/dividers' : ''}.`,
      'Assemble carcass lying down: sides + top + bottom (between sides) with confirmat screws.',
      ...(L.nd ? [`Fit ${plural(L.nd, 'divider')} at ${L.secX.slice(1).map((x) => Math.round(x - L.t)).join(', ')} mm from the left outer edge.`] : []),
      c.back ? 'Check diagonals (±2 mm), nail the 3 mm HDF back.' : 'Check diagonals (±2 mm); fix one shelf with confirmat screws against racking.',
      ...(c.height > 1500 ? [TILT_STEP] : []),
      ...(L.total ? [`Insert ${plural(L.total, 'shelf', 'shelves')} on pins (${L.total * 4} supports).`] : []),
      ...(c.height > ANTI_TIP_H ? ['On site: fix to the wall with the anti-tip bracket before loading.'] : []),
    ]
  },

  summary: (c) => `Sections: ${c.dividers + 1} · Shelves: ${c.shelves * (c.dividers + 1)} · Back: ${c.back ? 'yes' : 'no'}`,
}
