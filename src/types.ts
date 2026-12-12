export type ColorKey = 'white' | 'grey' | 'anthracite' | 'oak' | 'walnut'

export const COLORS: Record<ColorKey, { label: string; hex: string }> = {
  white: { label: 'White', hex: '#f4f3ef' },
  grey: { label: 'Light grey', hex: '#b9bdc2' },
  anthracite: { label: 'Anthracite', hex: '#3d4146' },
  oak: { label: 'Sonoma oak', hex: '#c9a46c' },
  walnut: { label: 'Walnut', hex: '#6e4b32' },
}

export type FurnitureType = 'wardrobe' | 'chest' | 'kitchen' | 'desk' | 'bookshelf'

export interface FurnitureConfig {
  type: FurnitureType
  customer: string
  description: string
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
}

export type FrontType = 'open' | 'glass'

/** Kept for older imports: the config is now shared by all furniture types. */
export type WardrobeConfig = FurnitureConfig

export const DEFAULT_CONFIG: FurnitureConfig = {
  type: 'wardrobe',
  customer: '',
  description: '',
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
}

export const DEFAULT_PRICES: Prices = { dsp: 35, hdf: 15, edge: 1, hinge: 4, handle: 8, slide: 20, glass: 60, track: 15 }

export interface Part {
  id: string
  name: string
  qty: number
  L: number // mm
  W: number // mm
  t: number // mm
  material: 'DSP' | 'HDF' | 'Glass'
  edgePerPiece: number // mm of edge banding per piece
  edgeNote: string
}

export interface SavedOrder {
  id: string
  savedAt: string
  config: WardrobeConfig
  total: number
}
