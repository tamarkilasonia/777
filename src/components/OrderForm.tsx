import type { ReactNode } from 'react'
import type { WardrobeConfig } from '../types'
import { COLORS, FABRICS, type ColorKey, type FabricKey } from '../types'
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

function Field({ label, error, children, soft, group }: { label: string; error?: string; children: ReactNode; soft?: boolean; group?: boolean }) {
  const Tag = group ? 'div' : 'label' // a <label> around buttons would forward clicks on its text to the first button
  return (
    <Tag className="block">
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      {children}
      {error && <span className={`mt-0.5 block text-[11px] ${soft ? 'text-amber-600' : 'text-red-600'}`}>{error}</span>}
    </Tag>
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

/** Segmented control (2–3 options). */
function Seg<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <Field label={label} group>
      <div className={`grid gap-1 rounded-md border border-slate-200 bg-white p-1`} style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
        {options.map(([v, text]) => (
          <button
            key={v}
            onClick={() => onPick(v)}
            className={`rounded px-2 py-1 text-xs font-medium ${value === v ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {text}
          </button>
        ))}
      </div>
    </Field>
  )
}

export default function OrderForm(rawProps: Props) {
  const { cfg, errors } = rawProps
  const tpl = getTemplate(cfg.type)
  // template may link fields / apply presets (e.g. round table: depth = diameter)
  const onChange = (patch: Partial<WardrobeConfig>) => rawProps.onChange(tpl.adjust ? tpl.adjust(cfg, patch) : patch)
  const props = { ...rawProps, onChange }
  const has = (f: FieldKey) => tpl.fields.includes(f)
  const labels = typeof tpl.fieldLabels === 'function' ? tpl.fieldLabels(cfg) : tpl.fieldLabels
  const lbl = (f: FieldKey, d: string) => labels?.[f] ?? d
  const hideDepth = tpl.hideDepth?.(cfg) ?? false
  const curvedTop = cfg.tableShape === 'round' || cfg.tableShape === 'oval'
  const counts = (['doors', 'shelves', 'drawers', 'dividers', 'seats', 'cushions'] as const).filter(has)
  const DEF_LABELS = { doors: 'Doors', shelves: 'Shelves', drawers: 'Drawers', dividers: 'Dividers', seats: 'Seats', cushions: 'Cushions' }
  return (
    <div className="space-y-5 p-4">
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Furniture type</h2>
        <div className="grid grid-cols-2 gap-1.5">
          {TYPE_ORDER.map((t) => (
            <button
              key={t}
              onClick={() => t !== cfg.type && rawProps.onChange(withType(cfg, t))}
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
        <AnalyzePanel cfg={cfg} onApply={rawProps.onChange} />
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Dimensions</h2>
        <div className={`grid gap-2 ${hideDepth ? 'grid-cols-2' : 'grid-cols-3'}`}>
          <Num {...props} k="height" label="Height" unit="mm" />
          <Num {...props} k="width" label={lbl('width', 'Width')} unit="mm" />
          {!hideDepth && <Num {...props} k="depth" label={lbl('depth', 'Depth')} unit="mm" />}
        </div>
        {has('ceiling') && <Num {...props} k="ceiling" label="Room ceiling height" unit="mm" />}
      </section>

      {!tpl.upholstered && <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Material</h2>
        <div className="grid grid-cols-2 gap-2">
          <Field label={lbl('thickness', 'DSP thickness')}>
            <select className={`${input} border-slate-200`} value={cfg.thickness} onChange={(e) => onChange({ thickness: Number(e.target.value) })}>
              {(tpl.thicknesses ?? [16, 18, 25]).map((t) => <option key={t} value={t}>{t} mm</option>)}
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
      </section>}

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{tpl.optionsTitle ?? (tpl.upholstered ? 'Sofa options' : 'Interior')}</h2>
        {has('tableShape') && <Seg label="Top shape" value={cfg.tableShape} options={[['rect', 'Rect.'], ['square', 'Square'], ['round', 'Round'], ['oval', 'Oval']]} onPick={(v) => onChange({ tableShape: v })} />}
        {has('tableBase') && (curvedTop
          ? <Seg label="Base" value={cfg.tableBase} options={[['legs', '4 legs'], ['pedestal', 'Pedestal']]} onPick={(v) => onChange({ tableBase: v })} />
          : <p className="text-[11px] text-slate-500">Base: 4 legs <span className="text-slate-400">(pedestal available for round / oval tops)</span></p>)}
        {has('legMat') && <Seg label={cfg.tableBase === 'pedestal' && curvedTop ? 'Column material' : 'Leg material'} value={cfg.legMat} options={[['wood', 'Wood'], ['metal', 'Metal']]} onPick={(v) => onChange({ legMat: v })} />}
        {has('baseDia') && cfg.tableBase === 'pedestal' && curvedTop && <Num {...props} k="baseDia" label="Base disc Ø" unit="mm" />}
        {has('sofaShape') && <Seg label="Shape" value={cfg.sofaShape} options={[['straight', 'Straight'], ['curved', 'Curved']]} onPick={(v) => onChange({ sofaShape: v })} />}
        {has('armrests') && <Seg label="Armrests" value={cfg.armrests} options={[['rounded', 'Rounded'], ['square', 'Square']]} onPick={(v) => onChange({ armrests: v })} />}
        {counts.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {counts.map((k) => <Num key={k} {...props} k={k} label={lbl(k, DEF_LABELS[k])} />)}
          </div>
        )}
        {has('front') && <Seg label="Front" value={cfg.front} options={[['open', 'Open'], ['glass', 'Sliding glass doors']]} onPick={(v) => onChange({ front: v })} />}
        {has('fabric') && (
          <Field label={`Fabric — ${FABRICS[cfg.fabric].label}`} group>
            <div className="flex gap-1.5">
              {Object.entries(FABRICS).map(([k, f]) => (
                <button
                  key={k}
                  title={f.label}
                  onClick={() => onChange({ fabric: k as FabricKey })}
                  className={`h-7 w-7 rounded-full border ${cfg.fabric === k ? 'ring-2 ring-teal-500 ring-offset-1' : 'border-slate-300'}`}
                  style={{ background: f.hex }}
                />
              ))}
            </div>
          </Field>
        )}
        {has('doorWidth') && <Num {...props} k="doorWidth" label="Door width (delivery)" unit="mm" />}
        {(['hanging', 'back', 'apron'] as const).filter(has).filter((k) => k !== 'apron' || !(cfg.tableBase === 'pedestal' && curvedTop)).map((k) => (
          <label key={k} className="flex cursor-pointer items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
            <span>{lbl(k, { hanging: 'Hanging section (rail)', back: 'Back panel (HDF)', apron: 'Apron (frame under the top)' }[k])}</span>
            <input type="checkbox" className="h-4 w-4 accent-teal-600" checked={cfg[k]} onChange={(e) => onChange({ [k]: e.target.checked })} />
          </label>
        ))}
      </section>
    </div>
  )
}
