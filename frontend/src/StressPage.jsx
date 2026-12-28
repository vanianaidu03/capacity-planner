import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { runStress } from './api'
import { useThemeColors } from './colors'
import Controls from './Controls'
import { int, money } from './format'
import { DEFAULT_PRESET, toForm, toInputs } from './presets'
import { toScenePlan } from './scene'

const Blueprint3D = lazy(() => import('./Blueprint3D'))

const MULTIPLIERS = [1, 2, 3, 5, 10, 20, 50, 100]
const TABS = ['Blueprint', 'Growth', 'Table']

const dotFor = (score) => (score >= 80 ? 'bg-healthy' : score >= 50 ? 'bg-caution' : 'bg-strain')
const criticals = (review) => review.findings.filter((f) => f.severity === 'critical')

function statusOf(review) {
  const crit = criticals(review).length
  const warn = review.findings.length - crit
  if (crit) return ['Fails', 'bg-strain']
  if (warn) return ['Strained', 'bg-caution']
  return ['Holds', 'bg-healthy']
}

function Cell({ label, note, dot, children }) {
  return (
    <div className="bg-surface p-5">
      <div className="text-sm text-muted">{label}</div>
      <div className="mt-1 flex items-center gap-2 font-display text-3xl font-semibold text-ink">
        {dot && <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />}
        {children}
      </div>
      {note && <div className="mt-1 text-xs text-muted">{note}</div>}
    </div>
  )
}

function Callout({ points }) {
  const failing = points.find((p) => criticals(p.review).length > 0)

  let text
  let dot
  let details = []
  if (!failing) {
    const last = points[points.length - 1]
    text = `A design sized for the starting traffic holds all the way to ${last.mult}× (${int(last.rps)} requests per second).`
    dot = 'bg-healthy'
  } else if (failing.mult === 1) {
    text = 'Even at the starting traffic, this design hits a limit that adding servers or replicas cannot fix.'
    dot = 'bg-strain'
    details = criticals(failing.review).map((f) => f.message)
  } else {
    text = `A design sized for the starting traffic first fails at ${failing.mult}× (${int(failing.rps)} requests per second).`
    dot = 'bg-strain'
    details = criticals(failing.review).map((f) => f.message)
  }

  return (
    <div className="border-l-2 border-ink pl-4" aria-live="polite">
      <p className="flex items-start gap-2 text-ink">
        <span className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
        <span className="max-w-2xl font-display text-xl font-semibold leading-snug">{text}</span>
      </p>
      {details.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-9 text-sm text-muted">
          {details.map((d) => <li key={d}>{d}</li>)}
        </ul>
      )}
    </div>
  )
}

