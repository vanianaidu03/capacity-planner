import { useEffect, useMemo, useState } from 'react'
import { getPracticeQuestions, gradeAnswer } from './api'
import Controls from './Controls'
import { DEFAULT_PRESET, toForm, toInputs } from './presets'

const MIN_LEN = 10
const MAX_LEN = 1500
const dotFor = (score) => (score >= 80 ? 'bg-healthy' : score >= 50 ? 'bg-caution' : 'bg-strain')

function PointList({ title, items, dot }) {
  if (!items.length) return null
  return (
    <div>
      <h4 className="font-display text-base font-semibold text-ink">{title}</h4>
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

function FeedbackPanel({ fb }) {
  const total = fb.covered.length + fb.missed.length
  return (
    <div className="mt-8 space-y-6 border-t border-line pt-6" aria-live="polite">
      <p className="flex items-center gap-2 text-sm text-muted">
        <span
          className={`h-2.5 w-2.5 rounded-full ${fb.source === 'ai' ? 'bg-healthy' : 'bg-caution'}`}
          aria-hidden="true"
        />
        {fb.source === 'ai'
          ? 'Marked by AI against the key points'
          : 'Marked by keyword matching because the AI was not available. This is cruder, so a good answer in unusual words can be marked down.'}
      </p>

      <p className="flex items-center gap-3 font-display text-3xl font-semibold text-ink">
        <span className={`h-3 w-3 rounded-full ${dotFor(fb.score)}`} aria-hidden="true" />
        {fb.covered.length} of {total} key points
      </p>

      <p className="max-w-2xl leading-relaxed text-ink">{fb.comment}</p>

      <PointList title="You covered" items={fb.covered} dot="bg-healthy" />
      <PointList title="You missed" items={fb.missed} dot="bg-strain" />

      <div className="max-w-2xl border-l-2 border-ink pl-4">
        <h4 className="font-display text-base font-semibold text-ink">Model answer</h4>
        <p className="mt-1 leading-relaxed text-ink">{fb.model_answer}</p>
      </div>
    </div>
  )
}

export default function PracticePage() {
  const [form, setForm] = useState(() => toForm(DEFAULT_PRESET.inputs))
  const [presetId, setPresetId] = useState(DEFAULT_PRESET.id)
  const [questions, setQuestions] = useState(null)
  const [current, setCurrent] = useState(0)
  const [drafts, setDrafts] = useState({})
  const [results, setResults] = useState({})
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')

  const inputs = useMemo(() => toInputs(form), [form])
  const key = inputs ? JSON.stringify({ ...inputs, app_name: undefined }) : ''

  // New traffic means new questions, so earlier answers no longer apply.
  useEffect(() => {
    if (!key) return
    let cancelled = false
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const list = await getPracticeQuestions(JSON.parse(key))
        if (!cancelled) {
          setQuestions(list)
          setCurrent(0)
          setDrafts({})
          setResults({})
          setLoadError('')
          setError('')
        }
      } catch (e) {
        if (!cancelled) setLoadError(e.message)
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

  const q = questions ? questions[Math.min(current, questions.length - 1)] : null
  const draft = q ? drafts[q.id] ?? '' : ''
  const result = q ? results[q.id] : undefined
  const trimmed = draft.trim()
  const answered = questions ? questions.filter((x) => results[x.id]).length : 0
  const average = answered
    ? Math.round(questions.reduce((s, x) => s + (results[x.id]?.score ?? 0), 0) / answered)
    : 0

  const submit = async () => {
    if (!q || !key || trimmed.length < MIN_LEN) return
    setBusy(true)
    setError('')
    try {
      const fb = await gradeAnswer(JSON.parse(key), q.id, trimmed)
      setResults((r) => ({ ...r, [q.id]: fb }))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="mb-10 max-w-2xl">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-ink">Interview practice</h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Pick the traffic on the left. The questions are about the design the planner recommends
          for it, the kind an interviewer asks about your own architecture. Write your answer in
          your own words and see which key points you covered.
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

        <div>
          {loadError && (
            <div className="mb-4 border border-strain bg-surface p-4 text-sm text-ink">
              <b>The questions could not be loaded.</b> {loadError}
            </div>
          )}

          {q ? (
            <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="group" aria-label="Questions" className="flex flex-wrap gap-2">
                  {questions.map((item, i) => {
                    const r = results[item.id]
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setCurrent(i)
                          setError('')
                        }}
                        aria-current={item.id === q.id ? 'true' : undefined}
                        aria-label={`Question ${i + 1}, ${item.topic}${r ? `, scored ${r.score} out of 100` : ', not answered'}`}
                        className={`flex h-9 min-w-9 items-center justify-center gap-1.5 border px-2.5 text-sm font-medium ${
                          item.id === q.id ? 'border-ink bg-ink text-paper' : 'border-line bg-surface text-ink hover:border-ink'
                        }`}
                      >
                        {i + 1}
                        {r && <span className={`h-2 w-2 rounded-full ${dotFor(r.score)}`} aria-hidden="true" />}
                      </button>
                    )
                  })}
                </div>
                <p className="text-sm text-muted">
                  {answered} of {questions.length} answered{answered > 0 && `, average ${average}`}
                </p>
              </div>

              <div className="mt-8">
                <p className="text-sm text-muted">
                  {q.topic}. A good answer makes {q.point_count} point{q.point_count === 1 ? '' : 's'}.
                </p>
                <h2 className="mt-1 max-w-3xl font-display text-2xl font-semibold leading-snug text-ink">
                  {q.prompt}
                </h2>

                <label htmlFor="answer" className="sr-only">Your answer</label>
                <textarea
                  id="answer"
                  rows={7}
                  maxLength={MAX_LEN}
                  value={draft}
                  onChange={(e) => setDrafts((d) => ({ ...d, [q.id]: e.target.value }))}
                  placeholder="Write your answer the way you would say it in an interview."
                  className="mt-4 block w-full border border-line bg-surface p-3 text-sm leading-relaxed text-ink placeholder:text-muted focus:border-ink focus:outline-none"
                />

                <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-muted">
                    {trimmed.length < MIN_LEN
                      ? `Write at least ${MIN_LEN} characters to be marked.`
                      : `${draft.length} of ${MAX_LEN} characters`}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrent((c) => Math.max(0, c - 1))}
                      disabled={current === 0}
                      className="border border-line bg-surface px-3 py-2 text-sm font-medium text-ink hover:border-ink disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrent((c) => Math.min(questions.length - 1, c + 1))}
                      disabled={current >= questions.length - 1}
                      className="border border-line bg-surface px-3 py-2 text-sm font-medium text-ink hover:border-ink disabled:opacity-40"
                    >
                      Next
                    </button>
                    <button
                      type="button"
                      onClick={submit}
                      disabled={busy || trimmed.length < MIN_LEN}
                      className="bg-ink px-5 py-2 text-sm font-semibold text-paper disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busy ? 'Marking…' : result ? 'Mark again' : 'Check my answer'}
                    </button>
                  </div>
                </div>

                {error && <p role="alert" className="mt-3 text-sm text-strain">{error}</p>}
                {result && <FeedbackPanel fb={result} />}
              </div>
            </div>
          ) : (
            !loadError && <p className="text-muted">Preparing your questions…</p>
          )}
        </div>
      </div>
    </>
  )
}