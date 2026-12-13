import { useState, type ReactNode } from 'react'
import type { Prices, SavedOrder } from '../types'
import { gel } from '../lib/calc'
import { DEFAULT_PROFILE, hourlyRate, monthlyOverhead, overheadPerOrder, type WorkshopProfile } from '../lib/workshop'
import { TEMPLATES, TYPE_ORDER as TYPES } from '../templates'

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4" onClick={onClose}>
      <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} rounded-xl bg-white p-5 shadow-xl`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

const PRICE_FIELDS: { k: keyof Prices; label: string; unit: string }[] = [
  { k: 'dsp', label: 'DSP board', unit: 'GEL / m²' },
  { k: 'hdf', label: 'HDF back 3 mm', unit: 'GEL / m²' },
  { k: 'edge', label: 'Edge banding', unit: 'GEL / m' },
  { k: 'hinge', label: 'Hinge', unit: 'GEL / pc' },
  { k: 'handle', label: 'Handle', unit: 'GEL / pc' },
  { k: 'slide', label: 'Drawer slides', unit: 'GEL / pair' },
  { k: 'glass', label: 'Glass 4 mm', unit: 'GEL / m²' },
  { k: 'track', label: 'Sliding track', unit: 'GEL / m' },
  { k: 'plywood', label: 'Sofa plywood', unit: 'GEL / m²' },
  { k: 'foam', label: 'Foam', unit: 'GEL / m³' },
  { k: 'fabric', label: 'Fabric', unit: 'GEL / m²' },
  { k: 'leg', label: 'Sofa leg', unit: 'GEL / pc' },
  { k: 'tableLegWood', label: 'Table leg, wood', unit: 'GEL / pc' },
  { k: 'tableLegMetal', label: 'Table leg, metal', unit: 'GEL / pc' },
  { k: 'pedestal', label: 'Table pedestal', unit: 'GEL / pc' },
]

const OVERHEAD: { k: keyof WorkshopProfile['overhead']; label: string }[] = [
  { k: 'rent', label: 'Rent' },
  { k: 'electricity', label: 'Electricity' },
  { k: 'depreciation', label: 'Machine depreciation' },
  { k: 'other', label: 'Other' },
]

function Num({ value, onChange, step = 1, w = 'w-20' }: { value: number; onChange: (n: number) => void; step?: number; w?: string }) {
  return (
    <input
      type="number"
      min={0}
      step={step}
      className={`${w} rounded-md border border-slate-200 px-2 py-1 text-right text-sm tabular-nums outline-none focus:ring-2 focus:ring-teal-500/40 ${Number.isFinite(value) && value >= 0 ? '' : 'border-red-400 bg-red-50'}`}
      value={Number.isFinite(value) ? value : ''}
      onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
    />
  )
}

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        {aside}
      </div>
      {children}
    </div>
  )
}

function Toggle<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs">
      {options.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)} className={`rounded px-2.5 py-1 font-medium ${value === v ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500'}`}>{l}</button>
      ))}
    </div>
  )
}

const okNum = (n: number) => Number.isFinite(n) && n >= 0

