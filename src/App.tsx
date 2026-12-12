import { useEffect, useMemo, useState } from 'react'
import type { Prices, SavedOrder, WardrobeConfig } from './types'
import { DEFAULT_CONFIG, DEFAULT_PRICES } from './types'
import { validate, sanitize, hardErrors } from './lib/validate'
import { estimate, gel } from './lib/calc'
import { runChecks } from './lib/checks'
import { findOptimization } from './lib/optimize'
import { resolveModel, useAiStatus } from './lib/gemini'
import { load, loadArray, usePersisted } from './lib/storage'
import { TEMPLATES, withType } from './templates'
import type { FurnitureType } from './types'
import OrderForm from './components/OrderForm'
import Viewer3D from './components/Viewer3D'
import { ChecksTab, CuttingTab, PartsCostTab, ProductionSheet } from './components/Tabs'
import { OrdersModal, PricesModal } from './components/Modals'

type Tab = 'parts' | 'checks' | 'cutting' | 'production'

const DEMO: WardrobeConfig = {
  ...DEFAULT_CONFIG,
  customer: 'ნინო ბერიძე',
  description: 'კლიენტი: ნინო ბერიძე. კარადა 2200x1800x650 მმ, 4 კარით, 5 თარო, 2 უჯრა, საკიდით, თეთრი ფერი, ჭერი 2450 მმ.',
  height: 2200,
  width: 1800,
  depth: 650,
  doors: 4,
}

const params = new URLSearchParams(location.search) // demo deep links: ?demo=1&type=chest&tab=cutting&open=1
const urlType = params.get('type') as FurnitureType | null

function AiBadge() {
  const s = useAiStatus()
  useEffect(() => void resolveModel().catch(() => {}), [])
  const base = 'rounded-full px-2 py-0.5 text-[11px] font-medium'
  if (s.state === 'ok')
    return <span className={`${base} bg-teal-50 text-teal-700 ring-1 ring-teal-200`} title={s.fallback ? 'Configured model unavailable — switched automatically' : 'Gemini connected'}>✦ {s.model}</span>
  if (s.state === 'checking') return <span className={`${base} bg-slate-100 text-slate-500`}>Connecting AI…</span>
  if (s.state === 'error') return <span className={`${base} bg-red-50 text-red-700 ring-1 ring-red-200`} title={s.message}>AI error · Demo Mode</span>
  return <span className={`${base} bg-amber-100 text-amber-800`}>Demo Mode</span>
}

