import { useEffect, useMemo, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { ContactShadows, Edges, OrbitControls } from '@react-three/drei'
import type { Vector3 } from 'three'
import type { FurnitureConfig } from '../types'
import { COLORS } from '../types'
import { getTemplate } from '../templates'

const S = 0.001 // mm -> m
type View = 'front' | 'side' | '3d'
const METAL = '#a1a7ae'

/** Renders the template's shapes (mm space: x left→right, y up, z back→front), centred on the floor. */
function Furniture({ cfg, showDoors }: { cfg: FurnitureConfig; showDoors: boolean }) {
  const shapes = useMemo(() => getTemplate(cfg.type).get3D(cfg), [cfg])
  const body = COLORS[cfg.color].hex
  const { width: W, depth: D } = cfg
  return (
    <group>
      {shapes.map((s, i) => {
        if (s.kind === 'rail')
          return (
            <mesh key={i} position={[(s.x + s.len / 2 - W / 2) * S, s.y * S, (s.z - D / 2) * S]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.0125, 0.0125, s.len * S, 20]} />
              <meshStandardMaterial color={METAL} metalness={0.9} roughness={0.25} />
            </mesh>
          )
        if (s.door && !showDoors) return null
        const metal = s.mat === 'metal'
        return (
          <mesh key={i} position={[(s.x + s.w / 2 - W / 2) * S, (s.y + s.h / 2) * S, (s.z + s.d / 2 - D / 2) * S]} castShadow receiveShadow>
            <boxGeometry args={[s.w * S, s.h * S, s.d * S]} />
            <meshStandardMaterial color={metal ? METAL : s.mat === 'back' ? '#e7e2d8' : body} metalness={metal ? 0.8 : 0} roughness={metal ? 0.3 : 0.75} />
            {!metal && <Edges color="#475569" threshold={15} />}
          </mesh>
        )
      })}
    </group>
  )
}

function CameraRig({ view, nonce, cfg }: { view: View; nonce: number; cfg: FurnitureConfig }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3; update: () => void } | null
  useEffect(() => {
    const h = cfg.height * S
    const dist = Math.max(cfg.height, cfg.width) * S * 1.9 + 0.6
    const pos: [number, number, number] =
      view === 'front' ? [0, h / 2, dist] : view === 'side' ? [dist, h / 2, 0] : [dist * 0.55, h * 0.75, dist * 0.85]
    camera.position.set(...pos)
    controls?.target.set(0, h / 2, 0)
    controls?.update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, nonce, controls, cfg.type])
  return null
}

export default function Viewer3D({ cfg }: { cfg: FurnitureConfig }) {
  const [view, setView] = useState<View>('3d')
  const [nonce, setNonce] = useState(0)
  const hasDoors = useMemo(() => getTemplate(cfg.type).get3D(cfg).some((s) => s.kind === 'box' && s.door), [cfg])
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
        <Furniture cfg={cfg} showDoors={showDoors} />
        <ContactShadows position={[0, 0.001, 0]} opacity={0.35} scale={8} blur={2.5} far={3} />
        <gridHelper args={[10, 40, '#e2e8f0', '#eef2f6']} position={[0, 0, 0]} />
        <OrbitControls makeDefault minDistance={0.8} maxDistance={12} maxPolarAngle={Math.PI / 2 - 0.02} />
        <CameraRig view={view} nonce={nonce} cfg={cfg} />
      </Canvas>
      <div className="absolute bottom-3 right-3 flex gap-1 rounded-lg border border-slate-200 bg-white/90 p-1 shadow-sm backdrop-blur">
        <button className={btn(view === 'front')} onClick={() => go('front')}>Front</button>
        <button className={btn(view === 'side')} onClick={() => go('side')}>Side</button>
        <button className={btn(view === '3d')} onClick={() => go('3d')}>3D</button>
        <button className={btn(false)} onClick={() => go('3d')}>Reset</button>
        {hasDoors && (
          <>
            <span className="mx-0.5 w-px bg-slate-200" />
            <button className={btn(showDoors)} onClick={() => setShowDoors((v) => !v)}>Doors {showDoors ? 'on' : 'off'}</button>
          </>
        )}
      </div>
      <div className="pointer-events-none absolute right-3 top-3 rounded-md bg-white/80 px-2 py-1 text-[11px] text-slate-500">
        Drag to orbit · scroll to zoom · right-drag to pan
      </div>
    </div>
  )
}
