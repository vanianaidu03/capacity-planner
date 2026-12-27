import { useState } from 'react'
import { explainPlan } from './api'

function List({ title, items }) {
  if (!items?.length) return null
  return (
    <div>
      <h3 className="font-display text-base font-semibold text-ink">{title}</h3>
      <ul className="mt-2 list-disc space-y-2 pl-5 text-ink">
        {items.map((t) => <li key={t} className="max-w-2xl leading-relaxed">{t}</li>)}
      </ul>
    </div>
  )
}

export default function ExplainTab({ input }) {
  const key = JSON.stringify(input)
  const [state, setState] = useState({ key: null, data: null })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const write = async () => {
    setBusy(true)
    setError('')
    try {
      setState({ key, data: await explainPlan(input) })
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
          Get a short written explanation of this plan: why it looks the way it does, what it
          trades away, and what could go wrong.
        </p>
        <p className="mt-2 text-sm text-muted">
          An AI writes it from the plan's own numbers, and any number it makes up is rejected. If
          the AI is busy, a template summary is used instead.
        </p>
        <button
          type="button"
          onClick={write}
          disabled={busy}
          className="mt-4 rounded-md bg-ink px-5 py-2.5 text-sm font-semibold text-paper disabled:opacity-50"
        >
          {busy ? 'Writing…' : 'Write the summary'}
        </button>
        {error && <p role="alert" className="mt-3 text-sm text-strain">{error}</p>}
      </div>
    )
  }

  const { summary, source } = current
  return (
    <div className="space-y-6">
      <p className="flex items-center gap-2 text-sm text-muted">
        <span
          className={`h-2.5 w-2.5 rounded-full ${source === 'ai' ? 'bg-healthy' : 'bg-caution'}`}
          aria-hidden="true"
        />
        {source === 'ai' ? 'Written by AI from the plan' : 'Template summary (the AI was not available)'}
      </p>
      <p className="max-w-2xl font-display text-2xl font-semibold leading-snug text-ink">
        {summary.headline}
      </p>
      <List title="Why this design" items={summary.key_points} />
      <List title="What it trades away" items={summary.tradeoffs} />
      <List title="What could go wrong" items={summary.risks} />
    </div>
  )
}