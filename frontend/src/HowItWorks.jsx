import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getModel } from './api'
import { money } from './format'

function Section({ s }) {
  return (
    <section id={s.id} className="scroll-mt-24">
      <h2 className="font-display text-2xl font-semibold text-ink">{s.title}</h2>
      <p className="mt-2 max-w-2xl leading-relaxed text-muted">{s.intro}</p>

      <div className="mt-4 space-y-2">
        {s.formulas.map((f) => (
          <pre
            key={f}
            className="whitespace-pre-wrap border border-line bg-surface p-3 font-mono text-sm leading-relaxed text-ink"
          >
            {f}
          </pre>
        ))}
      </div>

      <dl className="mt-4 divide-y divide-line border-y border-line">
        {s.params.map((p) => (
          <div key={p.name} className="grid gap-1 py-3 sm:grid-cols-[210px_150px_1fr] sm:gap-4">
            <dt className="font-medium text-ink">{p.name}</dt>
            <dd className="font-display text-lg font-semibold text-ink">{p.value}</dd>
            <dd className="text-sm leading-relaxed text-muted">{p.why}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Prices({ model }) {
  return (
    <section id="prices" className="scroll-mt-24">
      <h2 className="font-display text-2xl font-semibold text-ink">Prices</h2>
      <p className="mt-2 max-w-2xl leading-relaxed text-muted">
        On-demand list prices for the {model.region} region, checked {model.as_of}, using 730 hours
        in a month. They are estimates, so check the linked page for the current price before you
        rely on a figure.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="py-2 pr-4 font-medium">Component</th>
              <th className="py-2 pr-4 font-medium">What it models</th>
              <th className="py-2 pr-4 font-medium">Price</th>
              <th className="py-2 font-medium">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {model.prices.map((p) => (
              <tr key={p.component}>
                <td className="py-3 pr-4 font-medium text-ink">{p.component}</td>
                <td className="py-3 pr-4 text-muted">{p.reference}</td>
                <td className="py-3 pr-4 text-ink">
                  {money(p.monthly_usd)} <span className="text-muted">{p.unit}</span>
                </td>
                <td className="py-3">
                  <a
                    href={p.source}
                    target="_blank"
                    rel="noreferrer"
                    className="text-ink underline underline-offset-2 hover:no-underline"
                  >
                    {p.component} pricing
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function List({ id, title, intro, items }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="font-display text-2xl font-semibold text-ink">{title}</h2>
      {intro && <p className="mt-2 max-w-2xl leading-relaxed text-muted">{intro}</p>}
      <ul className="mt-4 list-disc space-y-2 pl-5 text-ink">
        {items.map((t) => (
          <li key={t} className="max-w-2xl leading-relaxed">{t}</li>
        ))}
      </ul>
    </section>
  )
}

export default function HowItWorks() {
  const [model, setModel] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getModel().then(setModel).catch((e) => setError(e.message))
  }, [])

  const toc = model
    ? [
        ...model.sections.map((s) => [s.id, s.title]),
        ['prices', 'Prices'],
        ['not-included', 'Not included'],
        ['limitations', 'Limitations'],
      ]
    : []

  return (
    <>
      <div className="mb-10 max-w-2xl">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-ink">How it works</h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Every result on this site comes from the numbers below. They are read straight from the
          backend that does the calculating, so this page cannot disagree with the results. They
          are planning estimates, not benchmarks.
        </p>
      </div>

      {error && (
        <div className="border border-strain bg-surface p-4 text-sm text-ink">
          <b>The assumptions could not be loaded.</b> {error}
        </div>
      )}
      {!model && !error && <p className="text-muted">Loading the assumptions…</p>}

      {model && (
        <div className="grid gap-10 lg:grid-cols-[200px_1fr]">
          <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
            <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm lg:block lg:space-y-2">
              {toc.map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`} className="text-muted hover:text-ink">{label}</a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="space-y-14">
            {model.sections.map((s) => <Section key={s.id} s={s} />)}
            <Prices model={model} />
            <List
              id="not-included"
              title="Not included in the cost"
              intro="The monthly figures cover the parts the planner sizes. These are left out."
              items={model.not_included}
            />
            <List id="limitations" title="Limitations" items={model.limitations} />

            <p className="border-t border-line pt-6 text-ink">
              See what these numbers do for your own traffic on the{' '}
              <Link to="/" className="underline underline-offset-2 hover:no-underline">planner</Link>.
            </p>
          </div>
        </div>
      )}
    </>
  )
}