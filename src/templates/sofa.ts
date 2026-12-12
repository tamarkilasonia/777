import type { FurnitureConfig } from '../types'
import { FABRICS } from '../types'
import type { BoxShape, Check, Mat, Shape, Template } from './types'
import { box, partList, plural } from './common'

/*
 * Sofa (დივანი) — upholstered VISUAL CONCEPT with a ROUGH estimate (illustrative prices).
 * - Legs 120 mm, base frame 200 mm, seat foam 130 mm → seat height ≈ 450 mm.
 * - Back frame 200 mm deep, full height; arms 620 mm high, 180 mm (rounded) / 150 mm (square) wide.
 * - Seat cushions = seats, back cushions = `cushions`, spread over the seat length.
 * - Curved: arc with radius 0.75 × width, concave front; built from segments; lengths along the back arc.
 * - Rough materials: plywood frame panels (m²), foam blocks (m³), fabric = foam + outer
 *   surfaces +15% waste (+10% more for curved), legs.
 * - `width` = overall length (chord for curved); `depth`/`height` = overall size.
 */
const LEG_H = 120
const BASE_H = 200
const SEAT_FOAM = 130
const BACK_D = 200
const ARM_H = 620
const BACK_CUSHION_D = 170
const PLY_T = 18
const FABRIC_WASTE = 1.15
const CURVE_EXTRA = 1.1
const MIN_SEAT_W = 500

function layout(c: FurnitureConfig) {
  const { height: H, width: W, depth: D } = c
  const armW = c.armrests === 'rounded' ? 180 : 150
  const seatTop = LEG_H + BASE_H + SEAT_FOAM
  const backCushH = Math.max(200, Math.min(500, H - seatTop - 40))
  const curved = c.sofaShape === 'curved'
  const R = W * 0.75
  const theta = 2 * Math.asin(Math.min(1, W / 2 / R))
  const armAngle = armW / (R - D / 2)
  const thetaS = theta - 2 * armAngle // seating arc
  const seatLen = curved ? (R - BACK_D / 2) * thetaS : W - 2 * armW // curved: measured along the back
  return { H, W, D, armW, seatTop, backCushH, curved, R, thetaS, armAngle, seatLen, legs: W > 2200 ? 6 : 4 }
}

type L = ReturnType<typeof layout>

/** Box centred on polar position (angle a from the sofa axis, radius rMid from the arc centre), facing the centre. */
function arcBox(L: L, a: number, rMid: number, dRad: number, wTan: number, y: number, h: number, mat: Mat, round: number): BoxShape {
  const cx = L.W / 2 + rMid * Math.sin(a)
  const cz = L.R - rMid * Math.cos(a)
  return { ...box(cx - wTan / 2, y, cz - dRad / 2, wTan, h, dRad, mat), round, rotY: -a }
}

const roundBox = (x: number, y: number, z: number, w: number, h: number, d: number, round: number, mat: Mat = 'fabric'): BoxShape => ({ ...box(x, y, z, w, h, d, mat), round })

function rawParts(c: FurnitureConfig) {
  const L = layout(c)
  const { list, add } = partList()
  const armPanelH = ARM_H - LEG_H
  add('Frame: seat deck', 1, L.seatLen, L.D - BACK_D, PLY_T, 'Plywood', 'none')
  add('Frame: front & back rails', 2, L.seatLen, BASE_H, PLY_T, 'Plywood', 'none')
  add('Frame: base cross rails', c.seats + 1, L.D - 2 * PLY_T, BASE_H, PLY_T, 'Plywood', 'none')
  add('Frame: back panel', 1, L.seatLen, L.H - LEG_H, PLY_T, 'Plywood', 'none')
  add('Frame: arm panels', 4, L.D, armPanelH, PLY_T, 'Plywood', 'none')
  add('Seat foam', c.seats, L.seatLen / c.seats, L.D - BACK_D, SEAT_FOAM, 'Foam', 'none')
  add('Back cushion foam', c.cushions, L.seatLen / Math.max(1, c.cushions), L.backCushH, BACK_CUSHION_D, 'Foam', 'none')
  add('Arm padding foam', 2, L.D, armPanelH, 40, 'Foam', 'none')
  add('Back padding foam', 1, L.seatLen, L.H - LEG_H, 30, 'Foam', 'none')
  return { L, list }
}

