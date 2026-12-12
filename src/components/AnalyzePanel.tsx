import { useState } from 'react'
import type { WardrobeConfig } from '../types'
import { COLORS, type FurnitureType } from '../types'
import { getTemplate, TEMPLATES } from '../templates'
import { analyzeDescription, FIELD_KEYS, type AnalyzeResult, type FieldKey } from '../lib/ai'

const LABELS: Record<FieldKey, string> = {
  type: 'Type', back: 'Back', dividers: 'Dividers',
  customer: 'Customer', height: 'Height', width: 'Width', depth: 'Depth', ceiling: 'Ceiling', thickness: 'DSP',
  color: 'Color', doors: 'Doors', shelves: 'Shelves', drawers: 'Drawers', hanging: 'Hanging',
}

const fmt = (k: FieldKey, v: unknown) =>
  k === 'type' ? TEMPLATES[v as FurnitureType].label : k === 'color' ? COLORS[v as keyof typeof COLORS].label : k === 'hanging' || k === 'back' ? (v ? 'yes' : 'no') : ['height', 'width', 'depth', 'ceiling', 'thickness'].includes(k) ? `${v} mm` : String(v)

export default function AnalyzePanel({ description, current, onApply }: { description: string; current: FurnitureType; onApply: (p: Partial<WardrobeConfig>) => void }) {
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<AnalyzeResult | null>(null)

  const run = async () => {
    setBusy(true)
    setRes(await analyzeDescription(description))
    setBusy(false)
  }
  const confirm = () => {
    if (!res) return
    const patch = Object.fromEntries(Object.entries(res.fields).filter(([, v]) => v !== null)) as Partial<WardrobeConfig>
    // A new type first loads its defaults; extracted values then override them.
    onApply(patch.type && patch.type !== current ? { ...getTemplate(patch.type as FurnitureType).defaults, ...patch } : patch)
    setRes(null)
  }

  const detected = res ? FIELD_KEYS.filter((k) => res.fields[k] !== null) : []
  const missing = res ? FIELD_KEYS.filter((k) => res.fields[k] === null) : []

  return (
    <div>
      <button
        onClick={run}
        disabled={busy || !description.trim()}
        className="flex w-full items-center justify-center gap-2 rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? 'Analyzing…' : '✦ Analyze description'}
      </button>
      {res && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold text-slate-700">Extracted fields</span>
            {res.mode === 'gemini' ? (
              <span className="rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-700">Gemini</span>
            ) : (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">Demo Mode</span>
            )}
          </div>
          {res.note && <p className="mb-2 text-[11px] text-slate-500">{res.note}</p>}
          <div className="flex flex-wrap gap-1">
            {detected.map((k) => (
              <span key={k} className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800">
                ✓ {LABELS[k]}: <b>{fmt(k, res.fields[k])}</b>
              </span>
            ))}
          </div>
          {missing.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {missing.map((k) => <span key={k} className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500">– {LABELS[k]}</span>)}
            </div>
          )}
          <p className="mt-2 text-[11px] text-slate-400">Missing fields keep their current values. AI only reads the text — all calculations are deterministic.</p>
          <div className="mt-2 flex gap-2">
            <button onClick={confirm} disabled={!detected.length} className="flex-1 rounded-md bg-teal-600 px-2 py-1.5 font-medium text-white hover:bg-teal-700 disabled:opacity-50">
              Confirm & apply
            </button>
            <button onClick={() => setRes(null)} className="rounded-md border border-slate-200 px-2 py-1.5 text-slate-600 hover:bg-slate-50">Cancel</button>
          </div>
        </div>
      )}
    </div>
  )
}
