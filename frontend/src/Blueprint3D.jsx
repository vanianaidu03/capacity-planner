import { Component, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Edges, Html, Line, OrbitControls } from '@react-three/drei'
import { int, percent } from './format'

const MAX_SERVERS = 120
const MAX_REPLICAS = 6
const LANE_Y = 0.45
const SERVER_X = -1.5

/* ---------- theme colours, read from the CSS variables ---------- */

function readColors() {
  const css = getComputedStyle(document.documentElement)
  const get = (name) => css.getPropertyValue(name).trim()
  return {
    ink: get('--ink'),
    surface: get('--surface'),
    line: get('--line'),
    healthy: get('--healthy'),
    caution: get('--caution'),
    strain: get('--strain'),
  }
}

function useThemeColors() {
  const [colors, setColors] = useState(readColors)
  useEffect(() => {
    const observer = new MutationObserver(() => setColors(readColors()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return colors
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function webglAvailable() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/* ---------- layout helpers ---------- */

function serverLayout(count) {
  const shown = Math.min(count, MAX_SERVERS)
  const cols = Math.max(1, Math.min(Math.ceil(Math.sqrt(shown * 1.5)), 12))
  const rows = Math.ceil(shown / cols)
  const cell = Math.min(1.25, 5.2 / Math.max(rows, cols))
  const size = [cell * 0.72, cell * 0.95, cell * 0.72]
  const positions = []
  for (let i = 0; i < shown; i++) {
    const r = Math.floor(i / cols)
    const col = i % cols
    positions.push([(r - (rows - 1) / 2) * cell, size[1] / 2, (col - (cols - 1) / 2) * cell])
  }
  return { positions, size, halfX: (rows * cell) / 2, halfZ: (cols * cell) / 2 }
}

const replicaZ = (k) => (k % 2 === 0 ? -1 : 1) * (Math.floor(k / 2) + 1) * 1.9
const lerp3 = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

/* ---------- small scene pieces ---------- */

function Label({ position, children, tone }) {
  const look = tone === 'strain' ? 'border-strain text-strain' : 'border-line text-ink'
  return (
    <Html position={position} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
      <div className={`whitespace-nowrap border bg-surface/90 px-2 py-0.5 text-xs font-medium ${look}`}>
        {children}
      </div>
    </Html>
  )
}

/** A wireframe stand-in for a part the design is missing. */
function Ghost({ position, shape, size, rotation, label, c }) {
  return (
    <group>
      <mesh position={position} rotation={rotation}>
        {shape === 'cylinder' ? <cylinderGeometry args={size} /> : <boxGeometry args={size} />}
        <meshBasicMaterial color={c.strain} wireframe />
      </mesh>
      <Label position={[position[0], position[1] + 1, position[2]]} tone="strain">
        {label}
      </Label>
    </group>
  )
}

function Pulses({ from, to, count, speed, color, animate }) {
  const refs = useRef([])
  useFrame(({ clock }) => {
    if (!animate) return
    const base = clock.getElapsedTime() * speed
    refs.current.forEach((mesh, i) => {
      if (mesh) mesh.position.set(...lerp3(from, to, (base + i / count) % 1))
    })
  })
  return Array.from({ length: count }, (_, i) => (
    <mesh
      key={i}
      ref={(m) => {
        refs.current[i] = m
      }}
      position={lerp3(from, to, (i + 0.5) / count)}
    >
      <sphereGeometry args={[0.09, 12, 12]} />
      <meshBasicMaterial color={color} />
    </mesh>
  ))
}

function Lane({ from, to, c, count, speed, animate }) {
  return (
    <>
      <Line points={[from, to]} color={c.ink} lineWidth={1.4} transparent opacity={0.4} />
      <Pulses from={from} to={to} count={count} speed={speed} color={c.ink} animate={animate} />
    </>
  )
}

/* ---------- the scene ---------- */

function Scene({ plan, c, setHover }) {
  const { architecture: a, load, bottlenecks, scores, rps } = plan
  const marks = plan.marks ?? {}
  const missing = marks.missing ?? []
  const animate = useMemo(() => !prefersReducedMotion(), [])
  const layout = useMemo(() => serverLayout(a.api_servers), [a.api_servers])

  const serverStatus =
    marks.servers ??
    (load.server_utilisation > 1 ? 'strain' : load.server_utilisation > 0.601 ? 'caution' : 'healthy')
  const dbStatus =
    marks.db ?? (bottlenecks.length > 0 ? 'strain' : scores.scalability < 100 ? 'caution' : 'healthy')

  const hasLb = a.load_balancers > 0
  const replicas = Math.min(a.db_replicas, MAX_REPLICAS)
  const logRps = Math.log10(Math.max(rps ?? 10, 10))
  const pulseCount = Math.min(5, Math.max(1, Math.round(logRps)))
  const speed = 0.12 + 0.1 * (logRps - 1)

  const left = SERVER_X - layout.halfX - 0.3
  const right = SERVER_X + layout.halfX + 0.3
  const lbWidth = Math.max(3, layout.halfZ * 2)
  const y = LANE_Y

  const lanes = [
    ...(hasLb
      ? [
          { id: 'in', from: [-9, y, 0], to: [-6.8, y, 0] },
          { id: 'lb', from: [-6.2, y, 0], to: [left, y, 0] },
        ]
      : [{ id: 'direct', from: [-9, y, 0], to: [left, y, 0] }]),
    { id: 'db', from: [right, y, 0], to: [6.8, y, 0] },
    ...Array.from({ length: replicas }, (_, k) => ({
      id: `r${k}`,
      from: [right, y, 0],
      to: [7.0, y, replicaZ(k)],
    })),
    ...(a.cache ? [{ id: 'cache', from: [right, y, -0.8], to: [3.15, y, -3.4] }] : []),
    ...(a.queue ? [{ id: 'queue', from: [right, y, 0.8], to: [2.2, y, 3.4] }] : []),
  ]

  const hoverProps = (name) => ({
    onPointerOver: (e) => {
      e.stopPropagation()
      setHover(name)
    },
    onPointerOut: () => setHover(null),
  })

  return (
    <>
      <ambientLight intensity={1.1} />
      <directionalLight position={[6, 10, 8]} intensity={1.4} />
      <gridHelper args={[30, 30, c.line, c.line]} />

      {/* users */}
      <Label position={[-9, 1.0, 0]}>Users</Label>

      {/* load balancer */}
      {hasLb ? (
        <group {...hoverProps('lb')}>
          <mesh position={[-6.5, 0.45, 0]}>
            <boxGeometry args={[0.5, 0.9, lbWidth]} />
            <meshStandardMaterial color={c.healthy} roughness={0.55} />
            <Edges color={c.ink} />
          </mesh>
          <Label position={[-6.5, 1.6, 0]}>Load balancer</Label>
        </group>
      ) : (
        <Ghost position={[-6.5, 0.45, 0]} shape="box" size={[0.5, 0.9, 3]} label="No load balancer" c={c} />
      )}

      {/* API servers */}
      <group position={[SERVER_X, 0, 0]} {...hoverProps('servers')}>
        {layout.positions.map((p, i) => (
          <mesh key={i} position={p}>
            <boxGeometry args={layout.size} />
            <meshStandardMaterial color={c[serverStatus]} roughness={0.55} />
            <Edges color={c.ink} />
          </mesh>
        ))}
        <Label position={[0, layout.size[1] + 1.3, 0]}>API servers × {a.api_servers}</Label>
      </group>

      {/* cache */}
      {a.cache ? (
        <group {...hoverProps('cache')}>
          <mesh position={[3.5, 0.35, -3.4]}>
            <boxGeometry args={[0.7, 0.7, 0.7]} />
            <meshStandardMaterial color={c.healthy} emissive={c.healthy} emissiveIntensity={0.35} />
            <Edges color={c.ink} />
          </mesh>
          <Label position={[3.5, 1.3, -3.4]}>Cache</Label>
        </group>
      ) : (
        missing.includes('cache') && (
          <Ghost position={[3.5, 0.35, -3.4]} shape="box" size={[0.7, 0.7, 0.7]} label="Cache missing" c={c} />
        )
      )}

      {/* queue */}
      {a.queue ? (
        <group {...hoverProps('queue')}>
          <mesh position={[3.5, 0.32, 3.4]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.32, 0.32, 2.4, 24]} />
            <meshStandardMaterial color={c.healthy} roughness={0.5} />
            <Edges threshold={15} color={c.ink} />
          </mesh>
          <Label position={[3.5, 1.2, 3.4]}>Queue</Label>
        </group>
      ) : (
        missing.includes('queue') && (
          <Ghost
            position={[3.5, 0.32, 3.4]}
            rotation={[0, 0, Math.PI / 2]}
            shape="cylinder"
            size={[0.32, 0.32, 2.4, 16]}
            label="Queue missing"
            c={c}
          />
        )
      )}

      {/* database primary */}
      <group {...hoverProps('db')}>
        <mesh position={[7.5, 0.65, 0]}>
          <cylinderGeometry args={[0.7, 0.7, 1.3, 32]} />
          <meshStandardMaterial color={c[dbStatus]} roughness={0.5} />
          <Edges threshold={15} color={c.ink} />
        </mesh>
        <Label position={[7.5, 2.1, 1.2]}>Database</Label>
      </group>

      {/* replicas */}
      {replicas > 0 ? (
        <group {...hoverProps('replicas')}>
          {Array.from({ length: replicas }, (_, k) => (
            <mesh key={k} position={[7.5, 0.45, replicaZ(k)]}>
              <cylinderGeometry args={[0.5, 0.5, 0.9, 32]} />
              <meshStandardMaterial color={c.healthy} roughness={0.5} />
              <Edges threshold={15} color={c.ink} />
            </mesh>
          ))}
          <Label position={[7.5, 1.6, replicaZ(0) - 0.9]}>Replicas × {a.db_replicas}</Label>
        </group>
      ) : (
        missing.includes('replica') && (
          <Ghost
            position={[7.5, 0.45, replicaZ(0)]}
            shape="cylinder"
            size={[0.5, 0.5, 0.9, 16]}
            label="No replica"
            c={c}
          />
        )
      )}

      {/* connections with flowing traffic */}
      {lanes.map((lane) => (
        <Lane key={lane.id} from={lane.from} to={lane.to} c={c} count={pulseCount} speed={speed} animate={animate} />
      ))}

      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        minDistance={8}
        maxDistance={40}
        maxPolarAngle={Math.PI / 2.1}
        target={[0.5, 0, 0]}
      />
    </>
  )
}

/* ---------- wrapper, caption and fallbacks ---------- */

function describe(part, plan) {
  const { architecture: a, load } = plan
  switch (part) {
    case 'lb':
      return 'Load balancer: sends each request to a healthy server.'
    case 'servers':
      return `API servers: ${a.api_servers} servers, ${percent(load.server_utilisation)} busy at peak.`
    case 'cache':
      return `Cache: answers ${percent(load.cache_hit_rate)} of reads without touching the database.`
    case 'queue':
      return 'Queue: holds bursts of work so the servers and database are not flooded.'
    case 'db':
      return `Database primary: takes every write, about ${int(load.db_write_qps)} per second.`
    case 'replicas':
      return `Read replicas: ${a.db_replicas} of them share about ${int(load.db_read_qps)} reads per second and cover a primary failure.`
    default:
      return null
  }
}

function Unavailable() {
  return (
    <p className="border border-dashed border-line bg-surface p-6 text-sm text-muted">
      The 3D view could not start on this device. The other tabs show the same design as text.
    </p>
  )
}

class Boundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <Unavailable /> : this.props.children
  }
}

function Dot({ className, children }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-full ${className}`} aria-hidden="true" />
      {children}
    </span>
  )
}

export default function Blueprint3D({ plan }) {
  const colors = useThemeColors()
  const [hover, setHover] = useState(null)
  const [supported] = useState(webglAvailable)

  if (!supported) return <Unavailable />

  return (
    <div>
      <div className="h-[420px] border border-line bg-surface/50 sm:h-[520px]">
        <Boundary>
          <Canvas camera={{ position: [11, 9.5, 13.5], fov: 35 }} dpr={[1, 2]}>
            <Scene plan={plan} c={colors} setHover={setHover} />
          </Canvas>
        </Boundary>
      </div>

      <p className="mt-3 min-h-6 text-sm text-ink" aria-live="polite">
        {describe(hover, plan) ?? 'Hover over a part to see what it does. Drag to rotate, scroll to zoom.'}
      </p>

      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <Dot className="bg-healthy">Healthy</Dot>
        <Dot className="bg-caution">Little headroom</Dot>
        <Dot className="bg-strain">Limit reached</Dot>
        <span>Red outlines are parts the design is missing. Moving dots show request traffic.</span>
      </div>
    </div>
  )
}