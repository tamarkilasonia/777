import type { FurnitureConfig } from '../types'
import { getTemplate } from '../templates'
import type { Check } from '../templates/types'
import type { Estimate } from './calc'

export type { Check, Severity } from '../templates/types'

const TILT_MARGIN = 10

/** Shared checks (tilt-up, oversize parts) + the furniture type's own rules. */
export function runChecks(c: FurnitureConfig, est: Estimate): Check[] {
  const tpl = getTemplate(c.type)
  const out: Check[] = []

  // Tilt-up: tall carcasses are assembled lying down and rotated upright.
  if (tpl.fields.includes('ceiling')) {
    const diag = Math.sqrt(c.height ** 2 + c.depth ** 2)
    if (diag > c.ceiling) {
      const maxH = Math.floor((Math.sqrt(c.ceiling ** 2 - c.depth ** 2) - TILT_MARGIN) / 10) * 10
      const lower = Math.round((c.height * 0.3) / 10) * 10
      out.push({
        id: 'tilt', severity: 'error',
        message: `Can't be stood up during assembly: tilt diagonal ${Math.round(diag)} mm > ceiling ${c.ceiling} mm.`,
        suggestion: `Reduce height to ≤ ${maxH} mm, or build two stacked modules (e.g. ${c.height - lower} + ${lower} mm).`,
        fix: maxH >= 300 ? { label: `Set height ${maxH}`, patch: { height: maxH } } : undefined,
      })
    } else {
      out.push({ id: 'tilt', severity: 'ok', message: `Tilt-up OK: diagonal ${Math.round(diag)} mm ≤ ceiling ${c.ceiling} mm.` })
    }
  }

  if (est.plan.oversize.length)
    out.push({
      id: 'oversize', severity: 'error',
      message: `Part(s) larger than a 2800×2070 sheet: ${est.plan.oversize.join(', ')}.`,
      suggestion: 'Split into two modules or reduce the dimension.',
    })

  return [...out, ...tpl.getChecks(c)]
}
