import type { ReactNode } from 'react'
import type { WardrobeConfig } from '../types'
import { COLORS, type ColorKey } from '../types'
import type { Errors } from '../lib/validate'
import AnalyzePanel from './AnalyzePanel'

interface Props {
  cfg: WardrobeConfig
  errors: Errors
  onChange: (patch: Partial<WardrobeConfig>) => void
}

const input = 'w-full rounded-md border bg-white px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-teal-500/40'

function Field({ label, error, children, soft }: { label: string; error?: string; children: ReactNode; soft?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      {children}
      {error && <span className={`mt-0.5 block text-[11px] ${soft ? 'text-amber-600' : 'text-red-600'}`}>{error}</span>}
    </label>
  )
}

function Num({ k, label, unit, cfg, errors, onChange, step = 1 }: { k: keyof WardrobeConfig; label: string; unit?: string } & Props & { step?: number }) {
  const v = cfg[k] as number
  return (
    <Field label={unit ? `${label} (${unit})` : label} error={errors[k]}>
      <div className="relative">
        <input
          type="number"
          step={step}
          className={`${input} ${errors[k] ? 'border-red-400' : 'border-slate-200'}`}
          value={Number.isFinite(v) ? v : ''}
          onChange={(e) => onChange({ [k]: e.target.value === '' ? NaN : Number(e.target.value) })}
        />
      </div>
    </Field>
  )
}

export default function OrderForm(props: Props) {
  const { cfg, errors, onChange } = props
  return (
    <div className="space-y-5 p-4">
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Order</h2>
        <Field label="Customer" error={errors.customer} soft>
          <input className={`${input} border-slate-200`} value={cfg.customer} placeholder="Customer name" onChange={(e) => onChange({ customer: e.target.value })} />
        </Field>
        <Field label="Description (Georgian or English)">
          <textarea
            rows={3}
            className={`${input} resize-none border-slate-200`}
            value={cfg.description}
            placeholder="e.g. Wardrobe 2200x1800x600, 3 doors, 5 shelves, 2 drawers, hanging rail, white"
            onChange={(e) => onChange({ description: e.target.value })}
          />
        </Field>
        <AnalyzePanel description={cfg.description} onApply={onChange} />
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Dimensions</h2>
        <div className="grid grid-cols-3 gap-2">
          <Num {...props} k="height" label="Height" unit="mm" />
          <Num {...props} k="width" label="Width" unit="mm" />
          <Num {...props} k="depth" label="Depth" unit="mm" />
        </div>
        <Num {...props} k="ceiling" label="Room ceiling height" unit="mm" />
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Material</h2>
        <div className="grid grid-cols-2 gap-2">
          <Field label="DSP thickness">
            <select className={`${input} border-slate-200`} value={cfg.thickness} onChange={(e) => onChange({ thickness: Number(e.target.value) })}>
              {[16, 18, 25].map((t) => <option key={t} value={t}>{t} mm</option>)}
            </select>
          </Field>
          <Field label="Color" error={errors.color}>
            <select className={`${input} border-slate-200`} value={cfg.color} onChange={(e) => onChange({ color: e.target.value as ColorKey })}>
              {Object.entries(COLORS).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
            </select>
          </Field>
        </div>
        <div className="flex gap-1.5">
          {Object.entries(COLORS).map(([k, c]) => (
            <button
              key={k}
              title={c.label}
              onClick={() => onChange({ color: k as ColorKey })}
              className={`h-6 w-6 rounded-full border ${cfg.color === k ? 'ring-2 ring-teal-500 ring-offset-1' : 'border-slate-300'}`}
              style={{ background: c.hex }}
            />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Interior</h2>
        <div className="grid grid-cols-3 gap-2">
          <Num {...props} k="doors" label="Doors" />
          <Num {...props} k="shelves" label="Shelves" />
          <Num {...props} k="drawers" label="Drawers" />
        </div>
        <label className="flex cursor-pointer items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
          <span>Hanging section (rail)</span>
          <input type="checkbox" className="h-4 w-4 accent-teal-600" checked={cfg.hanging} onChange={(e) => onChange({ hanging: e.target.checked })} />
        </label>
      </section>
    </div>
  )
}
