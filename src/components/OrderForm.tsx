import type { ReactNode } from 'react'
import type { WardrobeConfig } from '../types'
import { COLORS, type ColorKey } from '../types'
import type { Errors } from '../lib/validate'
import AnalyzePanel from './AnalyzePanel'
import { getTemplate, TEMPLATES, TYPE_ORDER, withType } from '../templates'
import type { FieldKey } from '../templates/types'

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
  const tpl = getTemplate(cfg.type)
  const has = (f: FieldKey) => tpl.fields.includes(f)
  const lbl = (f: FieldKey, d: string) => tpl.fieldLabels?.[f] ?? d
  const counts = (['doors', 'shelves', 'drawers', 'dividers'] as const).filter(has)
  const DEF_LABELS = { doors: 'Doors', shelves: 'Shelves', drawers: 'Drawers', dividers: 'Dividers' }
  return (
    <div className="space-y-5 p-4">
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Furniture type</h2>
        <div className="grid grid-cols-2 gap-1.5">
          {TYPE_ORDER.map((t) => (
            <button
              key={t}
              onClick={() => t !== cfg.type && onChange(withType(cfg, t))}
              className={`rounded-md border px-2 py-1.5 text-left text-xs ${cfg.type === t ? 'border-teal-500 bg-teal-50 text-teal-800 ring-1 ring-teal-500' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}
            >
              <div className="font-medium">{TEMPLATES[t].label}</div>
              <div className="text-[11px] text-slate-400">{TEMPLATES[t].labelKa}</div>
            </button>
          ))}
        </div>
      </section>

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
        <AnalyzePanel cfg={cfg} onApply={onChange} />
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Dimensions</h2>
        <div className="grid grid-cols-3 gap-2">
          <Num {...props} k="height" label="Height" unit="mm" />
          <Num {...props} k="width" label="Width" unit="mm" />
          <Num {...props} k="depth" label="Depth" unit="mm" />
        </div>
        {has('ceiling') && <Num {...props} k="ceiling" label="Room ceiling height" unit="mm" />}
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
        {counts.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {counts.map((k) => <Num key={k} {...props} k={k} label={lbl(k, DEF_LABELS[k])} />)}
          </div>
        )}
        {has('front') && (
          <Field label="Front">
            <div className="grid grid-cols-2 gap-1 rounded-md border border-slate-200 bg-white p-1">
              {([['open', 'Open'], ['glass', 'Sliding glass doors']] as const).map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => onChange({ front: v })}
                  className={`rounded px-2 py-1 text-xs font-medium ${cfg.front === v ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </Field>
        )}
        {(['hanging', 'back'] as const).filter(has).map((k) => (
          <label key={k} className="flex cursor-pointer items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
            <span>{lbl(k, k === 'hanging' ? 'Hanging section (rail)' : 'Back panel (HDF)')}</span>
            <input type="checkbox" className="h-4 w-4 accent-teal-600" checked={cfg[k]} onChange={(e) => onChange({ [k]: e.target.checked })} />
          </label>
        ))}
      </section>
    </div>
  )
}