function Growth({ points, selected, c }) {
  const data = points.map((p) => ({
    label: `${p.mult}×`,
    cost: p.review.recommended_cost_usd,
    score: p.review.score,
  }))
  const marker = data[selected]?.label
  const axis = { tick: { fill: c.muted, fontSize: 12 }, stroke: c.line }
  const tooltip = {
    contentStyle: { background: c.surface, border: `1px solid ${c.line}`, color: c.ink },
    labelStyle: { color: c.ink },
  }
  const margin = { top: 8, right: 16, bottom: 0, left: 8 }

  return (
    <div className="space-y-10">
      <div>
        <h3 className="font-display text-base font-semibold text-ink">Monthly cost of the recommended design</h3>
        <p className="text-sm text-muted">The recommended design's cost at each traffic level.</p>
        <div className="mt-3 h-64" role="img" aria-label="Line chart of monthly cost as traffic grows. The same numbers are in the Table tab.">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={margin}>
              <CartesianGrid stroke={c.line} vertical={false} />
              <XAxis dataKey="label" {...axis} />
              <YAxis {...axis} width={72} tickFormatter={(v) => `$${int(v)}`} />
              <Tooltip {...tooltip} formatter={(v) => [money(v), 'Monthly cost']} />
              <ReferenceLine x={marker} stroke={c.strain} strokeDasharray="4 4" />
              <Line type="monotone" dataKey="cost" stroke={c.ink} strokeWidth={2} dot={{ r: 3, fill: c.ink }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div>
        <h3 className="font-display text-base font-semibold text-ink">Score of the design you started with</h3>
        <p className="text-sm text-muted">The same design, left unchanged, as traffic grows.</p>
        <div className="mt-3 h-64" role="img" aria-label="Line chart of the unchanged design's score as traffic grows. The same numbers are in the Table tab.">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={margin}>
              <CartesianGrid stroke={c.line} vertical={false} />
              <XAxis dataKey="label" {...axis} />
              <YAxis {...axis} width={72} domain={[0, 100]} />
              <Tooltip {...tooltip} formatter={(v) => [v, 'Score']} />
              <ReferenceLine y={80} stroke={c.healthy} strokeDasharray="4 4" label={{ value: 'Healthy', fill: c.healthy, fontSize: 11, position: 'insideTopRight' }} />
              <ReferenceLine y={50} stroke={c.caution} strokeDasharray="4 4" label={{ value: 'At risk', fill: c.caution, fontSize: 11, position: 'insideTopRight' }} />
              <ReferenceLine x={marker} stroke={c.strain} strokeDasharray="4 4" />
              <Line type="monotone" dataKey="score" stroke={c.ink} strokeWidth={2} dot={{ r: 3, fill: c.ink }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}

function Table({ points, selected }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            {['Growth', 'Requests / s', 'Servers needed', 'Replicas', 'Cache', 'Queue', 'Recommended cost', 'Your design'].map((h) => (
              <th key={h} className="py-2 pr-4 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {points.map((p, i) => {
            const rec = p.review.recommended
            const [status, dot] = statusOf(p.review)
            return (
              <tr key={p.rps} className={i === selected ? 'bg-surface font-semibold' : ''}>
                <td className="py-2.5 pr-4 text-ink">{p.mult}×</td>
                <td className="py-2.5 pr-4 text-ink">{int(p.rps)}</td>
                <td className="py-2.5 pr-4 text-ink">{rec.api_servers}</td>
                <td className="py-2.5 pr-4 text-ink">{rec.db_replicas}</td>
                <td className="py-2.5 pr-4 text-ink">{rec.cache ? 'Yes' : 'No'}</td>
                <td className="py-2.5 pr-4 text-ink">{rec.queue ? 'Yes' : 'No'}</td>
                <td className="py-2.5 pr-4 text-ink">{money(p.review.recommended_cost_usd)}</td>
                <td className="py-2.5 text-ink">
                  <span className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />
                    {status}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Group({ title, items, dot }) {
  if (!items.length) return null
  return (
    <div>
      <h3 className="font-display text-base font-semibold text-ink">{title}</h3>
      <ul className="mt-2 space-y-2">
        {items.map((t) => (
          <li key={t} className="flex gap-3 text-ink">
            <span className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
            <span className="max-w-2xl leading-relaxed">{t}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function StressPage() {
  const colors = useThemeColors()
  const [form, setForm] = useState(() => toForm(DEFAULT_PRESET.inputs))
  const [presetId, setPresetId] = useState(DEFAULT_PRESET.id)
  const [points, setPoints] = useState(null)
  const [idx, setIdx] = useState(4)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState(() =>
    window.matchMedia('(max-width: 767px)').matches ? 'Table' : 'Blueprint',
  )

  const inputs = useMemo(() => toInputs(form), [form])
  const key = inputs ? JSON.stringify({ ...inputs, app_name: undefined }) : ''

  useEffect(() => {
    if (!key) return
    let cancelled = false
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const base = JSON.parse(key)
        const levels = MULTIPLIERS
          .map((m) => ({ m, rps: Math.round(base.peak_rps * m) }))
          .filter((l) => l.rps <= 1_000_000)
        const result = await runStress(base, levels.map((l) => l.rps))
        if (!cancelled) {
          setPoints(result.map((p, i) => ({ ...p, mult: levels[i].m })))
          setError('')
        }
      } catch (e) {
        if (!cancelled) setError(e.message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [key])

  const change = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setPresetId(null)
  }
  const choosePreset = (preset) => {
    setForm(toForm(preset.inputs))
    setPresetId(preset.id)
  }

  const selected = points ? Math.min(idx, points.length - 1) : 0
  const sel = points ? points[selected] : null
  const scenePlan = useMemo(() => (sel ? toScenePlan(sel.review, sel.rps) : null), [sel])

  return (
    <>
      <div className="mb-10 max-w-2xl">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-ink">Stress test</h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Pick the traffic you have today. The page sizes a design for it, then raises the traffic
          step by step to show where that design first breaks, what to add, and what it costs to
          keep up.
        </p>
      </div>

      <div className="grid gap-10 lg:grid-cols-[340px_1fr]">
        <Controls
          form={form}
          onChange={change}
          presetId={presetId}
          onPreset={choosePreset}
          valid={Boolean(inputs)}
        />

        <div aria-live="polite">
          {error && (
            <div className="mb-4 border border-strain bg-surface p-4 text-sm text-ink">
              <b>The stress test could not run.</b> {error}
            </div>
          )}

          {sel ? (
            <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <Callout points={points} />

              <div className="mt-8">
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-ink">Traffic growth</span>
                  <span className="text-muted">
                    {sel.mult}× today, {int(sel.rps)} requests per second
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={points.length - 1}
                  step="1"
                  value={selected}
                  onChange={(e) => setIdx(Number(e.target.value))}
                  aria-label="Traffic growth multiplier"
                  className="mt-2 w-full accent-[var(--ink)]"
                />
                <div className="flex justify-between text-xs text-muted">
                  {points.map((p) => <span key={p.rps}>{p.mult}×</span>)}
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
                <Cell label="Traffic" note={`${sel.mult}× the starting traffic`}>
                  {int(sel.rps)}
                </Cell>
                <Cell
                  label="Your design's score"
                  dot={dotFor(sel.review.score)}
                  note={`${criticals(sel.review).length} critical, ${sel.review.findings.length - criticals(sel.review).length} warnings`}
                >
                  {sel.review.score}
                </Cell>
                <Cell label="API servers needed" note={`The design has ${sel.review.architecture.api_servers}`}>
                  {sel.review.recommended.api_servers}
                </Cell>
                <Cell label="Recommended design cost" note={`Your design: ${money(sel.review.cost.total_monthly_usd)}`}>
                  {money(sel.review.recommended_cost_usd)}
                </Cell>
              </div>

              <div
                role="tablist"
                aria-label="Stress test details"
                className="mt-8 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line"
              >
                {TABS.map((t) => (
                  <button
                    key={t}
                    role="tab"
                    type="button"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                    className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium ${
                      tab === t ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div role="tabpanel" className="pt-6">
                {tab === 'Blueprint' && (
                  <div className="space-y-8">
                    <Suspense fallback={<p className="text-muted">Loading the 3D view…</p>}>
                      <Blueprint3D plan={scenePlan} />
                    </Suspense>
                    <Group
                      title="What breaks at this traffic"
                      dot="bg-strain"
                      items={criticals(sel.review).map((f) => f.message).filter((m) => !sel.review.limits.includes(m))}
                    />
                    <Group title="What to change to keep up" dot="bg-caution" items={sel.review.changes} />
                    <Group
                      title="Limits that more servers and replicas cannot fix"
                      dot="bg-strain"
                      items={sel.review.limits}
                    />
                    {criticals(sel.review).length === 0 && sel.review.changes.length === 0 && (
                      <p className="flex items-center gap-2 text-ink">
                        <span className="h-2.5 w-2.5 rounded-full bg-healthy" aria-hidden="true" />
                        The design holds at this traffic with no changes.
                      </p>
                    )}
                  </div>
                )}
                {tab === 'Growth' && <Growth points={points} selected={selected} c={colors} />}
                {tab === 'Table' && <Table points={points} selected={selected} />}
              </div>
            </div>
          ) : (
            !error && <p className="text-muted">Running the stress test…</p>
          )}
        </div>
      </div>
    </>
  )
}