import { T } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { ContactShadows, Edges, OrbitControls, RoundedBox } from '@react-three/drei'
import type { Group, Vector3 } from 'three'
import type { FurnitureConfig } from '../types'
import { COLORS, FABRICS } from '../types'
import { getTemplate } from '../templates'
import type { BoxShape, CylShape, GroupShape, Shape } from '../templates/types'

const S = 0.001 // mm -> m
type View = 'front' | 'side' | '3d'
const METAL = '#a1a7ae'
const SWING = (100 * Math.PI) / 180
const HIGHLIGHT = '#14b8a6'
type OpenMap = Record<string, boolean>

interface Ctx {
  W: number
  D: number
  body: string
  fabric: string
}

/** One box, positioned relative to an origin (mm) — the furniture centre or a group pivot. */
function Box({ s, ctx, origin, hot }: { s: BoxShape; ctx: Ctx; origin: [number, number, number]; hot?: boolean }) {
  const metal = s.mat === 'metal'
  if (s.round || s.mat === 'fabric' || s.mat === 'wood') {
    const pos: [number, number, number] = [(s.x + s.w / 2 - origin[0]) * S, (s.y + s.h / 2 - origin[1]) * S, (s.z + s.d / 2 - origin[2]) * S]
    const r = Math.min(s.round ?? 0, s.w / 2 - 1, s.h / 2 - 1, s.d / 2 - 1)
    const mat = <meshStandardMaterial color={s.mat === 'wood' ? '#5b3b26' : s.mat === 'fabric' ? ctx.fabric : ctx.body} roughness={s.mat === 'fabric' ? 0.95 : 0.6} />
    return r > 1 ? (
      <RoundedBox args={[s.w * S, s.h * S, s.d * S]} radius={r * S} smoothness={4} position={pos} rotation={[0, s.rotY ?? 0, 0]} castShadow receiveShadow>
        {mat}
      </RoundedBox>
    ) : (
      <mesh position={pos} rotation={[0, s.rotY ?? 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[s.w * S, s.h * S, s.d * S]} />
        {mat}
      </mesh>
    )
  }
  if (s.mat === 'glass')
    return (
      <mesh position={[(s.x + s.w / 2 - origin[0]) * S, (s.y + s.h / 2 - origin[1]) * S, (s.z + s.d / 2 - origin[2]) * S]} renderOrder={1}>
        <boxGeometry args={[s.w * S, s.h * S, s.d * S]} />
        <meshStandardMaterial color={hot ? HIGHLIGHT : '#9fd3ee'} transparent opacity={hot ? 0.42 : 0.3} roughness={0.05} metalness={0.1} depthWrite={false} />
        <Edges color={hot ? HIGHLIGHT : '#3b82a6'} threshold={15} />
      </mesh>
    )
  return (
    <mesh position={[(s.x + s.w / 2 - origin[0]) * S, (s.y + s.h / 2 - origin[1]) * S, (s.z + s.d / 2 - origin[2]) * S]} castShadow receiveShadow>
      <boxGeometry args={[s.w * S, s.h * S, s.d * S]} />
      <meshStandardMaterial
        color={metal ? METAL : s.mat === 'back' ? '#e7e2d8' : ctx.body}
        metalness={metal ? 0.8 : 0}
        roughness={metal ? 0.3 : 0.75}
        emissive={hot ? HIGHLIGHT : '#000000'}
        emissiveIntensity={hot ? 0.28 : 0}
      />
      {!metal && <Edges color={hot ? HIGHLIGHT : '#475569'} threshold={15} />}
    </mesh>
  )
}

/** Pivot (mm) of a movable group: hinge edge at the back face of the door, or the drawer front corner. */
function pivotOf(g: GroupShape): [number, number, number] {
  const p = g.children[0]
  if (g.motion.type === 'swing') return [g.motion.hinge === 'left' ? p.x : p.x + p.w, p.y, p.z]
  return [p.x, p.y, p.z] // drawers and sliding doors: front corner
}

/** Door or drawer: eases towards open/closed every frame (lerp in useFrame). */
function Mover({ g, ctx, open, hot, onToggle, onHover }: {
  g: GroupShape; ctx: Ctx; open: boolean; hot: boolean
  onToggle: (id: string) => void; onHover: (id: string | null) => void
}) {
  const ref = useRef<Group>(null)
  const t = useRef(open ? 1 : 0)
  const pivot = pivotOf(g)
  useFrame((_, dt) => {
    const target = open ? 1 : 0
    t.current += (target - t.current) * Math.min(1, dt * 7)
    if (Math.abs(target - t.current) < 0.001) t.current = target
    const o = ref.current
    if (!o) return
    if (g.motion.type === 'swing') o.rotation.y = (g.motion.hinge === 'left' ? -1 : 1) * SWING * t.current
    else if (g.motion.type === 'slide') o.position.z = (pivot[2] - ctx.D / 2 + g.motion.travel * t.current) * S
    else o.position.x = (pivot[0] - ctx.W / 2 + g.motion.travel * t.current) * S
  })
  return (
    <group
      ref={ref}
      position={[(pivot[0] - ctx.W / 2) * S, pivot[1] * S, (pivot[2] - ctx.D / 2) * S]}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation()
        if (e.delta > 4) return // it was an orbit drag, not a click
        onToggle(g.id)
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        onHover(g.id)
      }}
      onPointerOut={() => onHover(null)}
    >
      {g.children.map((c, i) => <Box key={i} s={c} ctx={ctx} origin={pivot} hot={hot} />)}
    </group>
  )
}

