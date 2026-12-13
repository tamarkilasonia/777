import { T } from '../i18n'
import type { Part } from '../types'
import { SHEET_W } from '../lib/cutting'
import type { BoxShape, Check, GroupShape, Mat } from './types'

/* Shared construction constants (mm). */
export const BACK_T = 3 // HDF back / drawer bottom
export const SLIDE_CLEAR = 13 // drawer slide clearance per side
export const SHELF_SETBACK = 20 // shelves set back from the front edge
export const DOOR_GAP = 2 // gap between overlay fronts

export function hingesPerDoor(doorH: number): number {
  return doorH <= 900 ? 2 : doorH <= 1600 ? 3 : doorH <= 2000 ? 4 : 5
}

/** Longest standard slide (50 mm steps, 250–600) that fits the available depth. */
export const slideLenFor = (availDepth: number) => Math.min(600, Math.max(250, Math.floor(availDepth / 50) * 50))

type Edge = 'none' | 'front' | 'all'
export type AddPart = (name: string, qty: number, L: number, W: number, t: number, material?: Part['material'], edge?: Edge) => void

/** Part list builder; edge 'front' = one long edge (L), 'all' = 4 edges. */
export function partList() {
  const list: Part[] = []
  const add: AddPart = (name, qty, L, W, t, material = 'DSP', edge = 'front') => {
    if (qty <= 0) return
    const l = Math.round(L)
    const w = Math.round(W)
    list.push({
      id: String(list.length + 1),
      name, qty, L: l, W: w, t, material,
      edgePerPiece: edge === 'all' ? 2 * (l + w) : edge === 'front' ? l : 0,
      edgeNote: T.common.edge[edge],
    })
  }
  return { list, add }
}

/** 3 mm HDF back, 2 mm under the carcass on each edge, split if wider than a sheet. */
export function addBack(add: AddPart, H: number, W: number) {
  const n = Math.ceil((W - 4) / SHEET_W)
  add(n > 1 ? T.common.backSplit : T.common.back, n, H - 4, (W - 4) / n, BACK_T, 'HDF', 'none')
}

/** Drawer box = 2 sides + back + HDF bottom; the front panel closes the box. */
export function addDrawerBoxes(add: AddPart, n: number, openingW: number, slideLen: number, boxH: number, t: number) {
  add(T.common.drawerSide, 2 * n, slideLen, boxH, t)
  add(T.common.drawerBack, n, openingW - 2 * SLIDE_CLEAR - 2 * t, boxH, t)
  add(T.common.drawerBottom, n, openingW - 2 * SLIDE_CLEAR, slideLen, BACK_T, 'HDF', 'none')
}

/* ---------- 3D helpers ---------- */

export const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: Mat = 'body'): BoxShape =>
  ({ kind: 'box', x, y, z, w, h, d, mat })

/** Horizontal bar handle centred at (cx, cy) on a front whose face is at z. */
export const handleH = (cx: number, cy: number, z: number) => box(cx - 80, cy - 6, z, 160, 12, 20, 'metal')
/** Vertical bar handle (doors). */
export const handleV = (cx: number, cy: number, z: number) => box(cx - 6, cy - 100, z, 12, 200, 25, 'metal')

/** Drawer box sides behind a front whose back face is at zFront. */
export function drawerSides3D(openX: number, openW: number, y: number, slideLen: number, boxH: number, zFront: number, t: number): BoxShape[] {
  return [
    box(openX + SLIDE_CLEAR, y, zFront - slideLen, t, boxH, slideLen),
    box(openX + openW - SLIDE_CLEAR - t, y, zFront - slideLen, t, boxH, slideLen),
  ]
}

/** Openable door: panel + handle, hinged on one vertical edge. */
export const doorGroup = (id: string, panel: BoxShape, hinge: 'left' | 'right', ...rest: BoxShape[]): GroupShape =>
  ({ kind: 'group', id, motion: { type: 'swing', hinge }, children: [panel, ...rest] })

/** Openable drawer: front + box + handle, slides out ~70% of its slide length. */
export const drawerGroup = (id: string, front: BoxShape, slideLen: number, ...rest: BoxShape[]): GroupShape =>
  ({ kind: 'group', id, motion: { type: 'slide', travel: Math.round(slideLen * 0.7) }, children: [front, ...rest] })

/** Sliding door panel: moves sideways by `travel` mm (signed). */
export const slidingGroup = (id: string, panel: BoxShape, travel: number): GroupShape =>
  ({ kind: 'group', id, motion: { type: 'slideX', travel: Math.round(travel) }, children: [panel] })

export const backBox = (H: number, W: number) => box(2, 2, 0, W - 4, H - 4, BACK_T, 'back')

/** Info row: hinges per door from door height. */
export function hingeInfo(doorH: number, doors: number): Check {
  const hpd = hingesPerDoor(doorH)
  return { id: 'hinges', severity: 'info', message: T.checks.hingeInfo(Math.round(doorH), hpd, hpd * doors) }
}

/** Placeholder in getSteps: the shared production sheet inserts the tilt-up step here. */
export const TILT_STEP = '__tilt__'

/** Georgian nouns stay singular after a number: "3 თარო". */
export const plural = (n: number, one: string) => `${n} ${one}`