export function WorkshopModal({ profile, onSave, onClose }: { profile: WorkshopProfile; onSave: (p: WorkshopProfile) => void; onClose: () => void }) {
  const [d, setD] = useState(profile)
  const set = (patch: Partial<WorkshopProfile>) => setD((x) => ({ ...x, ...patch }))
  const nums = [
    ...Object.values(d.prices), ...Object.values(d.laborPerItem), ...Object.values(d.hoursPerItem), ...Object.values(d.overhead),
    d.salary, d.marginPct, d.multiplier, d.vatPct,
  ]
  const valid = nums.every(okNum) && d.hoursPerMonth > 0 && d.ordersPerMonth >= 1 && d.name.trim() !== ''
  const rate = hourlyRate(d)
  const perOrder = overheadPerOrder(d)
  const row = 'flex items-center gap-3 text-sm'
  return (
    <Modal title="Workshop settings" onClose={onClose} wide>
      <div className="-mx-1 max-h-[70vh] space-y-3 overflow-y-auto px-1">
        <div className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">Illustrative defaults — set your own workshop values. Saved in this browser only.</div>
        <label className={row}>
          <span className="w-32 text-slate-600">Workshop name</span>
          <input className="flex-1 rounded-md border border-slate-200 px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-teal-500/40" value={d.name} onChange={(e) => set({ name: e.target.value })} />
        </label>

        <Section title="Materials & hardware">
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
            {PRICE_FIELDS.map(({ k, label, unit }) => (
              <label key={k} className={row}>
                <span className="flex-1 text-xs">{label}</span>
                <Num step={0.5} value={d.prices[k]} onChange={(n) => set({ prices: { ...d.prices, [k]: n } })} />
                <span className="w-16 text-[11px] text-slate-400">{unit}</span>
              </label>
            ))}
          </div>
        </Section>

        <Section title="B · Labor" aside={<Toggle value={d.laborMode} options={[['item', 'Per item'], ['hourly', 'Hourly']]} onChange={(v) => set({ laborMode: v })} />}>
          {d.laborMode === 'hourly' && (
            <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-xs text-slate-600">Gross monthly salary</span>
              <Num value={d.salary} onChange={(n) => set({ salary: n })} />
              <span className="text-xs text-slate-400">GEL ÷</span>
              <Num value={d.hoursPerMonth} onChange={(n) => set({ hoursPerMonth: n })} w="w-16" />
              <span className="text-xs text-slate-400">h/month =</span>
              <b className="tabular-nums text-teal-700">{Number.isFinite(rate) && d.hoursPerMonth > 0 ? `${rate.toFixed(2)} GEL` : "—"} / h</b>
            </div>
          )}
          <table className="w-full text-xs">
            <thead className="text-slate-400">
              <tr>
                <th className="py-1 text-left font-normal">Furniture type</th>
                <th className="py-1 text-right font-normal">{d.laborMode === 'hourly' ? 'Hours per item' : 'GEL per item'}</th>
                <th className="py-1 text-right font-normal">Labor / item</th>
              </tr>
            </thead>
            <tbody>
              {TYPES.map((t) => (
                <tr key={t} className="border-t border-slate-100">
                  <td className="py-1">{TEMPLATES[t].label}</td>
                  <td className="py-1 text-right">
                    {d.laborMode === 'hourly'
                      ? <Num step={0.5} w="w-16" value={d.hoursPerItem[t]} onChange={(n) => set({ hoursPerItem: { ...d.hoursPerItem, [t]: n } })} />
                      : <Num step={5} w="w-16" value={d.laborPerItem[t]} onChange={(n) => set({ laborPerItem: { ...d.laborPerItem, [t]: n } })} />}
                  </td>
                  <td className="py-1 text-right tabular-nums text-slate-600">
                    {d.laborMode === 'hourly' ? (Number.isFinite(d.hoursPerItem[t] * rate) && d.hoursPerMonth > 0 ? gel(d.hoursPerItem[t] * rate) : '—') : okNum(d.laborPerItem[t]) ? gel(d.laborPerItem[t]) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title="C · Overhead">
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
            {OVERHEAD.map(({ k, label }) => (
              <label key={k} className={row}>
                <span className="flex-1 text-xs">{label}</span>
                <Num step={50} value={d.overhead[k]} onChange={(n) => set({ overhead: { ...d.overhead, [k]: n } })} />
                <span className="w-16 text-[11px] text-slate-400">GEL / month</span>
              </label>
            ))}
            <label className={row}>
              <span className="flex-1 text-xs">Orders per month</span>
              <Num value={d.ordersPerMonth} onChange={(n) => set({ ordersPerMonth: n })} />
              <span className="w-16 text-[11px] text-slate-400">orders</span>
            </label>
          </div>
          <div className="mt-2 text-sm">
            {gel(monthlyOverhead(d) || 0)} / {d.ordersPerMonth || '—'} = <b className="tabular-nums text-teal-700">{d.ordersPerMonth >= 1 && Number.isFinite(perOrder) ? gel(perOrder) : '—'} per order</b>
          </div>
        </Section>

        <Section title="D · Margin & E · VAT" aside={<Toggle value={d.pricingMode} options={[['costplus', 'Cost + margin'], ['multiplier', 'Multiplier']]} onChange={(v) => set({ pricingMode: v })} />}>
          <div className="space-y-2">
            {d.pricingMode === 'costplus' ? (
              <label className={row}>
                <span className="flex-1 text-xs">Margin on full production cost</span>
                <Num value={d.marginPct} onChange={(n) => set({ marginPct: n })} />
                <span className="w-16 text-[11px] text-slate-400">%</span>
              </label>
            ) : (
              <label className={row}>
                <span className="flex-1 text-xs">Customer price (before VAT) = A materials × k</span>
                <Num step={0.1} value={d.multiplier} onChange={(n) => set({ multiplier: n })} />
                <span className="w-16 text-[11px] text-slate-400">k</span>
              </label>
            )}
            <label className={row}>
              <span className="flex flex-1 items-center gap-2 text-xs">
                <input type="checkbox" checked={d.vat} onChange={(e) => set({ vat: e.target.checked })} className="accent-teal-600" />
                VAT payer
              </span>
              {d.vat && <><Num value={d.vatPct} onChange={(n) => set({ vatPct: n })} /><span className="w-16 text-[11px] text-slate-400">%</span></>}
            </label>
          </div>
        </Section>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <button onClick={() => setD({ ...DEFAULT_PROFILE, name: d.name })} className="text-xs text-slate-500 hover:underline">Reset defaults</button>
        <div className="flex items-center gap-2">
          {!valid && <span className="text-[11px] text-red-600">Fix highlighted values</span>}
          <button onClick={onClose} className="rounded-md border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
          <button disabled={!valid} onClick={() => { onSave({ ...d, name: d.name.trim() }); onClose() }} className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">Save</button>
        </div>
      </div>
    </Modal>
  )
}

export function OrdersModal({ orders, onLoad, onDelete, onClose }: { orders: SavedOrder[]; onLoad: (o: SavedOrder) => void; onDelete: (id: string) => void; onClose: () => void }) {
  return (
    <Modal title={`Saved orders (${orders.length})`} onClose={onClose}>
      {orders.length === 0 ? (
        <p className="text-sm text-slate-500">No saved orders yet. Use “Save order” in the header.</p>
      ) : (
        <ul className="max-h-96 divide-y divide-slate-100 overflow-auto">
          {orders.map((o) => (
            <li key={o.id} className="flex items-center gap-3 py-2 text-sm">
              <div className="flex-1">
                <div className="font-medium">{o.config.customer || 'Unnamed order'}</div>
                <div className="text-xs text-slate-500">
                  {o.config.height}×{o.config.width}×{o.config.depth} · {TEMPLATES[o.config.type ?? 'wardrobe']?.label ?? ''} · {o.customerPrice != null ? gel(o.customerPrice) : gel(o.total)} · {new Date(o.savedAt).toLocaleString()}
                </div>
              </div>
              <button onClick={() => { onLoad(o); onClose() }} className="rounded-md bg-teal-600 px-2 py-1 text-xs font-medium text-white">Load</button>
              <button onClick={() => onDelete(o.id)} className="rounded-md px-2 py-1 text-xs text-red-600 hover:bg-red-50">Delete</button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
