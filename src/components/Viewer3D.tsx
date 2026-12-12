import { useEffect, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { ContactShadows, Edges, OrbitControls } from '@react-three/drei'
import type { Vector3 } from 'three'
import type { WardrobeConfig } from '../types'
import { COLORS } from '../types'
import { BACK_T, DRAWER_BOX_H, DRAWER_FRONT_H, DRAWER_PITCH, SHELF_SETBACK, SLIDE_CLEAR, type Layout } from '../lib/calc'

const S = 0.001 // mm -> m
type View = 'front' | 'side' | '3d'

interface BoxProps {
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  color: string
  L: Layout
  metal?: boolean
}

/** Box given by its min corner + size in wardrobe mm space (x: left→right, y: floor→up, z: back→front). */
function Box({ x, y, z, w, h, d, color, L, metal }: BoxProps) {
  return (
    <mesh position={[(x + w / 2 - L.W / 2) * S, (y + h / 2) * S, (z + d / 2 - L.D / 2) * S]} castShadow receiveShadow>
      <boxGeometry args={[w * S, h * S, d * S]} />
      <meshStandardMaterial color={color} metalness={metal ? 0.8 : 0} roughness={metal ? 0.3 : 0.75} />
      {!metal && <Edges color="#475569" threshold={15} />}
    </mesh>
  )
}

function Wardrobe({ L, cfg, showDoors }: { L: Layout; cfg: WardrobeConfig; showDoors: boolean }) {
  const c = COLORS[cfg.color].hex
  const metal = '#a1a7ae'
  const { t, H, W, D } = L
  const p = { L }
  const s0 = L.sections[0]
  const hang = L.sections.find((s) => s.hanging)
  const frontZ = D - 5 - t // internal drawer front, recessed 5 mm behind carcass front
  return (
    <group>
      <Box {...p} x={2} y={2} z={0} w={W - 4} h={H - 4} d={BACK_T} color="#e7e2d8" />
      <Box {...p} x={0} y={0} z={BACK_T} w={t} h={H} d={L.carcD} color={c} />
      <Box {...p} x={W - t} y={0} z={BACK_T} w={t} h={H} d={L.carcD} color={c} />
      <Box {...p} x={t} y={H - t} z={BACK_T} w={L.innerW} h={t} d={L.carcD} color={c} />
      <Box {...p} x={t} y={0} z={BACK_T} w={L.innerW} h={t} d={L.carcD} color={c} />
      {L.dividerXs.map((dx, i) => <Box key={`dv${i}`} {...p} x={dx} y={t} z={BACK_T} w={t} h={H - 2 * t} d={L.carcD} color={c} />)}
      {L.sections.flatMap((s) =>
        s.shelfYs.map((y, k) => <Box key={`sh${s.index}-${k}`} {...p} x={s.x0 + 1} y={y} z={BACK_T} w={s.width - 2} h={t} d={L.carcD - SHELF_SETBACK} color={c} />),
      )}
      {Array.from({ length: s0.drawers }, (_, k) => {
        const y = t + k * DRAWER_PITCH
        return (
          <group key={`dr${k}`}>
            <Box {...p} x={s0.x0 + 2} y={y + 5} z={frontZ} w={s0.width - 4} h={DRAWER_FRONT_H} d={t} color={c} />
            <Box {...p} x={s0.x0 + SLIDE_CLEAR} y={y + 15} z={frontZ - L.slideLen} w={t} h={DRAWER_BOX_H} d={L.slideLen} color={c} />
            <Box {...p} x={s0.x0 + s0.width - SLIDE_CLEAR - t} y={y + 15} z={frontZ - L.slideLen} w={t} h={DRAWER_BOX_H} d={L.slideLen} color={c} />
            <Box {...p} x={s0.x0 + s0.width / 2 - 80} y={y + 5 + DRAWER_FRONT_H / 2 - 6} z={frontZ + t} w={160} h={12} d={20} color={metal} metal />
          </group>
        )
      })}
      {hang && (
        <mesh position={[(hang.x0 + hang.width / 2 - W / 2) * S, L.railY * S, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.0125, 0.0125, hang.width * S, 20]} />
          <meshStandardMaterial color={metal} metalness={0.9} roughness={0.25} />
        </mesh>
      )}
      {showDoors &&
        L.doors.map((d, i) => {
          const n = L.doors.length
          const right = i % 2 === 0 && !(i === n - 1) // handle on opening edge
          const hx = right ? d.x0 + d.width - 50 : d.x0 + 38
          const hy = Math.min(1050, H / 2) - 100
          return (
            <group key={`door${i}`}>
              <Box {...p} x={d.x0} y={2} z={D + 1} w={d.width} h={L.doorH} d={t} color={c} />
              <Box {...p} x={hx} y={hy} z={D + 1 + t} w={12} h={200} d={25} color={metal} metal />
            </group>
          )
        })}
    </group>
  )
}

function CameraRig({ view, nonce, L }: { view: View; nonce: number; L: Layout }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3; update: () => void } | null
  useEffect(() => {
    const h = L.H * S
    const dist = Math.max(L.H, L.W) * S * 1.9 + 0.6
    const pos: [number, number, number] =
      view === 'front' ? [0, h / 2, dist] : view === 'side' ? [dist, h / 2, 0] : [dist * 0.55, h * 0.75, dist * 0.85]
    camera.position.set(...pos)
    controls?.target.set(0, h / 2, 0)
    controls?.update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, nonce, controls])
  return null
}

