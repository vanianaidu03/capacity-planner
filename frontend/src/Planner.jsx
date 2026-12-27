import { useEffect, useMemo, useState } from 'react'
import { getHealth, getPlan } from './api'
import AskBox from './AskBox'
import Controls from './Controls'
import ExportBar from './ExportBar'
import PlanView from './PlanView'
import { DEFAULT_PRESET, toForm, toInputs } from './presets'
import { formFromQuery, inputsToQuery } from './share'

function ConnectionStatus() {
  const [state, setState] = useState('checking')

  useEffect(() => {
    getHealth().then(() => setState('ok')).catch(() => setState('down'))
  }, [])

  const [dot, text] = {
    checking: ['bg-caution', 'Checking the backend'],
    ok: ['bg-healthy', 'Backend connected'],
    down: ['bg-strain', 'Backend not reachable. Start it with uvicorn and reload this page.'],
  }[state]

  return (
    <p className="no-print mt-10 flex items-center gap-2 text-sm text-muted" role="status">
      <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />
      {text}
    </p>
  )
}

export default function Planner() {
  const [shared] = useState(() => formFromQuery(window.location.search))
  const [form, setForm] = useState(() => shared ?? toForm(DEFAULT_PRESET.inputs))
  const [presetId, setPresetId] = useState(shared ? null : DEFAULT_PRESET.id)
  const [plan, setPlan] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const inputs = useMemo(() => toInputs(form), [form])
  const appName = form.app_name.trim() || 'My App'
  // The name does not change the plan, so it is left out of the request key.
  const key = inputs ? JSON.stringify({ ...inputs, app_name: undefined }) : ''

  // Keep the address bar in step with the inputs, so the URL is always shareable.
  useEffect(() => {
    if (inputs) window.history.replaceState(null, '', `?${inputsToQuery(inputs)}`)
  }, [inputs])

  useEffect(() => {
    if (!key) return
    let cancelled = false
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const sent = JSON.parse(key)
        const result = await getPlan(sent)
        if (!cancelled) {
          setPlan({ ...result, rps: sent.peak_rps, inputs: sent })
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

  const change = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setPresetId(null)
  }
  const choosePreset = (preset) => {
    setForm(toForm(preset.inputs))
    setPresetId(preset.id)
  }
  const fromText = (parsed) => {
    setForm(toForm(parsed))
    setPresetId(null)
  }

  return (
    <>
      <div className="mb-10 max-w-2xl">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-ink">
          Plan a backend for your traffic
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Enter your users, request rate and read/write mix. You get the servers, cache, database
          and queue you need, what they cost each month, and where the design will break first.
        </p>
      </div>

      <AskBox onResult={fromText} />

      <div className="planner-grid grid gap-10 lg:grid-cols-[340px_1fr]">
        <div className="no-print">
          <Controls
            form={form}
            onChange={change}
            presetId={presetId}
            onPreset={choosePreset}
            valid={Boolean(inputs)}
          />
        </div>

        <div aria-live="polite">
          {error && (
            <div className="mb-4 border border-strain bg-surface p-4 text-sm text-ink">
              <b>The plan could not be updated.</b> {error}
            </div>
          )}
          {plan ? (
            <>
              <PlanView plan={plan} updating={loading} appName={appName} />
              <ExportBar plan={plan} name={appName} />
            </>
          ) : (
            !error && <p className="text-muted">Calculating your plan…</p>
          )}
        </div>
      </div>

      <ConnectionStatus />
    </>
  )
}