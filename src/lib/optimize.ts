import type { Prices, WardrobeConfig } from '../types'
import { estimate } from './calc'
import { validate, hardErrors } from './validate'

export interface Optimization {
  field: 'depth' | 'width'
  from: number
  to: number
  sheetsSaved: number
  gelSaved: number
}

const CANDIDATES: { field: Optimization['field']; delta: number }[] = [
  { field: 'depth', delta: -10 },
  { field: 'depth', delta: -20 },
  { field: 'depth', delta: -30 },
  { field: 'width', delta: -10 },
  { field: 'width', delta: -20 },
]
const MAX_CHANGE = 0.03

/** Try small dimension reductions (≤ 3%) and report the best one that saves a sheet. */
export function findOptimization(c: WardrobeConfig, prices: Prices): Optimization | null {
  const base = estimate(c, prices)
  let best: Optimization | null = null
  for (const { field, delta } of CANDIDATES) {
    if (Math.abs(delta) > c[field] * MAX_CHANGE) continue
    const next = { ...c, [field]: c[field] + delta }
    if (Object.keys(hardErrors(validate(next))).length) continue
    const e = estimate(next, prices)
    const sheetsSaved = base.plan.sheetCount - e.plan.sheetCount
    if (sheetsSaved <= 0) continue
    const cand = { field, from: c[field], to: next[field], sheetsSaved, gelSaved: base.total - e.total }
    if (!best || cand.sheetsSaved > best.sheetsSaved || (cand.sheetsSaved === best.sheetsSaved && Math.abs(delta) < best.from - best.to))
      best = cand
  }
  return best
}
