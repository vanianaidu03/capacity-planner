import { lazy, Suspense, useState } from 'react'
import ExplainTab from './ExplainTab'
import { int, money, percent } from './format'

const Blueprint3D = lazy(() => import('./Blueprint3D'))

const ROLES = {
  'Load balancer': 'Spreads traffic across servers and routes around failures.',
  'API servers': 'Handle the requests. Sized to stay below the target load at peak.',
  Cache: 'Answers repeated reads so they never reach the database.',
  'Database primary': 'The single place where every write goes.',
  'Read replicas': 'Serve reads and keep a copy if the primary fails.',
  Queue: 'Absorbs bursts and moves slow work out of the request.',
}

const dotFor = (score) =>
  score >= 80 ? 'bg-healthy' : score >= 50 ? 'bg-caution' : 'bg-strain'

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

function Summary({ plan }) {
  const { architecture: a, load, cost, scores } = plan
  return (
    <div className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
      <Cell label="Monthly cost" note="Estimate, AWS on-demand">{money(cost.total_monthly_usd)}</Cell>
      <Cell label="API servers" note={`${percent(load.server_utilisation)} busy at peak`}>{a.api_servers}</Cell>
      <Cell label="Scalability" dot={dotFor(scores.scalability)} note="Out of 100">{scores.scalability}</Cell>
      <Cell label="Availability" note="Modelled, not measured">{scores.availability}%</Cell>
    </div>
  )
}

function ArchitectureTab({ plan }) {
  const { architecture: a, load } = plan
  const parts = [
    ['Load balancer', a.load_balancers],
    ['API servers', a.api_servers],
    a.cache && ['Cache', 1],
    ['Database primary', a.db_primaries],
    ['Read replicas', a.db_replicas],
    a.queue && ['Queue', 1],
  ].filter(Boolean)

  const util = load.server_utilisation
  const tone = util > 1 ? 'bg-strain' : util > 0.6 ? 'bg-caution' : 'bg-healthy'

  return (
    <div>
      <ul className="divide-y divide-line">
        {parts.map(([name, count]) => (
          <li key={name} className="flex items-start justify-between gap-6 py-3">
            <div>
              <div className="font-medium text-ink">{name}</div>
              <div className="text-sm text-muted">{ROLES[name]}</div>
            </div>
            <div className="font-display text-2xl font-semibold text-ink">{count}</div>
          </li>
        ))}
      </ul>

      <div className="mt-6">
        <div className="flex justify-between text-sm">
          <span className="font-medium text-ink">API server load at peak</span>
          <span className="text-muted">{percent(util)}</span>
        </div>
        <div className="mt-1 h-2 rounded-full bg-line">
          <div className={`h-2 rounded-full ${tone}`} style={{ width: `${Math.min(util, 1) * 100}%` }} />
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-px border border-line bg-line text-sm">
        {[
          ['Database reads', `${int(load.db_read_qps)} per second`],
          ['Database writes', `${int(load.db_write_qps)} per second`],
          ['Cache hit rate', percent(load.cache_hit_rate)],
        ].map(([k, v]) => (
          <div key={k} className="bg-surface p-3">
            <dt className="text-muted">{k}</dt>
            <dd className="mt-0.5 font-medium text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function CostTab({ plan }) {
  const { items, total_monthly_usd: total } = plan.cost
  return (
    <ul className="space-y-4">
      {items.map((item) => (
        <li key={item.name}>
          <div className="flex justify-between text-sm">
            <span className="text-ink">{item.name}</span>
            <span className="font-medium text-ink">{money(item.monthly_usd)}</span>
          </div>
          <div className="mt-1 h-1.5 bg-line">
            <div className="h-1.5 bg-ink" style={{ width: `${total ? (item.monthly_usd / total) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
      <li className="flex justify-between border-t border-line pt-3 font-semibold text-ink">
        <span>Total per month</span>
        <span>{money(total)}</span>
      </li>
    </ul>
  )
}

function RisksTab({ plan }) {
  const { bottlenecks, scores } = plan
  return (
    <div className="space-y-4">
      {bottlenecks.length === 0 ? (
        <p className="flex items-center gap-2 text-ink">
          <span className="h-2.5 w-2.5 rounded-full bg-healthy" aria-hidden="true" />
          At this traffic, nothing hits a limit that extra servers or replicas cannot fix.
        </p>
      ) : (
        <ul className="space-y-3">
          {bottlenecks.map((b) => (
            <li key={b} className="flex gap-3 text-ink">
              <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-strain" aria-hidden="true" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted">
        The scalability score starts at 100, loses 30 points for each limit like this, and loses 10
        more when write load passes half of what one database primary can take. Yours is{' '}
        {scores.scalability}.
      </p>
    </div>
  )
}

function WhyTab({ plan }) {
  return (
    <ul className="space-y-3 text-ink">
      {plan.explanations.map((e) => (
        <li key={e} className="max-w-2xl leading-relaxed">{e}</li>
      ))}
    </ul>
  )
}

const TABS = ['Blueprint', 'Architecture', 'Cost', 'Risks', 'Why this design', 'AI summary']

export default function PlanView({ plan, updating, appName }) {
  const [tab, setTab] = useState(() =>
    window.matchMedia('(max-width: 767px)').matches ? 'Architecture' : 'Blueprint',
  )
  const risks = plan.bottlenecks.length

  return (
    <div className={updating ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      <Summary plan={plan} />

      <div
        role="tablist"
        aria-label="Plan details"
        className="no-print mt-8 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line"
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
            {t === 'Risks' && risks > 0 && (
              <span className="ml-2 rounded-full bg-strain px-1.5 py-0.5 text-xs text-white">{risks}</span>
            )}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="pt-6">
        {tab === 'Blueprint' && (
          <Suspense fallback={<p className="text-muted">Loading the 3D view…</p>}>
            <Blueprint3D plan={plan} />
          </Suspense>
        )}
        {tab === 'Architecture' && <ArchitectureTab plan={plan} />}
        {tab === 'Cost' && <CostTab plan={plan} />}
        {tab === 'Risks' && <RisksTab plan={plan} />}
        {tab === 'Why this design' && <WhyTab plan={plan} />}
        {tab === 'AI summary' && <ExplainTab input={{ ...plan.inputs, app_name: appName }} />}
      </div>
    </div>
  )
}