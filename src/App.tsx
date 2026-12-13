import { T } from './i18n'
import { useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import type { SavedOrder, WardrobeConfig } from './types'
import { DEFAULT_CONFIG } from './types'
import { validate, sanitize, hardErrors } from './lib/validate'
import { estimate, gel } from './lib/calc'
import { runChecks } from './lib/checks'
import { findOptimization } from './lib/optimize'
import { resolveModel, useAiStatus } from './lib/gemini'
import { load, loadArray, usePersisted } from './lib/storage'
import { computePricing, loadProfile, PROFILE_KEY, type WorkshopProfile } from './lib/workshop'
import { TEMPLATES, withType } from './templates'
import type { FurnitureType } from './types'
import OrderForm from './components/OrderForm'
import Viewer3D from './components/Viewer3D'
import { ChecksTab, CuttingTab, PartsCostTab, ProductionSheet, QuoteSheet } from './components/Tabs'
import { OrdersModal, WorkshopModal } from './components/Modals'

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
/** ?qty=3 deep link: order quantity. */
const withQty = (c: WardrobeConfig): WardrobeConfig => (Number(params.get('qty')) >= 1 ? { ...c, quantity: Math.round(Number(params.get('qty'))) } : c)
const URL_OPTS = ['front', 'sofaShape', 'armrests', 'fabric', 'tableShape', 'tableBase', 'legMat'] as const // e.g. ?type=sofa&sofaShape=curved&fabric=green

/** Chevron on the inner edge of a side panel: collapses it. */
function EdgeToggle({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      title={T.app.collapse}
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-xs text-slate-500 shadow-sm hover:text-teal-700 ${side === 'left' ? 'sticky top-2 z-10 float-right -mb-7 mr-2 mt-2' : 'mb-1'}`}
    >
      {side === 'left' ? '‹' : '›'}
    </button>
  )
}

/** Thin strip shown instead of a collapsed panel: expands it. */
function CollapsedStrip({ side, onOpen }: { side: 'left' | 'right'; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      title={side === 'left' ? T.app.showForm : T.app.showResults}
      className={`flex w-7 shrink-0 flex-col items-center gap-2 bg-white pt-3 text-xs text-slate-500 hover:bg-teal-50 hover:text-teal-700 ${side === 'left' ? 'border-r' : 'border-l'} border-slate-200`}
    >
      <span>{side === 'left' ? '›' : '‹'}</span>
      <span className="[writing-mode:vertical-rl]">{side === 'left' ? T.app.formStrip : T.app.resultsStrip}</span>
    </button>
  )
}

function AiBadge() {
  const s = useAiStatus()
  useEffect(() => void resolveModel().catch(() => {}), [])
  const base = 'rounded-full px-2 py-0.5 text-[11px] font-medium'
  if (s.state === 'ok')
    return <span className={`${base} bg-teal-50 text-teal-700 ring-1 ring-teal-200`} title={s.fallback ? T.app.aiFallback : T.app.aiConnected}>✦ {s.model}</span>
  if (s.state === 'checking') return <span className={`${base} bg-slate-100 text-slate-500`}>{T.app.aiConnecting}</span>
  if (s.state === 'error') return <span className={`${base} bg-red-50 text-red-700 ring-1 ring-red-200`} title={s.message}>{T.app.aiError}</span>
  return <span className={`${base} bg-amber-100 text-amber-800`}>{T.app.demoMode}</span>
}

export default function App() {
  const [cfg, setCfg] = usePersisted<WardrobeConfig>('furniai.draft', () => withQty(
    urlType && urlType in TEMPLATES
      ? (() => {
          const base = withType(DEFAULT_CONFIG, urlType)
          const opts = Object.fromEntries(URL_OPTS.filter((k) => params.get(k)).map((k) => [k, params.get(k)])) as Partial<WardrobeConfig>
          return sanitize({ ...base, ...(TEMPLATES[urlType].adjust?.(base, opts) ?? opts) })
        })()
      : params.get('demo') ? DEMO : load('furniai.draft', DEFAULT_CONFIG),
  ))
  const [profile, setProfile] = usePersisted<WorkshopProfile>(PROFILE_KEY, loadProfile)
  const prices = profile.prices
  const [orders, setOrders] = usePersisted<SavedOrder[]>('furniai.orders', () => loadArray<SavedOrder>('furniai.orders'))
  // ?panels=none|left|right (demo deep link) overrides the remembered panel state
  const [panels, setPanels] = usePersisted('furniai.panels', () => {
    const p = params.get('panels')
    return p ? { left: p === 'left', right: p === 'right' } : load('furniai.panels', { left: true, right: true })
  })
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) || 'parts')
  const [modal, setModal] = useState<'prices' | 'orders' | null>(params.get('modal') === 'settings' ? 'prices' : null)
  const [toast, setToast] = useState('')
  const [printDoc, setPrintDoc] = useState<'production' | 'quote'>(params.get('doc') === 'quote' ? 'quote' : 'production')

  const errors = useMemo(() => validate(cfg), [cfg])
  const safe = useMemo(() => sanitize(cfg), [cfg])
  const est = useMemo(() => estimate(safe, prices), [safe, prices])
  const checks = useMemo(() => runChecks(safe, est), [safe, est])
  const pricing = useMemo(() => computePricing(est, safe.type, profile, safe.quantity), [est, safe.type, profile, safe.quantity])
  const upholstered = !!TEMPLATES[safe.type].upholstered
  const opt = useMemo(() => (upholstered ? null : findOptimization(safe, prices)), [safe, prices, upholstered])
  const invalid = Object.keys(hardErrors(errors)).length > 0

  const update = (patch: Partial<WardrobeConfig>) => setCfg((c) => ({ ...c, ...patch }))
  const flash = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(''), 2200)
  }
  const save = () => {
    const o: SavedOrder = { id: crypto.randomUUID(), savedAt: new Date().toISOString(), config: safe, total: Math.round(est.total), cost: Math.round(pricing.cost), customerPrice: Math.round(pricing.customer) }
    setOrders((list) => [o, ...list])
    flash(T.app.saved)
  }

  const print = (doc: 'production' | 'quote') => {
    flushSync(() => setPrintDoc(doc))
    window.print()
    setPrintDoc('production') // Ctrl+P keeps printing the price-free production sheet
  }

  const nErr = checks.filter((c) => c.severity === 'error').length
  const nWarn = checks.filter((c) => c.severity === 'warning').length
  const tabs: { id: Tab; label: string; badge?: React.ReactNode }[] = [
    { id: 'parts', label: T.app.tabs.parts },
    {
      id: 'checks',
      label: T.app.tabs.checks,
      badge: nErr ? <span className="rounded-full bg-red-500 px-1.5 text-[10px] text-white">{nErr}</span> : nWarn ? <span className="rounded-full bg-amber-400 px-1.5 text-[10px] text-white">{nWarn}</span> : <span className="text-emerald-600">✓</span>,
    },
    { id: 'cutting', label: T.app.tabs.cutting, badge: opt ? <span className="h-1.5 w-1.5 rounded-full bg-teal-500" /> : undefined },
    { id: 'production', label: T.app.tabs.production },
  ]
  const hbtn = 'rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100'

  return (
    <>
      <div className="app-root flex h-full flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-teal-400 to-teal-700 text-sm font-bold text-white shadow-md shadow-teal-600/30 ring-1 ring-white/20">{T.brandInitial}</div>
            <div>
              <div className="text-sm font-bold leading-tight">{T.brand}</div>
              <div className="text-[11px] leading-tight text-slate-400">{T.app.tagline}</div>
            </div>
          </div>
          <AiBadge />
          <div className="ml-auto flex items-center gap-1">
            <button className={hbtn} onClick={() => setCfg(DEMO)}>{T.app.demoOrder}</button>
            <button className={hbtn} onClick={() => setCfg(DEFAULT_CONFIG)}>{T.app.newOrder}</button>
            <button className={hbtn} onClick={() => setModal('orders')}>{T.app.orders(orders.length)}</button>
            <button className={hbtn} onClick={() => setModal('prices')}>{T.app.settings}</button>
            <button className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-700" onClick={save}>{T.app.saveOrder}</button>
          </div>
        </header>

        <main className="flex min-h-0 flex-1">
          {!panels.left && <CollapsedStrip side="left" onOpen={() => setPanels((p) => ({ ...p, left: true }))} />}
          <aside className={`relative w-80 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50/60 ${panels.left ? '' : 'hidden'}`}>
            <EdgeToggle side="left" onClick={() => setPanels((p) => ({ ...p, left: false }))} />
            <OrderForm cfg={cfg} errors={errors} onChange={update} />
          </aside>

          <section className="relative min-w-0 flex-1">
            <Viewer3D cfg={safe} onDetails={panels.left && panels.right ? undefined : () => setPanels({ left: true, right: true })} />
            <div className="absolute left-3 top-3 flex flex-col gap-1.5">
              <div className="rounded-lg border border-slate-200 bg-white/90 px-3 py-2 shadow-sm backdrop-blur">
                <div className="text-[11px] text-slate-400">{T.app.customerPrice}{profile.vat ? T.app.inclVat : ''}</div>
                <div className="text-lg font-bold leading-tight text-teal-700">{gel(pricing.customer)}</div>
                <div className="text-[11px] text-slate-500">{T.app.cost(gel(pricing.cost))}</div>
                {pricing.qty > 1 && <div className="text-[11px] text-slate-500">{T.app.perUnit(pricing.qty, gel(pricing.perUnit.customer), gel(pricing.perUnit.cost))}</div>}
                <div className="text-[11px] text-slate-500">
                  {TEMPLATES[safe.type].label} · {safe.height}×{safe.width}×{safe.depth} {T.u.mm} · {upholstered ? T.app.rough : T.app.sheets(est.plan.sheetCount)}
                </div>
              </div>
              {invalid && <div className="rounded-md bg-red-50 px-2 py-1 text-[11px] text-red-700 ring-1 ring-red-200">{T.app.invalid}</div>}
              {nErr > 0 && (
                <button onClick={() => setTab('checks')} className="rounded-md bg-red-600 px-2 py-1 text-left text-[11px] font-medium text-white">
                  {T.app.designErrors(nErr)}
                </button>
              )}
            </div>
          </section>

          <aside className={`relative w-[460px] shrink-0 flex-col border-l border-slate-200 bg-slate-50/60 ${panels.right ? 'flex' : 'hidden'}`}>
            <nav className="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2 pt-2">
              <EdgeToggle side="right" onClick={() => setPanels((p) => ({ ...p, right: false }))} />
              {tabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-t-md border-b-2 px-2.5 py-2 text-[13px] font-medium ${tab === t.id ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                >
                  {t.label}
                  {t.badge}
                </button>
              ))}
            </nav>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {tab === 'parts' && <PartsCostTab est={est} pricing={pricing} upholstered={upholstered} onEditPrices={() => setModal('prices')} onQuote={() => print('quote')} />}
              {tab === 'checks' && <ChecksTab checks={checks} onFix={update} />}
              {tab === 'cutting' && <CuttingTab est={est} opt={opt} onApply={update} upholstered={upholstered} />}
              {tab === 'production' && <ProductionSheet cfg={safe} est={est} checks={checks} onPrint={() => print('production')} />}
            </div>
          </aside>
          {!panels.right && <CollapsedStrip side="right" onOpen={() => setPanels((p) => ({ ...p, right: true }))} />}
        </main>

        {toast && <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">{toast}</div>}
        {modal === 'prices' && <WorkshopModal profile={profile} onSave={setProfile} onClose={() => setModal(null)} />}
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
        {printDoc === 'quote' ? (
          <QuoteSheet cfg={safe} pricing={pricing} profile={profile} />
        ) : (
          <>
            <div className="mb-3 text-sm font-bold text-teal-700">{profile.name} · {T.brand}</div>
            <ProductionSheet cfg={safe} est={est} checks={checks} />
          </>
        )}
      </div>
    </>
  )
}
