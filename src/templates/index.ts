import type { FurnitureConfig, FurnitureType } from '../types'
import type { Template } from './types'
import { wardrobe } from './wardrobe'
import { chest } from './chest'
import { kitchen } from './kitchen'
import { desk } from './desk'
import { bookshelf } from './bookshelf'
import { sofa } from './sofa'
import { table } from './table'

export const TEMPLATES: Record<FurnitureType, Template> = {
  wardrobe,
  chest,
  kitchen,
  desk,
  bookshelf,
  sofa,
  table,
}

/** Order shown in the type selector. */
export const TYPE_ORDER: FurnitureType[] = ['wardrobe', 'chest', 'kitchen', 'desk', 'table', 'bookshelf', 'sofa']

/** Order used when detecting a type from text: specific phrases before generic ones. */
const DETECT_ORDER: FurnitureType[] = ['sofa', 'desk', 'table', 'kitchen', 'chest', 'bookshelf', 'wardrobe'] // desk (writing table) before dining table

export const getTemplate = (t: FurnitureType | undefined): Template => TEMPLATES[t ?? 'wardrobe'] ?? wardrobe

export const detectType = (text: string): FurnitureType | null =>
  DETECT_ORDER.find((t) => TEMPLATES[t].keywords.test(text.toLowerCase())) ?? null

/** Switch type: load the type's default dimensions, keep customer/material/room data. */
export const withType = (c: FurnitureConfig, type: FurnitureType): FurnitureConfig => ({ ...c, type, ...TEMPLATES[type].defaults })