const groupsOf = (shapes: Shape[]) => shapes.filter((s): s is GroupShape => s.kind === 'group')

const overlaps = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > 1

/** For each drawer: the doors in front of it (they must open first). Pure geometry, works for every type. */
function blockers(shapes: Shape[]): Record<string, string[]> {
  const groups = shapes.filter((s): s is GroupShape => s.kind === 'group')
  const doors = groups.filter((g) => g.motion.type === 'swing')
  const out: Record<string, string[]> = {}
  for (const dr of groups.filter((g) => g.motion.type === 'slide')) {
    const f = dr.children[0]
    out[dr.id] = doors
      .filter((d) => {
        const p = d.children[0]
        return p.z >= f.z + f.d - 1 && overlaps(p.x, p.x + p.w, f.x, f.x + f.w) && overlaps(p.y, p.y + p.h, f.y, f.y + f.h)
      })
      .map((d) => d.id)
  }
  return out
}

/** Vertical cylinder; scaled in x/z for an elliptic (oval) top. */
function Cyl({ s, ctx }: { s: CylShape; ctx: Ctx }) {
  const metal = s.mat === 'metal'
  return (
    <mesh position={[(s.cx - ctx.W / 2) * S, (s.y + s.h / 2) * S, (s.cz - ctx.D / 2) * S]} scale={[s.rx * S, 1, s.rz * S]} castShadow receiveShadow>
      <cylinderGeometry args={[1, 1, s.h * S, 96]} />
      <meshStandardMaterial color={metal ? METAL : s.mat === 'wood' ? '#5b3b26' : ctx.body} metalness={metal ? 0.45 : 0} roughness={metal ? 0.35 : 0.7} />
      {s.mat === 'body' && <Edges color="#475569" threshold={15} />}
    </mesh>
  )
}

