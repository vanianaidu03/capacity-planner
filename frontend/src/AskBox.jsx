import { useState } from 'react'
import { parseText } from './api'

const EXAMPLES = [
  'A food delivery app with 500k users, mostly reads',
  'A video site with 2 million users and 12,000 requests per second',
  'A booking system, 80,000 users, 60% reads, needs background emails',
]

export default function AskBox({ onResult }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [outcome, setOutcome] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    if (text.trim().length < 3) return
    setBusy(true)
    setError('')
    try {
      const result = await parseText(text.trim())
      setOutcome(result)
      onResult(result.inputs)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Describe your app" className="no-print mb-10 max-w-3xl">
      <form onSubmit={submit}>
        <label htmlFor="describe" className="font-display text-lg font-semibold text-ink">
          Or describe your app in a sentence
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="describe"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            placeholder="A food delivery app with 500k users, mostly reads"
            className="block w-full rounded-md border border-line bg-surface px-3 py-2.5 text-sm text-ink
                       placeholder:text-muted focus:border-ink focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || text.trim().length < 3}
            className="shrink-0 rounded-md bg-ink px-5 py-2.5 text-sm font-semibold text-paper
                       disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Reading…' : 'Fill in the numbers'}
          </button>
        </div>
      </form>

      <div className="mt-2 flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => setText(ex)}
            className="rounded-md border border-line px-2.5 py-1 text-xs text-muted hover:border-ink hover:text-ink"
          >
            {ex}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-strain">{error}</p>
      )}

      {outcome && !error && (
        <div className="mt-4 border-l-2 border-ink pl-4 text-sm" aria-live="polite">
          <p className="flex items-center gap-2 text-ink">
            <span
              className={`h-2.5 w-2.5 rounded-full ${outcome.source === 'ai' ? 'bg-healthy' : 'bg-caution'}`}
              aria-hidden="true"
            />
            {outcome.source === 'ai'
              ? 'Read by AI. Check the numbers on the left.'
              : 'Read by keyword rules, because the AI was not available. Check the numbers on the left.'}
          </p>
          {outcome.assumed.length > 0 && (
            <>
              <p className="mt-2 font-medium text-ink">Filled in for you</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
                {outcome.assumed.map((a) => <li key={a}>{a}</li>)}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  )
}