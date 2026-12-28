import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { checkDesign, reviewDesign } from './api'
import Controls from './Controls'
import DesignControls from './DesignControls'
import { int, money } from './format'
import { DEFAULT_PRESET, toForm, toInputs } from './presets'

const Blueprint3D = lazy(() => import('./Blueprint3D'))

const START_DESIGN = { load_balancers: 1, api_servers: 4, cache: false, db_replicas: 0, queue: false }
const TABS = ['Blueprint', 'Findings', 'Compare', 'AI critique']

// These mirror the backend's database limits (assumptions.py). They only decide
// which colour the database is drawn in. Every score and finding comes from the server.
const DB_READ_LIMIT = 5000 * 0.7
const DB_WRITE_LIMIT = 1000 * 0.7

function marksFor(review) {
  const a = review.architecture
  const rec = review.recommended
  const load = review.load

  let db = 'healthy'
  if (
    a.db_replicas === 0 ||
    load.db_read_qps > DB_READ_LIMIT * Math.max(a.db_replicas, 1) ||
    load.db_write_qps > DB_WRITE_LIMIT
  ) {
    db = 'strain'
  } else if (load.db_write_qps > DB_WRITE_LIMIT * 0.5) {
    db = 'caution'
  }

  const missing = []
  if (rec.cache && !a.cache) missing.push('cache')
  if (rec.queue && !a.queue) missing.push('queue')
  if (a.db_replicas === 0) missing.push('replica')

  return { db, servers: a.api_servers < 2 ? 'strain' : undefined, missing }
}

const dotFor = (score) => (score >= 80 ? 'bg-healthy' : score >= 50 ? 'bg-caution' : 'bg-strain')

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

