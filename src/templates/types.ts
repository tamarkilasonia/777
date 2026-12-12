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
  price?: 'hinge' | 'handle' | 'slide' // priced via Prices; otherwise listed only
}

export type Mat = 'body' | 'back' | 'metal'
/** Box in furniture mm space: x left→right, y floor→up, z back→front (min corner + size). */
export interface BoxShape { kind: 'box'; x: number; y: number; z: number; w: number; h: number; d: number; mat: Mat; door?: boolean }
export interface RailShape { kind: 'rail'; x: number; y: number; z: number; len: number }
export type Shape = BoxShape | RailShape

export type NumKey = 'height' | 'width' | 'depth' | 'ceiling' | 'thickness' | 'doors' | 'shelves' | 'drawers' | 'dividers'
export type FieldKey = 'height' | 'width' | 'depth' | 'ceiling' | 'doors' | 'shelves' | 'drawers' | 'dividers' | 'hanging' | 'back'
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
  defaults: Pick<FurnitureConfig, 'height' | 'width' | 'depth' | 'doors' | 'shelves' | 'drawers' | 'hanging' | 'back' | 'dividers'>
  fields: FieldKey[]
  fieldLabels?: Partial<Record<FieldKey, string>>
  limits: Partial<Record<NumKey, [number, number]>>
  validate?: (c: FurnitureConfig) => Errors
  sanitize?: (c: FurnitureConfig) => FurnitureConfig
  getParts: (c: FurnitureConfig) => Part[]
  get3D: (c: FurnitureConfig) => Shape[]
  getChecks: (c: FurnitureConfig) => Check[]
  getHardware: (c: FurnitureConfig) => HardwareItem[]
  getSteps: (c: FurnitureConfig, ctx: StepContext) => string[]
  summary: (c: FurnitureConfig) => string
}

export type { Prices }
