import type { WardrobeConfig } from '../types'
import { COLORS } from '../types'

type NumKey = 'height' | 'width' | 'depth' | 'ceiling' | 'thickness' | 'doors' | 'shelves' | 'drawers'

export const LIMITS: Record<NumKey, [number, number]> = {
  height: [600, 3000],
  width: [300, 4000],
  depth: [300, 900],
  ceiling: [2000, 4500],
  thickness: [16, 25],
  doors: [1, 8],
  shelves: [0, 30],
  drawers: [0, 6],
}

const INT_KEYS: NumKey[] = ['doors', 'shelves', 'drawers']

export type Errors = Partial<Record<keyof WardrobeConfig, string>>

export function validate(c: WardrobeConfig): Errors {
  const e: Errors = {}
  for (const k of Object.keys(LIMITS) as NumKey[]) {
    const v = c[k]
    const [min, max] = LIMITS[k]
    if (!Number.isFinite(v)) e[k] = 'Required'
    else if (v < min || v > max) e[k] = `Must be ${min}–${max}`
    else if (INT_KEYS.includes(k) && !Number.isInteger(v)) e[k] = 'Whole number'
  }
  if (!e.height && !e.ceiling && c.height > c.ceiling) e.height = 'Higher than the room ceiling'
  if (!e.drawers && !e.height && c.drawers * 200 > c.height * 0.6) e.drawers = 'Too many drawers for this height'
  if (!c.customer.trim()) e.customer = 'Recommended'
  if (!(c.color in COLORS)) e.color = 'Unknown color'
  return e
}

/** Errors that should block (everything except soft hints). */
export function hardErrors(e: Errors): Errors {
  const { customer: _c, ...rest } = e
  return rest
}

/** Clamped copy used for 3D/calculations so the app never breaks on bad input. */
export function sanitize(c: WardrobeConfig): WardrobeConfig {
  const out = { ...c }
  for (const k of Object.keys(LIMITS) as NumKey[]) {
    const [min, max] = LIMITS[k]
    let v = Number.isFinite(c[k]) ? c[k] : min
    v = Math.min(max, Math.max(min, v))
    out[k] = INT_KEYS.includes(k) ? Math.round(v) : v
  }
  out.drawers = Math.min(out.drawers, Math.floor((out.height * 0.6) / 200))
  if (!(out.color in COLORS)) out.color = 'white'
  return out
}