function Furniture({ cfg, shapes, open, setOpen }: { cfg: FurnitureConfig; shapes: Shape[]; open: OpenMap; setOpen: (f: (o: OpenMap) => OpenMap) => void }) {
  const ctx: Ctx = { W: cfg.width, D: cfg.depth, body: COLORS[cfg.color].hex, fabric: FABRICS[cfg.fabric]?.hex ?? '#9ca3af' }
  const [hover, setHover] = useState<string | null>(null)
  const block = useMemo(() => blockers(shapes), [shapes])
  const slidingIds = useMemo(() => groupsOf(shapes).filter((g) => g.motion.type === 'slideX').map((g) => g.id), [shapes])
  useEffect(() => {
    document.body.style.cursor = hover ? 'pointer' : ''
    return () => void (document.body.style.cursor = '')
  }, [hover])

  const toggle = (id: string) =>
    setOpen((o) => {
      const next = { ...o, [id]: !o[id] }
      if (next[id]) for (const d of block[id] ?? []) next[d] = true // opening a drawer opens the door in front of it
      if (next[id] && slidingIds.includes(id)) for (const other of slidingIds) if (other !== id) next[other] = false // one sliding panel at a time
      else for (const [dr, ds] of Object.entries(block)) if (ds.includes(id)) next[dr] = false // closing a door closes drawers behind it
      return next
    })

  const centre: [number, number, number] = [ctx.W / 2, 0, ctx.D / 2]
  return (
    <group>
      {shapes.map((s, i) => {
        if (s.kind === 'rail')
          return (
            <mesh key={i} position={[(s.x + s.len / 2 - ctx.W / 2) * S, s.y * S, (s.z - ctx.D / 2) * S]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.0125, 0.0125, s.len * S, 20]} />
              <meshStandardMaterial color={METAL} metalness={0.9} roughness={0.25} />
            </mesh>
          )
        if (s.kind === 'cyl') return <Cyl key={i} s={s} ctx={ctx} />
        if (s.kind === 'group')
          return <Mover key={s.id} g={s} ctx={ctx} open={!!open[s.id]} hot={hover === s.id} onToggle={toggle} onHover={setHover} />
        return <Box key={i} s={s} ctx={ctx} origin={centre} />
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
      view === 'front' ? [0, h / 2, dist] : view === 'side' ? [dist, h / 2, 0] : [dist * 0.55, cfg.type === 'table' ? h + dist * 0.4 : h * 0.75, dist * 0.85] // table: look down onto the top
    camera.position.set(...pos)
    controls?.target.set(0, h / 2, 0)
    controls?.update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, nonce, controls, cfg.type])
  return null
}

/** Open everything; of a pair of sliding panels only the first one moves (the other stays in front). */
const allOpen = (shapes: Shape[]): OpenMap => {
  const groups = groupsOf(shapes)
  const firstSliding = groups.find((g) => g.motion.type === 'slideX')?.id
  return Object.fromEntries(groups.filter((g) => g.motion.type !== 'slideX' || g.id === firstSliding).map((g) => [g.id, true]))
}

export default function Viewer3D({ cfg, onDetails }: { cfg: FurnitureConfig; onDetails?: () => void }) {
  const [view, setView] = useState<View>('3d')
  const [nonce, setNonce] = useState(0)
  const shapes = useMemo(() => getTemplate(cfg.type).get3D(cfg), [cfg])
  const movers = shapes.filter((s) => s.kind === 'group').length
  // ?open=1 deep link starts with everything open
  const [open, setOpen] = useState<OpenMap>(() => (new URLSearchParams(location.search).get('open') ? allOpen(shapes) : {}))
  const firstType = useRef(cfg.type)
  useEffect(() => {
    if (cfg.type !== firstType.current) setOpen({}) // new furniture type starts closed
    firstType.current = cfg.type
  }, [cfg.type])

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
        <fog attach="fog" args={['#f8fafc', 8, 18]} />
        <ambientLight intensity={0.4} />
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.85]} />
        <directionalLight position={[3, 5, 4]} intensity={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={4}>
          <orthographicCamera attach="shadow-camera" args={[-4, 4, 4, -4, 0.1, 20]} />
        </directionalLight>
        <directionalLight position={[-3, 2, -2]} intensity={0.35} />
        <Furniture cfg={cfg} shapes={shapes} open={open} setOpen={setOpen} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0005, 0]} receiveShadow>
          <planeGeometry args={[20, 20]} />
          <shadowMaterial transparent opacity={0.14} />
        </mesh>
        <ContactShadows position={[0, 0.001, 0]} opacity={0.6} scale={8} blur={2} far={2.5} resolution={1024} color="#0f172a" />
        <gridHelper args={[10, 40, '#e2e8f0', '#eef2f6']} position={[0, 0, 0]} />
        <OrbitControls makeDefault minDistance={0.8} maxDistance={12} maxPolarAngle={Math.PI / 2 - 0.02} />
        <CameraRig view={view} nonce={nonce} cfg={cfg} />
      </Canvas>
      <div className="absolute bottom-3 right-3 flex gap-1 rounded-lg border border-slate-200 bg-white/90 p-1 shadow-sm backdrop-blur">
        <button className={btn(view === 'front')} onClick={() => go('front')}>{T.viewer.front}</button>
        <button className={btn(view === 'side')} onClick={() => go('side')}>{T.viewer.side}</button>
        <button className={btn(view === '3d')} onClick={() => go('3d')}>{T.viewer.view3d}</button>
        <button className={btn(false)} onClick={() => go('3d')}>{T.viewer.reset}</button>
        {movers > 0 && (
          <>
            <span className="mx-0.5 w-px bg-slate-200" />
            <button className={btn(false)} onClick={() => setOpen(allOpen(shapes))}>{T.viewer.openAll}</button>
            <button className={btn(false)} onClick={() => setOpen({})}>{T.viewer.closeAll}</button>
          </>
        )}
        {onDetails && (
          <>
            <span className="mx-0.5 w-px bg-slate-200" />
            <button className={btn(true)} onClick={onDetails}>{T.viewer.details}</button>
          </>
        )}
      </div>
      <div className="pointer-events-none absolute right-3 top-3 max-w-[40%] rounded-md bg-white/80 px-2 py-1 text-right text-[11px] text-slate-500">
        {movers > 0 ? T.viewer.hintOpen : ''}{T.viewer.hint}
      </div>
    </div>
  )
}