export default function Viewer3D({ cfg, layout }: { cfg: WardrobeConfig; layout: Layout }) {
  const [view, setView] = useState<View>('3d')
  const [nonce, setNonce] = useState(0)
  const [showDoors, setShowDoors] = useState(() => new URLSearchParams(location.search).get('doors') !== '0')
  const btn = (active: boolean) =>
    `rounded-md px-2.5 py-1 text-xs font-medium transition ${active ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`
  const go = (v: View) => {
    setView(v)
    setNonce((n) => n + 1)
  }
  return (
    <div className="relative h-full w-full">
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 38, position: [2.5, 2, 3.5], near: 0.05, far: 50 }}>
        <color attach="background" args={['#f8fafc']} />
        <ambientLight intensity={0.55} />
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.9]} />
        <directionalLight position={[3, 5, 4]} intensity={1.8} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-3, 2, -2]} intensity={0.3} />
        <Wardrobe L={layout} cfg={cfg} showDoors={showDoors} />
        <ContactShadows position={[0, 0.001, 0]} opacity={0.35} scale={8} blur={2.5} far={3} />
        <gridHelper args={[10, 40, '#e2e8f0', '#eef2f6']} position={[0, 0, 0]} />
        <OrbitControls makeDefault minDistance={0.8} maxDistance={12} maxPolarAngle={Math.PI / 2 - 0.02} />
        <CameraRig view={view} nonce={nonce} L={layout} />
      </Canvas>
      <div className="absolute bottom-3 right-3 flex gap-1 rounded-lg border border-slate-200 bg-white/90 p-1 shadow-sm backdrop-blur">
        <button className={btn(view === 'front')} onClick={() => go('front')}>Front</button>
        <button className={btn(view === 'side')} onClick={() => go('side')}>Side</button>
        <button className={btn(view === '3d')} onClick={() => go('3d')}>3D</button>
        <button className={btn(false)} onClick={() => go('3d')}>Reset</button>
        <span className="mx-0.5 w-px bg-slate-200" />
        <button className={btn(showDoors)} onClick={() => setShowDoors((v) => !v)}>Doors {showDoors ? 'on' : 'off'}</button>
      </div>
      <div className="pointer-events-none absolute right-3 top-3 rounded-md bg-white/80 px-2 py-1 text-[11px] text-slate-500">
        Drag to orbit · scroll to zoom · right-drag to pan
      </div>
    </div>
  )
}
