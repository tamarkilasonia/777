import { useRef, useState } from 'react'
import type { FurnitureConfig, FurnitureType } from '../types'
import { COLORS, FABRICS } from '../types'
import { getTemplate, TEMPLATES } from '../templates'
import { analyzeDescription, analyzePhoto, estimateFromRatio, keysForType, type AnalyzeResult, type FieldKey, type PhotoResult } from '../lib/ai'

const LABELS: Record<FieldKey, string> = {
  type: 'Type', back: 'Back', dividers: 'Dividers', front: 'Front', sofaShape: 'Shape', seats: 'Seats', armrests: 'Armrests', fabric: 'Fabric', tableShape: 'Top shape', tableBase: 'Base', legMat: 'Legs',
  customer: 'Customer', height: 'Height', width: 'Width', depth: 'Depth', ceiling: 'Ceiling', thickness: 'DSP',
  color: 'Color', doors: 'Doors', shelves: 'Shelves', drawers: 'Drawers', hanging: 'Hanging',
}
/** What a photo can tell us — never dimensions. */
const PHOTO_KEYS: FieldKey[] = ['type', 'doors', 'drawers', 'shelves', 'dividers', 'hanging', 'front', 'color']
const SOFA_PHOTO_KEYS: FieldKey[] = ['type', 'sofaShape', 'seats', 'armrests', 'fabric']
const TABLE_PHOTO_KEYS: FieldKey[] = ['type', 'tableShape', 'tableBase', 'legMat', 'color']
const SHAPE_TEXT = { rect: 'rectangular', square: 'square', round: 'round', oval: 'oval' } as Record<string, string>

const fmt = (k: FieldKey, v: unknown) =>
  k === 'type' ? TEMPLATES[v as FurnitureType].label
  : k === 'front' ? (v === 'glass' ? 'sliding glass' : 'open')
  : k === 'color' ? COLORS[v as keyof typeof COLORS].label
  : k === 'fabric' ? FABRICS[v as keyof typeof FABRICS].label
  : k === 'hanging' || k === 'back' ? (v ? 'yes' : 'no')
  : k === 'tableShape' ? SHAPE_TEXT[v as string]
  : k === 'tableBase' ? (v === 'pedestal' ? 'pedestal' : '4 legs')
  : ['height', 'width', 'depth', 'ceiling', 'thickness'].includes(k) ? `${v} mm` : String(v)

type Result = { kind: 'text'; r: AnalyzeResult } | { kind: 'photo'; r: PhotoResult }
const finite = (v: number) => Number.isFinite(v)

