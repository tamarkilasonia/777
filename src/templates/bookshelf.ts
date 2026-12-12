import type { FurnitureConfig } from '../types'
import type { Check, Shape, Template } from './types'
import { BACK_T, TILT_STEP, addBack, backBox, box, partList, plural, slidingGroup } from './common'

/*
 * Bookshelf (სტელაჟი): open shelves or 2 sliding glass doors.
 * - Sides full height; top and bottom between sides.
 * - `dividers` vertical panels split the width into equal sections.
 * - `shelves` = adjustable shelves PER SECTION, evenly spaced, set back 10 mm.
 * - Optional 3 mm HDF back (when off, panels use the full depth).
 * - Sliding glass front: 2 × 4 mm glass panels in aluminium tracks (top + bottom,
 *   inner width each). Panel = inner width / 2 + 30 mm (they overlap 60 mm in the
 *   middle), height = inner height - 10 mm. Two channels: left panel at the back,
 *   right panel at the front. Shelves and dividers are set back 45 mm to clear
 *   the tracks. Glass and track prices are illustrative.
 */
const MAX_SPAN = 700
const ANTI_TIP_H = 1800
const SETBACK = 10
const GLASS_T = 4
const GLASS_OVERLAP = 30 // per panel, past the centre line
const GLASS_GAP = 10 // inner height - glass height
const TRACK_ZONE = 45 // depth reserved at the front for the double track
const TRACK_H = 12

function layout(c: FurnitureConfig) {
  const { height: H, width: W, depth: D, thickness: t, dividers: nd, shelves } = c
  const glass = c.front === 'glass'
  const carcD = c.back ? D - BACK_T : D
  const z0 = D - carcD
  const innerW = W - 2 * t
  const innerH = H - 2 * t
  const inD = glass ? carcD - TRACK_ZONE : carcD // depth available for dividers
  const secW = (innerW - nd * t) / (nd + 1)
  const secX = Array.from({ length: nd + 1 }, (_, i) => t + i * (secW + t))
  const shelfYs = Array.from({ length: shelves }, (_, k) => t + (innerH * (k + 1)) / (shelves + 1) - t / 2)
  const glassW = innerW / 2 + GLASS_OVERLAP
  const glassH = innerH - GLASS_GAP
  return { H, W, D, t, nd, glass, carcD, z0, innerW, innerH, inD, secW, secX, shelfYs, total: shelves * (nd + 1), glassW, glassH }
}

const spanOf = (c: FurnitureConfig, dividers: number) => layout({ ...c, dividers }).secW

export const bookshelf: Template = {
  id: 'bookshelf',
  label: 'Bookshelf',
  labelKa: 'სტელაჟი',
  keywords: /bookshel|bookcase|shelving unit|shelf unit|სტელაჟ|წიგნების თარო/,
  defaults: { height: 2000, width: 800, depth: 300, doors: 0, shelves: 4, drawers: 0, hanging: false, back: true, dividers: 0, front: 'open' },
  fields: ['height', 'width', 'depth', 'ceiling', 'shelves', 'dividers', 'back', 'front'],
  fieldLabels: { shelves: 'Shelves / section' },
  limits: { height: [300, 2800], width: [300, 2400], depth: [200, 500], shelves: [0, 12], dividers: [0, 6] },
  validate: (c) => (c.front === 'glass' && c.depth - (c.back ? BACK_T : 0) - TRACK_ZONE < 150 ? { depth: 'Too shallow for glass tracks' } : {}),

  getParts(c) {
    const L = layout(c)
    const { list, add } = partList()
    add('Side panel', 2, L.H, L.carcD, L.t)
    add('Top', 1, L.innerW, L.carcD, L.t)
    add('Bottom', 1, L.innerW, L.carcD, L.t)
    add('Divider', L.nd, L.innerH, L.inD, L.t)
    add('Shelf', L.total, L.secW - 2, L.inD - SETBACK, L.t)
    if (c.back) addBack(add, L.H, L.W)
    if (L.glass) add('Sliding glass panel', 2, L.glassH, L.glassW, GLASS_T, 'Glass', 'none')
    return list
  },

  get3D(c) {
    const L = layout(c)
    const { t, H, W, D, z0 } = L
    const out: Shape[] = [
      box(0, 0, z0, t, H, L.carcD),
      box(W - t, 0, z0, t, H, L.carcD),
      box(t, H - t, z0, L.innerW, t, L.carcD),
      box(t, 0, z0, L.innerW, t, L.carcD),
      ...L.secX.slice(1).map((x) => box(x - t, t, z0, t, L.innerH, L.inD)),
      ...L.secX.flatMap((x) => L.shelfYs.map((y) => box(x + 1, y, z0, L.secW - 2, t, L.inD - SETBACK))),
    ]
    if (c.back) out.unshift(backBox(H, W))
    if (L.glass) {
      const zTrack = D - TRACK_ZONE + 5
      out.push(box(t, t, zTrack, L.innerW, TRACK_H, TRACK_ZONE - 10, 'metal')) // bottom track
      out.push(box(t, H - t - TRACK_H, zTrack, L.innerW, TRACK_H, TRACK_ZONE - 10, 'metal')) // top track
      const y = t + GLASS_GAP / 2
      const travel = L.innerW - L.glassW // slides fully over the other panel
      out.push(slidingGroup('glassL', box(t, y, D - 32, L.glassW, L.glassH, GLASS_T, 'glass'), travel)) // back channel
      out.push(slidingGroup('glassR', box(W - t - L.glassW, y, D - 20, L.glassW, L.glassH, GLASS_T, 'glass'), -travel)) // front channel
    }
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
    if (L.glass)
      out.push({
        id: 'glass', severity: 'info',
        message: `Sliding glass: 2 × ${Math.round(L.glassW)}×${Math.round(L.glassH)} mm, 4 mm. Shelves/dividers set back ${TRACK_ZONE} mm for the tracks.`,
        suggestion: 'Order glass with polished edges; use tempered glass for panels over 1 m².',
      })
    return out
  },

  getHardware(c) {
    const L = layout(c)
    return [
      { name: 'Shelf supports', qty: L.total * 4, unit: 'pc' },
      { name: 'Aluminium sliding track (top + bottom)', qty: L.glass ? Math.round(2 * L.innerW) / 1000 : 0, unit: 'm', price: 'track' },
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
      ...(L.nd ? [`Fit ${plural(L.nd, 'divider')} at ${L.secX.slice(1).map((x) => Math.round(x - L.t)).join(', ')} mm from the left outer edge${L.glass ? `, flush with the back (${TRACK_ZONE} mm clear at the front)` : ''}.`] : []),
      c.back ? 'Check diagonals (±2 mm), nail the 3 mm HDF back.' : 'Check diagonals (±2 mm); fix one shelf with confirmat screws against racking.',
      ...(c.height > 1500 ? [TILT_STEP] : []),
      ...(L.total ? [`Insert ${plural(L.total, 'shelf', 'shelves')} on pins (${L.total * 4} supports).`] : []),
      ...(L.glass ? [`Screw the aluminium tracks under the top and on the bottom (${Math.round(L.innerW)} mm each); lift in the 2 glass panels (left in the back channel, right in the front), check they slide freely.`] : []),
      ...(c.height > ANTI_TIP_H ? ['On site: fix to the wall with the anti-tip bracket before loading.'] : []),
    ]
  },

  summary: (c) => `Sections: ${c.dividers + 1} · Shelves: ${c.shelves * (c.dividers + 1)} · Back: ${c.back ? 'yes' : 'no'} · Front: ${c.front === 'glass' ? 'sliding glass' : 'open'}`,
}
