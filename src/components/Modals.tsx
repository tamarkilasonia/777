import { useState, type ReactNode } from 'react'
import type { Prices, SavedOrder } from '../types'
import { DEFAULT_PRICES } from '../types'
import { gel } from '../lib/calc'

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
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
  { k: 'glass', label: 'Glass 4 mm (illustrative)', unit: 'GEL / m²' },
  { k: 'track', label: 'Sliding track (illustrative)', unit: 'GEL / m' },
  { k: 'plywood', label: 'Sofa plywood (illustrative)', unit: 'GEL / m²' },
  { k: 'foam', label: 'Foam (illustrative)', unit: 'GEL / m³' },
  { k: 'fabric', label: 'Fabric (illustrative)', unit: 'GEL / m²' },
  { k: 'leg', label: 'Sofa leg (illustrative)', unit: 'GEL / pc' },
]

export function PricesModal({ prices, onSave, onClose }: { prices: Prices; onSave: (p: Prices) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(prices)
  const valid = PRICE_FIELDS.every(({ k }) => Number.isFinite(draft[k]) && draft[k] >= 0)
  return (
    <Modal title="Material & hardware prices" onClose={onClose}>
      <div className="space-y-2">
        {PRICE_FIELDS.map(({ k, label, unit }) => (
          <label key={k} className="flex items-center gap-3 text-sm">
            <span className="flex-1">{label}</span>
            <input
              type="number"
              min={0}
              step="0.5"
              className="w-24 rounded-md border border-slate-200 px-2 py-1 text-right outline-none focus:ring-2 focus:ring-teal-500/40"
              value={Number.isFinite(draft[k]) ? draft[k] : ''}
              onChange={(e) => setDraft({ ...draft, [k]: e.target.value === '' ? NaN : Number(e.target.value) })}
            />
            <span className="w-20 text-xs text-slate-400">{unit}</span>
          </label>
        ))}
      </div>
      <div className="mt-5 flex justify-between">
        <button onClick={() => setDraft(DEFAULT_PRICES)} className="text-xs text-slate-500 hover:underline">Reset defaults</button>
        <div className="flex gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
          <button disabled={!valid} onClick={() => { onSave(draft); onClose() }} className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">Save</button>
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
                  {o.config.height}×{o.config.width}×{o.config.depth} · {o.config.doors} doors · {gel(o.total)} · {new Date(o.savedAt).toLocaleString()}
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