export default function AnalyzePanel({ cfg, onApply }: { cfg: FurnitureConfig; onApply: (p: Partial<FurnitureConfig>) => void }) {
  const [busy, setBusy] = useState<'text' | 'photo' | null>(null)
  const [res, setRes] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [useEstimate, setUseEstimate] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const runText = async () => {
    setBusy('text')
    setError('')
    setRes({ kind: 'text', r: await analyzeDescription(cfg.description) })
    setBusy(null)
  }
  const runPhoto = async (file: File | undefined) => {
    if (!file) return
    setBusy('photo')
    setError('')
    try {
      const r = await analyzePhoto(file, cfg.description)
      setRes({ kind: 'photo', r })
      setUseEstimate(![cfg.height, cfg.width, cfg.depth].every(finite)) // pre-tick only if a dimension is empty
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    setBusy(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const fields = res?.r.fields
  const resType = res?.r.fields.type ?? null
  const keys = res?.kind === 'photo'
    ? (resType === 'sofa' ? SOFA_PHOTO_KEYS : resType === 'table' ? TABLE_PHOTO_KEYS : PHOTO_KEYS)
    : keysForType(resType).filter((k) => !(resType === 'table' && k === 'depth' && (fields?.tableShape === 'round' || fields?.tableShape === 'square')))
  const detected = fields ? keys.filter((k) => fields[k] !== null) : []
  const missing = fields ? keys.filter((k) => fields[k] === null) : []
  const supported = res?.kind !== 'photo' || res.r.supported

  // Estimated size from the photo ratio, anchored on the employee's height (or the type default).
  const targetType = (fields?.type ?? cfg.type) as FurnitureType
  const typeChanged = targetType !== cfg.type
  const anchorH = !typeChanged && finite(cfg.height) ? cfg.height : getTemplate(targetType).defaults.height
  const ratio = res?.kind === 'photo' ? res.r.ratio : null
  const est = ratio ? estimateFromRatio(ratio, anchorH) : null

  const confirm = () => {
    if (!res || !supported) return
    const patch = Object.fromEntries(Object.entries(res.r.fields).filter(([, v]) => v !== null)) as Partial<FurnitureConfig>
    // A new type first loads its defaults; extracted values then override them.
    const tpl = getTemplate(targetType)
    const base = typeChanged ? { ...cfg, ...tpl.defaults } : cfg
    let full: Partial<FurnitureConfig> = typeChanged ? { ...tpl.defaults, ...patch } : patch
    if (tpl.adjust) full = { ...full, ...tpl.adjust(base, patch) } // presets, e.g. round table → depth = diameter
    if (targetType === 'sofa' && patch.seats) full.cushions = patch.seats // one back cushion per seat
    if (est && useEstimate) {
      Object.assign(full, est)
      full.description = `${cfg.description}${cfg.description ? '\n' : ''}[Size estimated from photo — measure on site]`
    }
    onApply(full)
    setRes(null)
  }

  const btn = 'flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-2 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-50'
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={runText} disabled={!!busy || !cfg.description.trim()} className={`${btn} bg-teal-600 text-white hover:bg-teal-700`}>
          {busy === 'text' ? 'Analyzing…' : '✦ Analyze text'}
        </button>
        <button onClick={() => fileRef.current?.click()} disabled={!!busy} className={`${btn} border border-teal-600 bg-white text-teal-700 hover:bg-teal-50`}>
          {busy === 'photo' ? 'Reading photo…' : '📷 Analyze photo'}
        </button>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => runPhoto(e.target.files?.[0])} />
      </div>
      {error && <p className="mt-1.5 text-[11px] text-red-600">{error}</p>}

      {res && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">{res.kind === 'photo' ? 'From photo' : 'Extracted fields'}</span>
            {res.r.mode === 'gemini' ? (
              <span className="truncate rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-700">✦ {res.r.model}</span>
            ) : (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">Demo Mode</span>
            )}
          </div>
          {res.r.note && <p className="mb-2 text-[11px] text-slate-500">{res.r.note}</p>}

          <div className={res.kind === 'photo' ? 'grid grid-cols-[88px_1fr] gap-2.5' : ''}>
            {res.kind === 'photo' && <img src={res.r.imageUrl} alt="Uploaded furniture" className="w-full rounded-md border border-slate-200 object-cover" />}
            <div>
              {res.kind === 'photo' && res.r.object && (
                <div className={`mb-1.5 font-medium ${supported ? 'text-slate-700' : 'rounded bg-red-50 px-2 py-1 text-red-700'}`}>
                  Detected: {res.r.object}{supported ? '' : ' — not supported yet'}
                </div>
              )}
              {supported && (
                <>
                  <div className="flex flex-wrap gap-1">
                    {detected.map((k) => (
                      <span key={k} className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800">✓ {LABELS[k]}: <b>{fmt(k, fields![k])}</b></span>
                    ))}
                    {res.kind === 'photo' && res.r.mirror !== null && (
                      <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-800">Mirror: <b>{res.r.mirror ? 'yes' : 'no'}</b></span>
                    )}
                    {res.kind === 'photo' && res.r.hinged && <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-800">Front: <b>hinged doors</b></span>}
                  </div>
                  {missing.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {missing.map((k) => <span key={k} className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500">– {LABELS[k]}</span>)}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {res.kind === 'photo' && supported && res.r.notes.length > 0 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-slate-500">{res.r.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          )}
          {supported && ratio && est && (
            <div className="mt-2 rounded-md bg-amber-50 p-2 text-[11px] text-amber-900">
              Proportions H:W:D ≈ {ratio.h} : {ratio.w} : {ratio.d}
              <div className="font-medium">Estimated size {est.height}×{est.width}×{est.depth} mm — estimated, measure on site</div>
              <label className="mt-1 flex cursor-pointer items-center gap-1.5">
                <input type="checkbox" className="accent-teal-600" checked={useEstimate} onChange={(e) => setUseEstimate(e.target.checked)} />
                Fill dimensions with this estimate
              </label>
            </div>
          )}

          <p className="mt-2 text-[11px] text-slate-400">
            {supported
              ? `Missing fields keep their current values.${res.kind === 'photo' ? ' Dimensions stay as entered unless you tick the estimate.' : ''} AI only reads — all calculations are deterministic.`
              : 'The form was not changed.'}
          </p>
          <div className="mt-2 flex gap-2">
            {supported && (
              <button onClick={confirm} disabled={!detected.length && !(est && useEstimate)} className="flex-1 rounded-md bg-teal-600 px-2 py-1.5 font-medium text-white hover:bg-teal-700 disabled:opacity-50">
                Confirm & apply
              </button>
            )}
            <button onClick={() => setRes(null)} className={`rounded-md border border-slate-200 px-2 py-1.5 text-slate-600 hover:bg-slate-50 ${supported ? '' : 'flex-1'}`}>
              {supported ? 'Cancel' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
