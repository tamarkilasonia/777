import { T } from '../i18n'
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
        message: T.checks.tilt(Math.round(diag), c.ceiling),
        suggestion: T.checks.tiltSug(maxH, c.height - lower, lower),
        fix: maxH >= 300 ? { label: T.checks.tiltFix(maxH), patch: { height: maxH } } : undefined,
      })
    } else {
      out.push({ id: 'tilt', severity: 'ok', message: T.checks.tiltOk(Math.round(diag), c.ceiling) })
    }
  }

  if (est.plan.oversize.length)
    out.push({
      id: 'oversize', severity: 'error',
      message: T.checks.oversize(est.plan.oversize.join(', ')),
      suggestion: T.checks.oversizeSug,
    })

  return [...out, ...tpl.getChecks(c)]
}