function materials(c: FurnitureConfig) {
  const { L, list } = rawParts(c)
  const ply = list.filter((p) => p.material === 'Plywood').reduce((s, p) => s + (p.L * p.W * p.qty) / 1e6, 0)
  const foamParts = list.filter((p) => p.material === 'Foam')
  const foam = foamParts.reduce((s, p) => s + (p.L * p.W * p.t * p.qty) / 1e9, 0)
  // fabric: every foam surface + outer back, outer arms and the base front strip
  const covered = foamParts.reduce((s, p) => s + (2 * (p.L * p.W + p.L * p.t + p.W * p.t) * p.qty) / 1e6, 0)
  const outer = (L.seatLen * (L.H - LEG_H) + 2 * L.D * (ARM_H - LEG_H) + L.seatLen * BASE_H) / 1e6
  const fabric = (covered + outer) * FABRIC_WASTE * (L.curved ? CURVE_EXTRA : 1)
  const r2 = (v: number) => Math.round(v * 100) / 100
  return { L, list, ply: r2(ply), foam: Math.round(foam * 1000) / 1000, fabric: r2(fabric) }
}

export const sofa: Template = {
  id: 'sofa',
  label: 'Sofa',
  labelKa: 'დივანი',
  keywords: /sofa|couch|settee|დივან/,
  upholstered: true,
  defaults: { height: 850, width: 2100, depth: 950, seats: 3, cushions: 3, sofaShape: 'straight', armrests: 'rounded', fabric: 'grey', doorWidth: 800 },
  fields: ['height', 'width', 'depth', 'seats', 'cushions', 'sofaShape', 'armrests', 'fabric', 'doorWidth'],
  fieldLabels: { width: 'Length', cushions: 'Back cushions' },
  limits: { height: [600, 1100], width: [1200, 3600], depth: [700, 1200], seats: [2, 4], cushions: [0, 8], doorWidth: [500, 1500] },

  getParts: (c) => rawParts(c).list,

  get3D(c) {
    const L = layout(c)
    const { W, D, H, armW } = L
    const armRound = c.armrests === 'rounded' ? 70 : 12
    const out: Shape[] = []
    const seatD = D - BACK_D
    if (!L.curved) {
      const legPos = [60, W - 110, ...(L.legs === 6 ? [W / 2 - 25] : [])]
      for (const x of legPos) for (const z of [60, D - 110]) out.push(box(x, 0, z, 50, LEG_H, 50, 'wood'))
      out.push(roundBox(armW, LEG_H, 0, L.seatLen, BASE_H, D, 25))
      out.push(roundBox(armW, LEG_H, 0, L.seatLen, H - LEG_H, BACK_D, 40))
      out.push(roundBox(0, LEG_H, 0, armW, ARM_H - LEG_H, D, armRound))
      out.push(roundBox(W - armW, LEG_H, 0, armW, ARM_H - LEG_H, D, armRound))
      const cw = L.seatLen / c.seats
      for (let i = 0; i < c.seats; i++) out.push(roundBox(armW + i * cw + 4, LEG_H + BASE_H, BACK_D, cw - 8, SEAT_FOAM, seatD, 50))
      const bw = L.seatLen / Math.max(1, c.cushions)
      for (let j = 0; j < c.cushions; j++) out.push(roundBox(armW + j * bw + 6, L.seatTop, BACK_D, bw - 12, L.backCushH, BACK_CUSHION_D, 70))
      return out
    }
    // curved: segments along an arc, front concave
    const n = c.seats * 3
    const step = L.thetaS / n
    for (let k = 0; k < n; k++) {
      const a = -L.thetaS / 2 + (k + 0.5) * step
      out.push(arcBox(L, a, L.R - D / 2, D, L.R * step * 1.03, LEG_H, BASE_H, 'fabric', 20))
      out.push(arcBox(L, a, L.R - BACK_D / 2, BACK_D, L.R * step * 1.03, LEG_H, H - LEG_H, 'fabric', 30))
    }
    const seatR = L.R - BACK_D - seatD / 2
    for (let i = 0; i < c.seats; i++) {
      const a = -L.thetaS / 2 + ((i + 0.5) * L.thetaS) / c.seats
      out.push(arcBox(L, a, seatR, seatD, (seatR * L.thetaS) / c.seats - 10, LEG_H + BASE_H, SEAT_FOAM, 'fabric', 50))
    }
    const cushR = L.R - BACK_D - BACK_CUSHION_D / 2
    for (let j = 0; j < c.cushions; j++) {
      const a = -L.thetaS / 2 + ((j + 0.5) * L.thetaS) / c.cushions
      out.push(arcBox(L, a, cushR, BACK_CUSHION_D, (cushR * L.thetaS) / c.cushions - 12, L.seatTop, L.backCushH, 'fabric', 70))
    }
    for (const s of [-1, 1]) {
      out.push(arcBox(L, s * (L.thetaS / 2 + L.armAngle / 2), L.R - D / 2, D, armW, LEG_H, ARM_H - LEG_H, 'fabric', armRound))
      for (const r of [L.R - 70, L.R - D + 70]) out.push(arcBox(L, s * L.thetaS * 0.42, r, 50, 50, 0, LEG_H, 'wood', 0))
    }
    return out
  },

  getChecks(c) {
    const L = layout(c)
    const out: Check[] = []
    const smallest = Math.min(c.depth, c.height)
    if (smallest > c.doorWidth) {
      const noLegs = Math.min(c.depth, c.height - LEG_H)
      out.push({
        id: 'doorway', severity: 'warning',
        message: `Depth ${c.depth} and height ${c.height} mm are both > door width ${c.doorWidth} mm — may not fit through the doorway.`,
        suggestion: noLegs <= c.doorWidth
          ? `Deliver with legs removed (${noLegs} mm on its side), or reduce depth/height.`
          : 'Use a detachable back / arms or a modular frame; measure the route (door, corridor, lift).',
      })
    } else out.push({ id: 'doorway', severity: 'ok', message: `Fits through a ${c.doorWidth} mm door on its side (${smallest} mm).` })
    const seatW = L.seatLen / c.seats
    if (seatW < MIN_SEAT_W)
      out.push({
        id: 'seatw', severity: 'warning',
        message: `Seat width ${Math.round(seatW)} mm < ${MIN_SEAT_W} mm — cramped seats.`,
        suggestion: c.seats > 2 ? `Use ${c.seats - 1} seats or a longer sofa.` : 'Make the sofa longer.',
        fix: c.seats > 2 ? { label: `${c.seats - 1} seats`, patch: { seats: c.seats - 1, cushions: c.seats - 1 } } : undefined,
      })
    if (L.curved) out.push({ id: 'curved', severity: 'info', message: 'Curved frame from kerfed / laminated plywood segments — estimate is rough (+10% fabric).' })
    out.push({ id: 'concept', severity: 'info', message: 'Upholstered visual concept — rough material estimate with illustrative prices.' })
    return out
  },

  getHardware(c) {
    const m = materials(c)
    return [
      { name: `Plywood ${PLY_T} mm (frame)`, qty: m.ply, unit: 'm²', price: 'plywood' },
      { name: 'Foam (seat, back, arms)', qty: m.foam, unit: 'm³', price: 'foam' },
      { name: `Fabric — ${FABRICS[c.fabric].label} (+15% waste)`, qty: m.fabric, unit: 'm²', price: 'fabric' },
      { name: `Legs ${LEG_H} mm`, qty: m.L.legs, unit: 'pc', price: 'leg' },
      { name: 'Zig-zag seat springs', qty: c.seats * 4, unit: 'pc' },
      { name: 'Dacron wrap', qty: Math.round(m.fabric * 0.6 * 10) / 10, unit: 'm²' },
      { name: 'Upholstery staples & glue', qty: 1, unit: 'set' },
    ]
  },

  getSteps(c) {
    const m = materials(c)
    return [
      `Frame: cut ${m.ply} m² of ${PLY_T} mm plywood (deck, rails, back, arm panels)${m.L.curved ? '; kerf or laminate the curved rails' : ''}; glue + screw base, back and arms.`,
      `Fit ${c.seats * 4} zig-zag springs across the seat deck.`,
      `Foam (${m.foam} m³): glue back and arm padding; cut ${plural(c.seats, 'seat cushion')} and ${plural(c.cushions, 'back cushion')}; wrap in dacron.`,
      `Upholstery: cut ≈ ${m.fabric} m² of ${FABRICS[c.fabric].label.toLowerCase()} fabric, staple to the frame, sew cushion covers.`,
      `Legs: screw on ${m.L.legs} legs (removable for delivery through a ${c.doorWidth} mm door).`,
    ]
  },

  summary: (c) =>
    `${c.sofaShape === 'curved' ? 'Curved' : 'Straight'} · ${c.seats} seats · ${c.cushions} back cushions · ${c.armrests} arms · ${FABRICS[c.fabric].label} fabric · door ${c.doorWidth} mm`,
}