function Group({ title, dot, items }) {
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

function FindingsTab({ review }) {
  const critical = review.findings.filter((f) => f.severity === 'critical').map((f) => f.message)
  const warnings = review.findings.filter((f) => f.severity === 'warning').map((f) => f.message)
  return (
    <div className="space-y-8">
      {review.findings.length === 0 && (
        <p className="flex items-center gap-2 text-ink">
          <span className="h-2.5 w-2.5 rounded-full bg-healthy" aria-hidden="true" />
          No problems found. This design matches what the planner recommends for this traffic.
        </p>
      )}
      {critical.length > 0 && <Group title="Critical" dot="bg-strain" items={critical} />}
      {warnings.length > 0 && <Group title="Warnings" dot="bg-caution" items={warnings} />}
      {review.strengths.length > 0 && <Group title="Working well" dot="bg-healthy" items={review.strengths} />}
    </div>
  )
}

function CompareTab({ review }) {
  const a = review.architecture
  const r = review.recommended
  const yn = (b) => (b ? 'Yes' : 'No')
  const rows = [
    ['Load balancers', a.load_balancers, r.load_balancers],
    ['API servers', a.api_servers, r.api_servers],
    ['Cache', yn(a.cache), yn(r.cache)],
    ['Database replicas', a.db_replicas, r.db_replicas],
    ['Queue', yn(a.queue), yn(r.queue)],
    ['Monthly cost', money(review.cost.total_monthly_usd), money(review.recommended_cost_usd)],
  ]
  return (
    <div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            <th className="py-2 font-medium">Part</th>
            <th className="py-2 font-medium">Your design</th>
            <th className="py-2 font-medium">Recommended</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(([name, yours, rec], i) => {
            const differs = i < 5 && String(yours) !== String(rec)
            return (
              <tr key={name}>
                <td className="py-2.5 text-ink">{name}</td>
                <td className={`py-2.5 font-medium ${differs ? 'text-strain' : 'text-ink'}`}>{yours}</td>
                <td className="py-2.5 font-medium text-ink">{rec}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted">
        Red means your design differs from the recommendation. A cheaper design that cannot carry
        the traffic is not a saving.
      </p>

      {review.changes.length > 0 && (
        <div className="mt-6">
          <h3 className="font-display text-base font-semibold text-ink">To match the recommendation</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
            {review.changes.map((c) => <li key={c}>{c}</li>)}
          </ul>
        </div>
      )}
    </div>
  )
}

function CritiqueTab({ inputs, design }) {
  const key = JSON.stringify({ inputs, design })
  const [state, setState] = useState({ key: null, data: null })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const write = async () => {
    setBusy(true)
    setError('')
    try {
      setState({ key, data: await reviewDesign(inputs, design) })
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const current = state.key === key ? state.data : null

  if (!current) {
    return (
      <div className="max-w-xl">
        <p className="text-ink">
          Get a written critique of this design from a senior engineer's point of view.
        </p>
        <p className="mt-2 text-sm text-muted">
          The score and findings come from the planner's own rules. The AI only explains them, and
          any number it makes up is rejected. If the AI is busy, a template critique is used instead.
        </p>
        <button
          type="button"
          onClick={write}
          disabled={busy}
          className="mt-4 rounded-md bg-ink px-5 py-2.5 text-sm font-semibold text-paper disabled:opacity-50"
        >
          {busy ? 'Writing…' : 'Write the critique'}
        </button>
        {error && <p role="alert" className="mt-3 text-sm text-strain">{error}</p>}
      </div>
    )
  }

  const { critique, source } = current
  return (
    <div className="space-y-6">
      <p className="flex items-center gap-2 text-sm text-muted">
        <span
          className={`h-2.5 w-2.5 rounded-full ${source === 'ai' ? 'bg-healthy' : 'bg-caution'}`}
          aria-hidden="true"
        />
        {source === 'ai' ? 'Written by AI from the findings' : 'Template critique (the AI was not available)'}
      </p>
      <p className="max-w-2xl font-display text-2xl font-semibold leading-snug text-ink">
        {critique.verdict}
      </p>
      {critique.strengths.length > 0 && <Group title="Working well" dot="bg-healthy" items={critique.strengths} />}
      {critique.improvements.length > 0 && <Group title="What to improve" dot="bg-caution" items={critique.improvements} />}
    </div>
  )
}

export default function ReviewPage() {
  const [form, setForm] = useState(() => toForm(DEFAULT_PRESET.inputs))
  const [presetId, setPresetId] = useState(DEFAULT_PRESET.id)
  const [design, setDesign] = useState(START_DESIGN)
  const [review, setReview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState(() =>
    window.matchMedia('(max-width: 767px)').matches ? 'Findings' : 'Blueprint',
  )

  const inputs = useMemo(() => toInputs(form), [form])
  const key = inputs ? JSON.stringify({ inputs: { ...inputs, app_name: undefined }, design }) : ''

  useEffect(() => {
    if (!key) return
    let cancelled = false
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const sent = JSON.parse(key)
        const result = await checkDesign(sent.inputs, sent.design)
        if (!cancelled) {
          setReview(result)
          setError('')
        }
      } catch (e) {
        if (!cancelled) setError(e.message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [key])

  const changeTraffic = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setPresetId(null)
  }
  const choosePreset = (preset) => {
    setForm(toForm(preset.inputs))
    setPresetId(preset.id)
  }
  const useRecommended = () => {
    if (!review) return
    const r = review.recommended
    setDesign({
      load_balancers: r.load_balancers,
      api_servers: r.api_servers,
      cache: r.cache,
      db_replicas: r.db_replicas,
      queue: r.queue,
    })
  }

  const scenePlan = useMemo(
    () =>
      review && inputs
        ? {
            architecture: review.architecture,
            load: review.load,
            bottlenecks: [],
            scores: { scalability: review.score },
            rps: inputs.peak_rps,
            marks: marksFor(review),
          }
        : null,
    [review, inputs],
  )

  const critical = review ? review.findings.filter((f) => f.severity === 'critical').length : 0
  const warnings = review ? review.findings.length - critical : 0

  return (
    <>
      <div className="mb-10 max-w-2xl">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-ink">Review my design</h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Set the servers, replicas, cache and queue you have in mind, and the traffic they must
          carry. The page scores the design as you change it and shows what is missing.
        </p>
      </div>

      <div className="grid gap-10 lg:grid-cols-[340px_1fr]">
        <div className="space-y-8 lg:border-r lg:border-line lg:pr-8">
          <DesignControls
            design={design}
            onChange={(patch) => setDesign((d) => ({ ...d, ...patch }))}
            onUseRecommended={useRecommended}
            canUseRecommended={Boolean(review)}
            onReset={() => setDesign(START_DESIGN)}
          />
          <details open>
            <summary className="cursor-pointer font-display text-lg font-semibold text-ink">
              Traffic it must handle
            </summary>
            <div className="mt-4">
              <Controls
                bare
                form={form}
                onChange={changeTraffic}
                presetId={presetId}
                onPreset={choosePreset}
                valid={Boolean(inputs)}
              />
            </div>
          </details>
        </div>

        <div aria-live="polite">
          {error && (
            <div className="mb-4 border border-strain bg-surface p-4 text-sm text-ink">
              <b>The review could not be updated.</b> {error}
            </div>
          )}

          {review && inputs ? (
            <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <div className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
                <Cell label="Design score" dot={dotFor(review.score)} note="Out of 100">{review.score}</Cell>
                <Cell
                  label="Monthly cost"
                  note={`Recommended: ${money(review.recommended_cost_usd)}`}
                >
                  {money(review.cost.total_monthly_usd)}
                </Cell>
                <Cell label="Availability" note="Modelled, not measured">{review.availability}%</Cell>
                <Cell label="Findings" note={`${critical} critical, ${warnings} warnings`}>
                  {review.findings.length}
                </Cell>
              </div>

              <div
                role="tablist"
                aria-label="Review details"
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
                    {t === 'Findings' && critical > 0 && (
                      <span className="ml-2 rounded-full bg-strain px-1.5 py-0.5 text-xs text-white">{critical}</span>
                    )}
                  </button>
                ))}
              </div>

              <div role="tabpanel" className="pt-6">
                {tab === 'Blueprint' && (
                  <Suspense fallback={<p className="text-muted">Loading the 3D view…</p>}>
                    <Blueprint3D plan={scenePlan} />
                  </Suspense>
                )}
                {tab === 'Findings' && <FindingsTab review={review} />}
                {tab === 'Compare' && <CompareTab review={review} />}
                {tab === 'AI critique' && (
                  <CritiqueTab inputs={{ ...inputs, app_name: form.app_name.trim() || 'My App' }} design={design} />
                )}
              </div>
            </div>
          ) : (
            !error && <p className="text-muted">Reviewing your design…</p>
          )}
        </div>
      </div>
    </>
  )
}