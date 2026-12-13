import type { FurnitureConfig, FurnitureType, Part, Prices } from '../types'

export type Severity = 'error' | 'warning' | 'info' | 'ok'

export interface Check {
  id: string
  severity: Severity
  message: string
  suggestion?: string
  fix?: { label: string; patch: Partial<FurnitureConfig> }
}

export interface HardwareItem {
  name: string
  qty: number
  unit: string
  price?: 'hinge' | 'handle' | 'slide' | 'track' | 'plywood' | 'foam' | 'fabric' | 'leg' | 'tableLegWood' | 'tableLegMetal' | 'pedestal' // priced via Prices; otherwise listed only
}

export type Mat = 'body' | 'back' | 'metal' | 'glass' | 'fabric' | 'wood'
/** Box in furniture mm space: x left→right, y floor→up, z back→front (min corner + size). */
export interface BoxShape {
  kind: 'box'; x: number; y: number; z: number; w: number; h: number; d: number; mat: Mat
  round?: number // corner radius mm → rounded box
  rotY?: number // rotation around the box centre (radians)
}
export interface RailShape { kind: 'rail'; x: number; y: number; z: number; len: number }
/** Swing: door rotating ~100° around its hinge edge. Slide: drawer moving out along z. Visual only. */
export type Motion =
  | { type: 'swing'; hinge: 'left' | 'right' }
  | { type: 'slide'; travel: number } // drawer, out along z
  | { type: 'slideX'; travel: number } // sliding door, sideways along x (signed)
/** Movable part; children[0] is the door panel / drawer front, the rest move with it. */
export interface GroupShape { kind: 'group'; id: string; motion: Motion; children: BoxShape[] }
/** Vertical cylinder centred at (cx, cz), bottom at y; rx ≠ rz → elliptic (oval). */
export interface CylShape { kind: 'cyl'; cx: number; y: number; cz: number; rx: number; rz: number; h: number; mat: Mat }
export type Shape = BoxShape | RailShape | GroupShape | CylShape

export type NumKey = 'height' | 'width' | 'depth' | 'ceiling' | 'thickness' | 'doors' | 'shelves' | 'drawers' | 'dividers' | 'seats' | 'cushions' | 'doorWidth' | 'baseDia' | 'quantity'
export type FieldKey = 'height' | 'width' | 'depth' | 'ceiling' | 'doors' | 'shelves' | 'drawers' | 'dividers' | 'hanging' | 'back' | 'front' | 'seats' | 'cushions' | 'sofaShape' | 'armrests' | 'fabric' | 'doorWidth' | 'tableShape' | 'tableBase' | 'legMat' | 'apron' | 'baseDia' | 'thickness'
export type Errors = Partial<Record<keyof FurnitureConfig, string>>

export interface StepContext {
  sheets: number
  edgeM: number
  hinges: number
}

/**
 * A furniture type. Calculation of area/edge/cost, cutting, optimization and the
 * production sheet are shared; a template only describes its own construction.
 */
export interface Template {
  id: FurnitureType
  label: string
  labelKa: string
  /** Words that identify this type in a description (EN + Georgian). */
  keywords: RegExp
  defaults: Pick<FurnitureConfig, 'height' | 'width' | 'depth'> & Partial<FurnitureConfig>
  fields: FieldKey[]
  fieldLabels?: Partial<Record<FieldKey, string>> | ((c: FurnitureConfig) => Partial<Record<FieldKey, string>>)
  /** Hide the depth input (e.g. round / square table: depth = width). */
  hideDepth?: (c: FurnitureConfig) => boolean
  /** DSP thickness options (default 16/18/25). */
  thicknesses?: number[]
  /** Title of the options section in the form. */
  optionsTitle?: string
  /** Adjust a form patch before it is applied (presets, linked fields). */
  adjust?: (c: FurnitureConfig, patch: Partial<FurnitureConfig>) => Partial<FurnitureConfig>
  limits: Partial<Record<NumKey, [number, number]>>
  validate?: (c: FurnitureConfig) => Errors
  sanitize?: (c: FurnitureConfig) => FurnitureConfig
  getParts: (c: FurnitureConfig) => Part[]
  get3D: (c: FurnitureConfig) => Shape[]
  getChecks: (c: FurnitureConfig) => Check[]
  getHardware: (c: FurnitureConfig) => HardwareItem[]
  getSteps: (c: FurnitureConfig, ctx: StepContext) => string[]
  summary: (c: FurnitureConfig) => string
  /** Upholstered: no DSP, no cutting plan, rough estimate only. */
  upholstered?: boolean
}

export type { Prices }
