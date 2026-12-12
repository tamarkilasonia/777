import type { WardrobeConfig } from '../types'
import { buildLayout, hingesPerDoor, type Estimate } from './calc'

export type Severity = 'error' | 'warning' | 'info' | 'ok'

export interface Check {
  id: string
  severity: Severity
  message: string
  suggestion?: string
  fix?: { label: string; patch: Partial<WardrobeConfig> }
}

const MAX_SHELF_SPAN = 800
const MAX_DOOR_W = 600
const TILT_MARGIN = 10

const maxShelfSpan = (c: WardrobeConfig) =>
  Math.max(0, ...buildLayout(c).sections.filter((s) => s.shelfYs.length).map((s) => s.width))

export function runChecks(c: WardrobeConfig, est: Estimate): Check[] {
  const out: Check[] = []
  const L = est.layout

  // 1. Tilt-up: the carcass is assembled lying down and rotated upright.
  const diag = Math.sqrt(c.height ** 2 + c.depth ** 2)
  if (diag > c.ceiling) {
    const maxH = Math.floor((Math.sqrt(c.ceiling ** 2 - c.depth ** 2) - TILT_MARGIN) / 10) * 10
    const lower = Math.round(c.height * 0.3 / 10) * 10
    out.push({
      id: 'tilt',
      severity: 'error',
      message: `Can't be stood up during assembly: tilt diagonal ${Math.round(diag)} mm > ceiling ${c.ceiling} mm.`,
      suggestion: `Reduce height to ≤ ${maxH} mm, or build two stacked modules (e.g. ${c.height - lower} + ${lower} mm).`,
      fix: maxH >= 600 ? { label: `Set height ${maxH}`, patch: { height: maxH } } : undefined,
    })
  } else {
    out.push({ id: 'tilt', severity: 'ok', message: `Tilt-up OK: diagonal ${Math.round(diag)} mm ≤ ceiling ${c.ceiling} mm.` })
  }

  // 2. Shelf span
  const sagging = L.sections.filter((s) => s.shelfYs.length && s.width > MAX_SHELF_SPAN)
  if (sagging.length) {
    let doors = c.doors
    while (doors < 8 && maxShelfSpan({ ...c, doors }) > MAX_SHELF_SPAN) doors++
    const ok = maxShelfSpan({ ...c, doors }) <= MAX_SHELF_SPAN
    out.push({
      id: 'span',
      severity: 'warning',
      message: `Shelf span ${sagging.map((s) => Math.round(s.width)).join(', ')} mm > ${MAX_SHELF_SPAN} mm — ${c.thickness} mm DSP shelves will sag.`,
      suggestion: ok ? `Add a divider: use ${doors} doors (adds ${Math.ceil(doors / 2) - 1 - L.dividerXs.length} divider).` : 'Add a vertical divider or use thicker shelves.',
      fix: ok && doors !== c.doors ? { label: `Use ${doors} doors`, patch: { doors } } : undefined,
    })
  } else if (L.sections.some((s) => s.shelfYs.length)) {
    out.push({ id: 'span', severity: 'ok', message: `Shelf spans ≤ ${MAX_SHELF_SPAN} mm.` })
  }

  // 3. Hinges per door
  const hpd = hingesPerDoor(L.doorH)
  out.push({ id: 'hinges', severity: 'info', message: `Door height ${Math.round(L.doorH)} mm → ${hpd} hinges per door (${hpd * c.doors} total).` })

  // 4. Door width
  const doorW = L.doors[0].width
  if (doorW > MAX_DOOR_W) {
    let k = c.doors
    while (k < 8 && (c.width - 2 - 2 * (k - 1)) / k > MAX_DOOR_W) k++
    out.push({
      id: 'doorw',
      severity: 'warning',
      message: `Door width ${Math.round(doorW)} mm > ${MAX_DOOR_W} mm — heavy door, hinge overload and large swing.`,
      suggestion: `Use ${k} doors (≈ ${Math.round((c.width - 2 - 2 * (k - 1)) / k)} mm each).`,
      fix: k !== c.doors ? { label: `Use ${k} doors`, patch: { doors: k } } : undefined,
    })
  } else {
    out.push({ id: 'doorw', severity: 'ok', message: `Door width ${Math.round(doorW)} mm ≤ ${MAX_DOOR_W} mm.` })
  }

  // Extra: parts that don't fit a sheet
  if (est.plan.oversize.length)
    out.push({
      id: 'oversize',
      severity: 'error',
      message: `Part(s) larger than a 2800×2070 sheet: ${est.plan.oversize.join(', ')}.`,
      suggestion: 'Split into two modules or reduce the dimension.',
    })

  // Extra: shelves have nowhere to go
  if (L.shelvesDropped)
    out.push({
      id: 'dropped',
      severity: 'warning',
      message: `Only one section and it is hanging — ${L.shelvesDropped} shelves are ignored.`,
      suggestion: 'Add doors (more sections) or turn off the hanging section.',
      fix: { label: 'Use 3 doors', patch: { doors: Math.max(3, c.doors) } },
    })

  // Extra: hanging height above drawers
  const hs = L.sections.find((s) => s.hanging)
  if (hs && L.railY - hs.zoneBottom < 1000)
    out.push({
      id: 'hangh',
      severity: 'warning',
      message: `Only ${Math.round(L.railY - hs.zoneBottom)} mm free below the rail — too short for shirts (≥ 1000 mm).`,
      suggestion: 'Move drawers to another section (add doors) or reduce drawer count.',
    })

  return out
}
