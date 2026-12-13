import { T } from '../i18n'
import type { WardrobeConfig } from '../types'
import { COLORS, FABRICS } from '../types'
import { gel, type Estimate } from '../lib/calc'
import type { Check } from '../lib/checks'
import type { Optimization } from '../lib/optimize'
import { KERF, SHEET_L, SHEET_W } from '../lib/cutting'
import { getTemplate } from '../templates'
import { TILT_STEP } from '../templates/common'
import type { Pricing, WorkshopProfile } from '../lib/workshop'

const th = 'px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400'
const td = 'px-2 py-1.5'

export function PartsTable({ est }: { est: Estimate }) {
  return (
    <table className="w-full text-xs">
      <thead className="border-b border-slate-200">
        <tr>
          <th className={th}>#</th>
          <th className={th}>{T.parts.cols.part}</th>
          <th className={`${th} text-right`}>{T.parts.cols.qty}</th>
          <th className={`${th} text-right`}>{T.parts.cols.size}</th>
          <th className={th}>{T.parts.cols.mat}</th>
          <th className={th}>{T.parts.cols.edge}</th>
        </tr>
      </thead>
      <tbody>
        {est.parts.map((p, i) => (
          <tr key={p.id} className="border-b border-slate-100">
            <td className={`${td} text-slate-400`}>{i + 1}</td>
            <td className={`${td} font-medium`}>{p.name}</td>
            <td className={`${td} text-right`}>{p.qty}</td>
            <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{p.L} × {p.W} × {p.t}</td>
            <td className={td}>{T.mat[p.material] ?? p.material}</td>
            <td className={`${td} whitespace-nowrap text-slate-500`}>{p.edgeNote}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function PartsCostTab({ est, pricing, onEditPrices, onQuote, upholstered }: { est: Estimate; pricing: Pricing; onEditPrices: () => void; onQuote: () => void; upholstered?: boolean }) {
  const hw = (k: string) => est.hardware.filter((h) => h.price === k).reduce((s, h) => s + h.qty, 0)
  const stat = (label: string, value: string) => (
    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
    </div>
  )
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {est.dspArea > 0 && stat(T.parts.stats.dsp, `${est.dspArea.toFixed(2)} ${T.u.m2}`)}
        {est.hdfArea > 0 && stat(T.parts.stats.hdf, `${est.hdfArea.toFixed(2)} ${T.u.m2}`)}
        {est.edgeM > 0 && stat(T.parts.stats.edge, `${est.edgeM.toFixed(1)} ${T.u.m}`)}
        {est.hinges > 0 && stat(T.parts.stats.hinges, String(est.hinges))}
        {est.handles > 0 && stat(T.parts.stats.handles, String(est.handles))}
        {est.slides > 0 && stat(T.parts.stats.slides, String(est.slides))}
        {hw('plywood') > 0 && stat(T.parts.stats.plywood, `${hw('plywood').toFixed(2)} ${T.u.m2}`)}
        {hw('foam') > 0 && stat(T.parts.stats.foam, `${hw('foam').toFixed(2)} ${T.u.m3}`)}
        {hw('fabric') > 0 && stat(T.parts.stats.fabric, `${hw('fabric').toFixed(1)} ${T.u.m2}`)}
        {hw('leg') > 0 && stat(T.parts.stats.legs, String(hw('leg')))}
        {est.glassArea > 0 && stat(T.parts.stats.glass, `${est.glassArea.toFixed(2)} ${T.u.m2}`)}
        {est.hardware.some((h) => h.price === 'track') && stat(T.parts.stats.track, `${est.hardware.filter((h) => h.price === 'track').reduce((s, h) => s + h.qty, 0).toFixed(2)} ${T.u.m}`)}
      </div>
      <div className="rounded-lg border border-slate-200 bg-white">
        <PartsTable est={est} />
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold">{T.parts.costA}</h3>
          <button onClick={onEditPrices} className="text-xs font-medium text-teal-700 hover:underline">{T.parts.editPrices}</button>
        </div>
        <table className="w-full text-xs">
          <tbody>
            {[...est.lines, ...pricing.extraLines].map((l) => (
              <tr key={l.label} className="border-b border-slate-100">
                <td className="py-1.5">{l.label}</td>
                <td className="whitespace-nowrap py-1.5 pl-2 text-right tabular-nums text-slate-500">{l.unit === '%' ? `${l.qty}% × ${gel(l.price)}` : `${l.qty} ${l.unit} × ${l.price}`}</td>
                <td className="whitespace-nowrap py-1.5 pl-2 text-right font-medium tabular-nums">{gel(l.total)}</td>
              </tr>
            ))}
            <tr>
              <td className="pt-2 text-sm font-semibold" colSpan={2}>{T.parts.totalA}</td>
              <td className="whitespace-nowrap pt-2 text-right text-base font-bold tabular-nums text-teal-700">{gel(pricing.A)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-slate-400">
          {upholstered
            ? T.parts.noteUph
            : T.parts.note}
        </p>
      </div>
      <PriceBreakdown p={pricing} onEdit={onEditPrices} onQuote={onQuote} />
    </div>
  )
}

function PriceBreakdown({ p, onEdit, onQuote }: { p: Pricing; onEdit: () => void; onQuote: () => void }) {
  const line = (k: string, label: string, v: number, note: string) => (
    <tr className="border-b border-slate-100">
      <td className="w-6 py-1.5 font-semibold text-slate-400">{k}</td>
      <td className="py-1.5">{label}</td>
      <td className="py-1.5 text-right text-[11px] text-slate-400">{note}</td>
      <td className={`py-1.5 text-right font-medium tabular-nums ${v < 0 ? 'text-red-600' : ''}`}>{v < 0 ? '−' : '+'} {gel(Math.abs(v))}</td>
    </tr>
  )
  const total = (label: string, v: number, big?: boolean) => (
    <tr className={big ? '' : 'border-b border-slate-200 bg-slate-50'}>
      <td />
      <td className={`py-2 font-semibold ${big ? 'text-sm' : ''}`} colSpan={2}>= {label}</td>
      <td className={`py-2 text-right font-bold tabular-nums ${big ? 'text-lg text-teal-700' : ''}`}>{gel(v)}</td>
    </tr>
  )
  return (
    <div className="rounded-lg border border-teal-200 bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{T.breakdown.title}</h3>
        <button onClick={onEdit} className="text-xs font-medium text-teal-700 hover:underline">{T.breakdown.settings}</button>
      </div>
      <table className="w-full text-xs">
        <tbody>
          {line('A', T.breakdown.A, p.A, '')}
          {line('B', T.breakdown.B, p.B, p.notes.B)}
          {line('C', T.breakdown.C, p.C, p.notes.C)}
          {total(T.breakdown.cost, p.cost)}
          {line('D', T.breakdown.D, p.D, p.notes.D)}
          {line('E', T.breakdown.E, p.E, p.notes.E)}
          {total(T.breakdown.customer, p.customer, true)}
          {p.qty > 1 && (
            <tr className="text-slate-500">
              <td />
              <td className="py-1" colSpan={2}>{T.breakdown.perUnit(p.qty)}</td>
              <td className="py-1 text-right tabular-nums">{T.breakdown.unitLine(gel(p.perUnit.cost), gel(p.perUnit.customer))}</td>
            </tr>
          )}
        </tbody>
      </table>
      {p.D < 0 && <p className="mt-1 text-[11px] font-medium text-red-600">{T.breakdown.loss}</p>}
      <div className="mt-2 flex items-center justify-between">
        <p className="text-[11px] text-slate-400">{T.breakdown.deterministic}</p>
        <button onClick={onQuote} className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700">{T.breakdown.quote}</button>
      </div>
    </div>
  )
}

const SEV = {
  error: { box: 'border-red-200 bg-red-50', dot: 'bg-red-500' },
  warning: { box: 'border-amber-200 bg-amber-50', dot: 'bg-amber-500' },
  info: { box: 'border-sky-200 bg-sky-50', dot: 'bg-sky-500' },
  ok: { box: 'border-emerald-200 bg-emerald-50', dot: 'bg-emerald-500' },
}
const ORDER = { error: 0, warning: 1, info: 2, ok: 3 }

export function ChecksTab({ checks, onFix }: { checks: Check[]; onFix: (p: Partial<WardrobeConfig>) => void }) {
  const sorted = [...checks].sort((a, b) => ORDER[a.severity] - ORDER[b.severity])
  const errs = checks.filter((c) => c.severity === 'error').length
  const warns = checks.filter((c) => c.severity === 'warning').length
  return (
    <div className="space-y-2">
      <div className={`rounded-lg p-3 text-sm font-medium ${errs ? 'bg-red-600 text-white' : warns ? 'bg-amber-100 text-amber-900' : 'bg-emerald-600 text-white'}`}>
        {errs ? T.checks.errors(errs) : warns ? T.checks.warnings(warns) : T.checks.allOk}
      </div>
      {sorted.map((c) => (
        <div key={c.id} className={`rounded-lg border p-3 text-xs shadow-[0_1px_2px_rgb(15_23_42/0.04),0_2px_8px_-2px_rgb(15_23_42/0.08)] ${SEV[c.severity].box}`}>
          <div className="flex items-start gap-2">
            <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${SEV[c.severity].dot}`} />
            <div className="flex-1">
              <div className="font-medium text-slate-800">{c.message}</div>
              {c.suggestion && <div className="mt-1 text-slate-600">→ {c.suggestion}</div>}
            </div>
            {c.fix && (
              <button onClick={() => onFix(c.fix!.patch)} className="shrink-0 rounded-md bg-white px-2 py-1 font-medium text-teal-700 shadow-sm ring-1 ring-slate-200 hover:bg-teal-50">
                {c.fix.label}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export function CuttingTab({ est, opt, onApply, upholstered }: { est: Estimate; opt: Optimization | null; onApply: (p: Partial<WardrobeConfig>) => void; upholstered?: boolean }) {
  const { plan } = est
  if (upholstered)
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        <div className="mb-1 text-2xl">🛋️</div>
        {T.cutting.na}
        <div className="mt-1 text-xs text-slate-400">{T.cutting.naSub}</div>
      </div>
    )
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-[11px] text-slate-400">{T.cutting.sheets}</div><div className="text-lg font-bold">{plan.sheetCount}</div></div>
        <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-[11px] text-slate-400">{T.cutting.utilization}</div><div className="text-lg font-bold">{(plan.utilization * 100).toFixed(0)}%</div></div>
        <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-[11px] text-slate-400">{T.cutting.waste}</div><div className="text-lg font-bold">{plan.wasteArea.toFixed(2)} {T.u.m2}</div></div>
      </div>
      {opt ? (
        <div className="flex items-center gap-3 rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs">
          <span className="text-lg">💡</span>
          <div className="flex-1">
            <div className="font-semibold text-teal-900">
              {T.cutting.opt(opt.field, opt.from, opt.to, opt.sheetsSaved, gel(opt.gelSaved))}
            </div>
            <div className="text-teal-800/70">{T.cutting.optSub}</div>
          </div>
          <button onClick={() => onApply({ [opt.field]: opt.to })} className="rounded-md bg-teal-600 px-3 py-1.5 font-medium text-white hover:bg-teal-700">{T.cutting.apply}</button>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-500">{T.cutting.noOpt}</div>
      )}
      {plan.sheets.map((s, i) => (
        <div key={i} className="rounded-lg border border-slate-200 bg-white p-2">
          <div className="mb-1 flex justify-between text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">{T.cutting.sheet(i + 1)}</span>
            <span>{T.cutting.sheetInfo(SHEET_L, SHEET_W, s.placements.length)}</span>
          </div>
          <svg viewBox={`0 0 ${SHEET_L} ${SHEET_W}`} className="w-full rounded border border-slate-300 bg-slate-100">
            {s.placements.map((p, j) => {
              const fs = Math.max(34, Math.min(80, Math.min(p.w, p.h) * 0.2))
              const big = p.h > fs * 2.6 && p.w > fs * 4
              return (
                <g key={j}>
                  <rect x={p.x} y={p.y} width={p.w} height={p.h} fill="#ccfbf1" stroke="#0d9488" strokeWidth={6} />
                  {big ? (
                    <>
                      <text x={p.x + p.w / 2} y={p.y + p.h / 2 - fs * 0.15} fontSize={fs} textAnchor="middle" fill="#134e4a" fontWeight={600}>{p.label}</text>
                      <text x={p.x + p.w / 2} y={p.y + p.h / 2 + fs * 1.0} fontSize={fs * 0.85} textAnchor="middle" fill="#115e59">{p.dims}</text>
                    </>
                  ) : p.w > fs * 3 && p.h > fs * 1.2 ? (
                    <text x={p.x + p.w / 2} y={p.y + p.h / 2 + fs * 0.35} fontSize={fs * 0.85} textAnchor="middle" fill="#115e59">{p.dims}</text>
                  ) : null}
                </g>
              )
            })}
          </svg>
        </div>
      ))}
      <p className="text-[11px] text-slate-400">
        {T.cutting.footer(KERF)}
      </p>
    </div>
  )
}

export function ProductionSheet({ cfg, est, checks, onPrint }: { cfg: WardrobeConfig; est: Estimate; checks: Check[]; onPrint?: () => void }) {
  const tpl = getTemplate(cfg.type)
  const errs = checks.filter((c) => c.severity === 'error')
  const diag = Math.round(Math.sqrt(cfg.height ** 2 + cfg.depth ** 2))
  const tilt = T.production.tilt(diag, cfg.ceiling, diag > cfg.ceiling)
  const banded = [...new Set(est.parts.filter((p) => p.edgePerPiece > 0).map((p) => `${p.name.toLowerCase()} (${p.edgeNote})`))]
  const steps = tpl.upholstered ? [
    ...tpl.getSteps(cfg, { sheets: 0, edgeM: 0, hinges: 0 }),
    T.production.qcUph,
  ] : [
    T.production.stepCut(est.parts.filter((p) => p.material === 'DSP').reduce((s, p) => s + p.qty, 0), est.plan.sheetCount),
    T.production.stepEdge(est.edgeM.toFixed(1), banded.join(', ')),
    ...tpl.getSteps(cfg, { sheets: est.plan.sheetCount, edgeM: est.edgeM, hinges: Math.round(est.hinges / Math.max(1, cfg.quantity)) }).map((s) => (s === TILT_STEP ? tilt : s)),
    T.production.qcCab,
  ]
  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-base font-bold">{T.production.title(tpl.label)}</h3>
          <div className="text-slate-500">{cfg.customer || T.production.noCustomer} · {new Date().toLocaleDateString()}</div>
        </div>
        {onPrint && <button onClick={onPrint} className="rounded-md bg-teal-600 px-3 py-1.5 font-medium text-white hover:bg-teal-700 print:hidden">{T.production.print}</button>}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-white p-3">
        <div>{T.production.size}: <b>{cfg.height}×{cfg.width}×{cfg.depth} {T.u.mm}</b></div>
        <div>{T.production.material}: <b>{tpl.upholstered ? T.production.matUph(FABRICS[cfg.fabric].label) : T.production.matDsp(cfg.thickness, COLORS[cfg.color].label)}</b></div>
        <div>{T.production.type}: <b>{tpl.label}</b> · {T.production.quantity}: <b>{cfg.quantity} {T.u.pc}</b></div>
        <div>{tpl.upholstered ? <>{T.production.estimate}: <b>{T.production.rough}</b></> : <>{T.production.sheets}: <b>{est.plan.sheetCount}</b></>} · {T.production.parts}: <b>{est.parts.reduce((s, p) => s + p.qty, 0)}</b></div>
        <div className="col-span-2">{tpl.summary(cfg)}</div>
        {cfg.quantity > 1 && <div className="col-span-2 font-medium text-teal-800">{T.production.qtyNote(cfg.quantity)}</div>}
        {cfg.description && <div className="col-span-2 text-slate-500">{T.production.note}: {cfg.description}</div>}
      </div>
      {errs.length > 0 && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 font-medium text-red-800">
          {T.production.unresolved(errs.length, errs.map((e) => e.message).join(' '))}
        </div>
      )}
      <div>
        <h4 className="mb-1 font-semibold">{T.production.cutList}</h4>
        <div className="rounded-lg border border-slate-200 bg-white"><PartsTable est={est} /></div>
      </div>
      <div>
        <h4 className="mb-1 font-semibold">{T.production.hardware}</h4>
        <ul className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-white p-3">
          {est.hardware.map((h) => <li key={h.name}>☐ {h.name}: <b>{h.qty} {h.unit}</b></li>)}
        </ul>
      </div>
      <div>
        <h4 className="mb-1 font-semibold">{T.production.steps}</h4>
        <ol className="list-decimal space-y-1 rounded-lg border border-slate-200 bg-white p-3 pl-7">
          {steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>
      </div>
      <div className="grid grid-cols-3 gap-4 pt-4 text-slate-400">
        <div className="border-t border-slate-300 pt-1">{T.production.cutBy}</div>
        <div className="border-t border-slate-300 pt-1">{T.production.assembledBy}</div>
        <div className="border-t border-slate-300 pt-1">{T.production.qc}</div>
      </div>
    </div>
  )
}

/** Customer-facing quote: customer price only, no cost breakdown. */
export function QuoteSheet({ cfg, pricing, profile }: { cfg: WardrobeConfig; pricing: Pricing; profile: WorkshopProfile }) {
  const tpl = getTemplate(cfg.type)
  const today = new Date()
  const valid = new Date(today.getTime() + 14 * 864e5)
  const no = `Q-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}-${String(Math.round(pricing.customer)).slice(-3).padStart(3, '0')}`
  return (
    <div className="space-y-5 text-sm">
      <div className="flex items-start justify-between border-b border-slate-300 pb-3">
        <div>
          <div className="text-lg font-bold">{profile.name}</div>
          <div className="text-xs text-slate-500">{T.quote.title}</div>
        </div>
        <div className="text-right text-xs text-slate-600">
          <div>{T.quote.no} <b>{no}</b></div>
          <div>{T.quote.date}: {today.toLocaleDateString()}</div>
          <div>{T.quote.valid}: {valid.toLocaleDateString()}</div>
        </div>
      </div>
      <div className="text-xs">{T.quote.customer}: <b className="text-sm">{cfg.customer || '—'}</b></div>
      <table className="w-full text-xs">
        <tbody>
          <tr className="border-b border-slate-200"><td className="w-40 py-1.5 text-slate-500">{T.quote.item}</td><td className="py-1.5 font-medium">{tpl.label}</td></tr>
          <tr className="border-b border-slate-200"><td className="py-1.5 text-slate-500">{tpl.upholstered ? T.quote.sizeUph : T.quote.size}</td><td className="py-1.5">{cfg.height} × {cfg.width} × {cfg.depth} {T.u.mm}</td></tr>
          <tr className="border-b border-slate-200"><td className="py-1.5 text-slate-500">{T.quote.material}</td><td className="py-1.5">{tpl.upholstered ? T.quote.matUph(FABRICS[cfg.fabric].label) : T.production.matDsp(cfg.thickness, COLORS[cfg.color].label)}</td></tr>
          <tr className="border-b border-slate-200"><td className="py-1.5 text-slate-500">{T.quote.config}</td><td className="py-1.5">{tpl.summary(cfg)}</td></tr>
          <tr className="border-b border-slate-200"><td className="py-1.5 text-slate-500">{T.quote.qty}</td><td className="py-1.5">{cfg.quantity} {T.u.pc}</td></tr>
        </tbody>
      </table>
      <div className="flex items-end justify-between rounded-lg border-2 border-teal-600 p-4">
        <div className="text-sm font-semibold">{T.quote.price}</div>
        <div className="text-right">
          <div className="text-2xl font-bold">{gel(pricing.customer)}</div>
          {pricing.qty > 1 && <div className="text-xs text-slate-600">{T.quote.unitPrice(gel(pricing.perUnit.customer), pricing.qty)}</div>}
          <div className="text-xs text-slate-500">{profile.vat ? T.quote.inclVat(profile.vatPct) : T.quote.noVat}</div>
        </div>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600">
        {T.quote.terms.map((t) => <li key={t}>{t}</li>)}
      </ul>
      <div className="grid grid-cols-2 gap-8 pt-10 text-xs text-slate-400">
        <div className="border-t border-slate-300 pt-1">{T.quote.workshop}</div>
        <div className="border-t border-slate-300 pt-1">{T.quote.customerSign}</div>
      </div>
      <div className="text-right text-[10px] text-slate-400">{T.quote.madeWith(T.brand)}</div>
    </div>
  )
}
