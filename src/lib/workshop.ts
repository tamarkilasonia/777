import { T } from '../i18n'
import type { FurnitureType, Prices } from '../types'
import { DEFAULT_PRICES } from '../types'

/** Workshop profile: everything the workshop configures for pricing. Stored in localStorage. */
export interface WorkshopProfile {
  name: string
  prices: Prices
  laborMode: 'item' | 'hourly'
  laborPerItem: Record<FurnitureType, number> // GEL per item (mode A)
  salary: number // gross monthly salary, GEL (mode B)
  hoursPerMonth: number
  hoursPerItem: Record<FurnitureType, number>
  overhead: { rent: number; electricity: number; depreciation: number; other: number } // GEL / month
  ordersPerMonth: number
  pricingMode: 'costplus' | 'multiplier'
  marginPct: number
  multiplier: number // customer net price = A × k
  vat: boolean
  vatPct: number
}

/** Illustrative defaults — every workshop should set its own. */
export const DEFAULT_PROFILE: WorkshopProfile = {
  name: T.workshop.defaultName,
  prices: DEFAULT_PRICES,
  laborMode: 'hourly',
  laborPerItem: { wardrobe: 110, chest: 55, kitchen: 45, desk: 45, bookshelf: 35, sofa: 130, table: 40 },
  salary: 1600,
  hoursPerMonth: 176,
  hoursPerItem: { wardrobe: 12, chest: 6, kitchen: 5, desk: 5, bookshelf: 4, sofa: 14, table: 4 },
  overhead: { rent: 2000, electricity: 300, depreciation: 1000, other: 700 },
  ordersPerMonth: 20,
  pricingMode: 'costplus',
  marginPct: 30,
  multiplier: 2.5,
  vat: false,
  vatPct: 18,
}

export const PROFILE_KEY = 'furniai.workshop'

/** Load the profile, deep-merged with defaults; migrates the old 'furniai.prices' key. */
export function loadProfile(): WorkshopProfile {
  const d = DEFAULT_PROFILE
  try {
    const raw = localStorage.getItem(PROFILE_KEY)
    const p = raw ? JSON.parse(raw) : {}
    const oldPrices = raw ? null : JSON.parse(localStorage.getItem('furniai.prices') ?? 'null')
    return {
      ...d,
      ...p,
      prices: { ...d.prices, ...(oldPrices ?? {}), ...(p.prices ?? {}) },
      laborPerItem: { ...d.laborPerItem, ...(p.laborPerItem ?? {}) },
      hoursPerItem: { ...d.hoursPerItem, ...(p.hoursPerItem ?? {}) },
      overhead: { ...d.overhead, ...(p.overhead ?? {}) },
    }
  } catch {
    return d
  }
}

export const hourlyRate = (w: WorkshopProfile) => w.salary / w.hoursPerMonth
export const monthlyOverhead = (w: WorkshopProfile) => w.overhead.rent + w.overhead.electricity + w.overhead.depreciation + w.overhead.other
export const overheadPerOrder = (w: WorkshopProfile) => monthlyOverhead(w) / w.ordersPerMonth

export interface Pricing {
  A: number // materials + hardware
  B: number // labor
  C: number // overhead
  cost: number // A + B + C
  D: number // margin (implied in multiplier mode, may be negative)
  net: number // cost + D
  E: number // VAT
  customer: number
  notes: { B: string; C: string; D: string; E: string }
}

const r2 = (n: number) => Math.round(n * 100) / 100
const fmt = (n: number) => r2(n).toLocaleString('en-US', { maximumFractionDigits: 2 })

/** Deterministic: A → B → C → cost → D → E → customer price. */
export function computePricing(A: number, type: FurnitureType, w: WorkshopProfile): Pricing {
  const rate = hourlyRate(w)
  const hours = w.hoursPerItem[type]
  const B = r2(w.laborMode === 'hourly' ? hours * rate : w.laborPerItem[type])
  const C = r2(overheadPerOrder(w))
  const a = r2(A)
  const cost = r2(a + B + C)
  const net = r2(w.pricingMode === 'multiplier' ? a * w.multiplier : cost * (1 + w.marginPct / 100))
  const D = r2(net - cost)
  const E = r2(w.vat ? net * (w.vatPct / 100) : 0)
  return {
    A: a, B, C, cost, D, net, E,
    customer: r2(net + E),
    notes: {
      B: w.laborMode === 'hourly' ? T.breakdown.notes.hourly(fmt(hours), fmt(rate)) : T.breakdown.notes.perItem,
      C: T.breakdown.notes.overhead(fmt(monthlyOverhead(w)), fmt(w.ordersPerMonth)),
      D: w.pricingMode === 'multiplier' ? T.breakdown.notes.multiplier(fmt(w.multiplier)) : T.breakdown.notes.margin(fmt(w.marginPct)),
      E: w.vat ? T.breakdown.notes.vat(fmt(w.vatPct)) : T.breakdown.notes.noVat,
    },
  }
}
