import type { FurnitureConfig, FurnitureType } from '../types'
import type { Template } from './types'
import { wardrobe } from './wardrobe'
import { chest } from './chest'
import { kitchen } from './kitchen'
import { desk } from './desk'
import { bookshelf } from './bookshelf'
import { sofa } from './sofa'

export const TEMPLATES: Record<FurnitureType, Template> = {
  wardrobe,
  chest,
  kitchen,
  desk,
  bookshelf,
  sofa,
}

/** Order shown in the type selector. */
export const TYPE_ORDER: FurnitureType[] = ['wardrobe', 'chest', 'kitchen', 'desk', 'bookshelf', 'sofa']

/** Order used when detecting a type from text: specific phrases before generic ones. */
const DETECT_ORDER: FurnitureType[] = ['sofa', 'kitchen', 'chest', 'bookshelf', 'desk', 'wardrobe']

export const getTemplate = (t: FurnitureType | undefined): Template => TEMPLATES[t ?? 'wardrobe'] ?? wardrobe

export const detectType = (text: string): FurnitureType | null =>
  DETECT_ORDER.find((t) => TEMPLATES[t].keywords.test(text.toLowerCase())) ?? null

/** Switch type: load the type's default dimensions, keep customer/material/room data. */
export const withType = (c: FurnitureConfig, type: FurnitureType): FurnitureConfig => ({ ...c, type, ...TEMPLATES[type].defaults })