export default function App() {
  const [cfg, setCfg] = usePersisted<WardrobeConfig>('furniai.draft', () =>
    urlType && urlType in TEMPLATES ? { ...withType(DEFAULT_CONFIG, urlType), ...(params.get('front') === 'glass' ? { front: 'glass' as const } : {}) } : params.get('demo') ? DEMO : load('furniai.draft', DEFAULT_CONFIG),
  )
  const [prices, setPrices] = usePersisted<Prices>('furniai.prices', () => load('furniai.prices', DEFAULT_PRICES))
  const [orders, setOrders] = usePersisted<SavedOrder[]>('furniai.orders', () => loadArray<SavedOrder>('furniai.orders'))
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) || 'parts')
  const [modal, setModal] = useState<'prices' | 'orders' | null>(null)
  const [toast, setToast] = useState('')

  const errors = useMemo(() => validate(cfg), [cfg])
  const safe = useMemo(() => sanitize(cfg), [cfg])
  const est = useMemo(() => estimate(safe, prices), [safe, prices])
  const checks = useMemo(() => runChecks(safe, est), [safe, est])
  const opt = useMemo(() => findOptimization(safe, prices), [safe, prices])
  const invalid = Object.keys(hardErrors(errors)).length > 0

  const update = (patch: Partial<WardrobeConfig>) => setCfg((c) => ({ ...c, ...patch }))
  const flash = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(''), 2200)
  }
  const save = () => {
    const o: SavedOrder = { id: crypto.randomUUID(), savedAt: new Date().toISOString(), config: safe, total: Math.round(est.total) }
    setOrders((list) => [o, ...list])
    flash('Order saved')
  }

  const nErr = checks.filter((c) => c.severity === 'error').length
  const nWarn = checks.filter((c) => c.severity === 'warning').length
  const tabs: { id: Tab; label: string; badge?: React.ReactNode }[] = [
    { id: 'parts', label: 'Parts & Cost' },
    {
      id: 'checks',
      label: 'Checks',
      badge: nErr ? <span className="rounded-full bg-red-500 px-1.5 text-[10px] text-white">{nErr}</span> : nWarn ? <span className="rounded-full bg-amber-400 px-1.5 text-[10px] text-white">{nWarn}</span> : <span className="text-emerald-600">✓</span>,
    },
    { id: 'cutting', label: 'Cutting', badge: opt ? <span className="h-1.5 w-1.5 rounded-full bg-teal-500" /> : undefined },
    { id: 'production', label: 'Production' },
  ]
  const hbtn = 'rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100'

  return (
    <>
      <div className="app-root flex h-full flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-sm font-bold text-white">F</div>
            <div>
              <div className="text-sm font-bold leading-tight">FurniAI</div>
              <div className="text-[11px] leading-tight text-slate-400">Pre-production assistant</div>
            </div>
          </div>
          <AiBadge />
          <div className="ml-auto flex items-center gap-1">
            <button className={hbtn} onClick={() => setCfg(DEMO)}>Demo order</button>
            <button className={hbtn} onClick={() => setCfg(DEFAULT_CONFIG)}>New</button>
            <button className={hbtn} onClick={() => setModal('orders')}>Orders ({orders.length})</button>
            <button className={hbtn} onClick={() => setModal('prices')}>Prices</button>
            <button className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-700" onClick={save}>Save order</button>
          </div>
        </header>

        <main className="flex min-h-0 flex-1">
          <aside className="w-80 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50/60">
            <OrderForm cfg={cfg} errors={errors} onChange={update} />
          </aside>

          <section className="relative min-w-0 flex-1">
            <Viewer3D cfg={safe} />
            <div className="absolute left-3 top-3 flex flex-col gap-1.5">
              <div className="rounded-lg border border-slate-200 bg-white/90 px-3 py-2 shadow-sm backdrop-blur">
                <div className="text-[11px] text-slate-400">Estimate</div>
                <div className="text-lg font-bold text-teal-700">{gel(est.total)}</div>
                <div className="text-[11px] text-slate-500">
                  {TEMPLATES[safe.type].label} · {safe.height}×{safe.width}×{safe.depth} mm · {est.plan.sheetCount} sheet{est.plan.sheetCount === 1 ? '' : 's'}
                </div>
              </div>
              {invalid && <div className="rounded-md bg-red-50 px-2 py-1 text-[11px] text-red-700 ring-1 ring-red-200">Invalid inputs — showing nearest valid values</div>}
              {nErr > 0 && (
                <button onClick={() => setTab('checks')} className="rounded-md bg-red-600 px-2 py-1 text-left text-[11px] font-medium text-white">
                  ⚠ {nErr} design error{nErr > 1 ? 's' : ''} — see Checks
                </button>
              )}
            </div>
          </section>

          <aside className="flex w-[460px] shrink-0 flex-col border-l border-slate-200 bg-slate-50/60">
            <nav className="flex shrink-0 gap-1 border-b border-slate-200 bg-white px-2 pt-2">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-1.5 rounded-t-md border-b-2 px-3 py-2 text-sm font-medium ${tab === t.id ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                >
                  {t.label}
                  {t.badge}
                </button>
              ))}
            </nav>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {tab === 'parts' && <PartsCostTab est={est} onEditPrices={() => setModal('prices')} />}
              {tab === 'checks' && <ChecksTab checks={checks} onFix={update} />}
              {tab === 'cutting' && <CuttingTab est={est} opt={opt} onApply={update} />}
              {tab === 'production' && <ProductionSheet cfg={safe} est={est} checks={checks} onPrint={() => window.print()} />}
            </div>
          </aside>
        </main>

        {toast && <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">{toast}</div>}
        {modal === 'prices' && <PricesModal prices={prices} onSave={setPrices} onClose={() => setModal(null)} />}
        {modal === 'orders' && (
          <OrdersModal
            orders={orders}
            onLoad={(o) => setCfg({ ...DEFAULT_CONFIG, ...o.config })}
            onDelete={(id) => setOrders((l) => l.filter((o) => o.id !== id))}
            onClose={() => setModal(null)}
          />
        )}
      </div>

      <div className="print-only p-2">
        <div className="mb-3 text-sm font-bold text-teal-700">FurniAI</div>
        <ProductionSheet cfg={safe} est={est} checks={checks} />
      </div>
    </>
  )
}
