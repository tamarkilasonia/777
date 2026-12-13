import { T } from './i18n'

export type ColorKey = 'white' | 'grey' | 'anthracite' | 'oak' | 'walnut'

export const COLORS: Record<ColorKey, { label: string; hex: string }> = {
  white: { label: T.colors.white, hex: '#f4f3ef' },
  grey: { label: T.colors.grey, hex: '#b9bdc2' },
  anthracite: { label: T.colors.anthracite, hex: '#3d4146' },
  oak: { label: T.colors.oak, hex: '#c9a46c' },
  walnut: { label: T.colors.walnut, hex: '#6e4b32' },
}

export type FurnitureType = 'wardrobe' | 'chest' | 'kitchen' | 'desk' | 'bookshelf' | 'sofa' | 'table'

export type FabricKey = 'grey' | 'beige' | 'green' | 'blue' | 'anthracite' | 'terracotta'

export const FABRICS: Record<FabricKey, { label: string; hex: string }> = {
  grey: { label: T.fabrics.grey, hex: '#9ca3af' },
  beige: { label: T.fabrics.beige, hex: '#d6c4a3' },
  green: { label: T.fabrics.green, hex: '#5f7f62' },
  blue: { label: T.fabrics.blue, hex: '#4f6d9a' },
  anthracite: { label: T.fabrics.anthracite, hex: '#44474d' },
  terracotta: { label: T.fabrics.terracotta, hex: '#b5654a' },
}

export interface FurnitureConfig {
  type: FurnitureType
  customer: string
  description: string
  quantity: number // identical units in this order
  height: number // mm
  width: number // mm
  depth: number // mm, carcass depth incl. 3 mm back (doors add in front)
  ceiling: number // mm, room ceiling height
  thickness: number // DSP thickness mm
  color: ColorKey
  doors: number
  shelves: number
  drawers: number
  hanging: boolean
  back: boolean // optional back panel (bookshelf)
  dividers: number // vertical dividers (bookshelf)
  front: FrontType // bookshelf front: open or sliding glass
  // sofa (upholstered)
  seats: number
  cushions: number // back cushions
  sofaShape: 'straight' | 'curved'
  armrests: 'rounded' | 'square'
  fabric: FabricKey
  doorWidth: number // mm, narrowest door on the delivery route
  // dining table
  tableShape: TableShape
  tableBase: 'legs' | 'pedestal' // pedestal only for round / oval tops
  legMat: 'wood' | 'metal'
  apron: boolean // frame (rails) under the top, between the legs
  baseDia: number // mm, pedestal base disc diameter
}

export type TableShape = 'rect' | 'square' | 'round' | 'oval'

export type FrontType = 'open' | 'glass'

/** Kept for older imports: the config is now shared by all furniture types. */
export type WardrobeConfig = FurnitureConfig

export const DEFAULT_CONFIG: FurnitureConfig = {
  type: 'wardrobe',
  customer: '',
  description: '',
  quantity: 1,
  height: 2200,
  width: 1800,
  depth: 600,
  ceiling: 2450,
  thickness: 18,
  color: 'white',
  doors: 3,
  shelves: 5,
  drawers: 2,
  hanging: true,
  back: true,
  dividers: 0,
  front: 'open',
  seats: 3,
  cushions: 3,
  sofaShape: 'straight',
  armrests: 'rounded',
  fabric: 'grey',
  doorWidth: 800,
  tableShape: 'rect',
  tableBase: 'legs',
  legMat: 'wood',
  apron: true,
  baseDia: 600,
}

export interface Prices {
  dsp: number // GEL / m2
  hdf: number // GEL / m2
  edge: number // GEL / m
  hinge: number // GEL / pc
  handle: number // GEL / pc
  slide: number // GEL / pair
  glass: number // GEL / m2 (illustrative)
  track: number // GEL / m (illustrative)
  plywood: number // GEL / m2 (sofa frame, illustrative)
  foam: number // GEL / m3 (illustrative)
  fabric: number // GEL / m2 (illustrative)
  leg: number // GEL / pc (illustrative)
  tableLegWood: number // GEL / pc (illustrative)
  tableLegMetal: number // GEL / pc (illustrative)
  pedestal: number // GEL / pc, column + base disc (illustrative)
}

export const DEFAULT_PRICES: Prices = { dsp: 35, hdf: 15, edge: 1, hinge: 4, handle: 8, slide: 20, glass: 60, track: 15, plywood: 30, foam: 300, fabric: 25, leg: 10, tableLegWood: 25, tableLegMetal: 45, pedestal: 220 }

export interface Part {
  id: string
  name: string
  qty: number
  L: number // mm
  W: number // mm
  t: number // mm
  material: 'DSP' | 'HDF' | 'Glass' | 'Plywood' | 'Foam'
  edgePerPiece: number // mm of edge banding per piece
  edgeNote: string
}

export interface SavedOrder {
  id: string
  savedAt: string
  config: WardrobeConfig
  total: number // A: materials + hardware
  cost?: number // full production cost (A+B+C)
  customerPrice?: number
}
