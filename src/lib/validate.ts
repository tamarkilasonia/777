import { T } from '../i18n'
import type { FurnitureConfig } from '../types'
import { COLORS, FABRICS } from '../types'
import { getTemplate, TEMPLATES } from '../templates'
import type { Errors, NumKey } from '../templates/types'

export type { Errors } from '../templates/types'

/** Base limits; each furniture type narrows them via `limits`. */
const BASE: Record<NumKey, [number, number]> = {
  height: [300, 3000],
  width: [300, 4000],
  depth: [200, 900],
  ceiling: [2000, 4500],
  thickness: [16, 25],
  doors: [0, 8],
  shelves: [0, 30],
  drawers: [0, 10],
  dividers: [0, 10],
  seats: [1, 6],
  cushions: [0, 10],
  doorWidth: [500, 1500],
  baseDia: [300, 900],
  quantity: [1, 50],
}
const INT_KEYS: NumKey[] = ['doors', 'shelves', 'drawers', 'dividers', 'seats', 'cushions', 'quantity']

export const limitsFor = (c: FurnitureConfig): Record<NumKey, [number, number]> => ({ ...BASE, ...getTemplate(c.type).limits })

export function validate(c: FurnitureConfig): Errors {
  const tpl = getTemplate(c.type)
  const lim = limitsFor(c)
  const used = new Set<string>([...tpl.fields, 'quantity', ...(tpl.upholstered ? [] : ['thickness'])])
  const e: Errors = {}
  for (const k of Object.keys(lim) as NumKey[]) {
    if (!used.has(k)) continue
    const v = c[k]
    const [min, max] = lim[k]
    if (!Number.isFinite(v)) e[k] = T.validate.required
    else if (v < min || v > max) e[k] = T.validate.range(min, max)
    else if (INT_KEYS.includes(k) && !Number.isInteger(v)) e[k] = T.validate.whole
  }
  if (used.has('ceiling') && !e.height && !e.ceiling && c.height > c.ceiling) e.height = T.validate.aboveCeiling
  if (!(c.type in TEMPLATES)) e.type = T.validate.unknownType
  if (!c.customer.trim()) e.customer = T.validate.recommended
  if (!(c.color in COLORS)) e.color = T.validate.unknownColor
  if (!Object.keys(e).some((k) => k !== 'customer')) Object.assign(e, tpl.validate?.(c))
  return e
}

/** Errors that should block (everything except soft hints). */
export function hardErrors(e: Errors): Errors {
  const { customer: _c, ...rest } = e
  return rest
}

/** Clamped copy used for 3D/calculations so the app never breaks on bad input. */
export function sanitize(c: FurnitureConfig): FurnitureConfig {
  const out = { ...c }
  if (!(out.type in TEMPLATES)) out.type = 'wardrobe'
  const lim = limitsFor(out)
  for (const k of Object.keys(lim) as NumKey[]) {
    const [min, max] = lim[k]
    let v = Number.isFinite(c[k]) ? c[k] : min
    v = Math.min(max, Math.max(min, v))
    out[k] = INT_KEYS.includes(k) ? Math.round(v) : v
  }
  if (typeof out.back !== 'boolean') out.back = true
  if (out.front !== 'glass') out.front = 'open'
  if (out.sofaShape !== 'curved') out.sofaShape = 'straight'
  if (out.armrests !== 'square') out.armrests = 'rounded'
  if (!(out.fabric in FABRICS)) out.fabric = 'grey'
  if (!(out.color in COLORS)) out.color = 'white'
  if (!['rect', 'square', 'round', 'oval'].includes(out.tableShape)) out.tableShape = 'rect'
  if (out.tableBase !== 'pedestal') out.tableBase = 'legs'
  if (out.legMat !== 'metal') out.legMat = 'wood'
  if (typeof out.apron !== 'boolean') out.apron = true
  return getTemplate(out.type).sanitize?.(out) ?? out
}
