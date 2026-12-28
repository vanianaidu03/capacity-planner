import { PRESETS } from './presets'
import { int } from './format'

const MIN_RPS = 10
const MAX_RPS = 100000
const clamp = (v) => Math.min(Math.max(v, MIN_RPS), MAX_RPS)
const toPos = (rps) => Math.round(((Math.log10(clamp(rps)) - 1) / 4) * 100)

function fromPos(pos) {
  const v = 10 ** (1 + (pos / 100) * 4)
  const p = 10 ** (Math.floor(Math.log10(v)) - 1)
  return Math.round(v / p) * p
}

const inputClass =
  'mt-1 block w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink ' +
  'placeholder:text-muted focus:border-ink focus:outline-none'

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
    </label>
  )
}

export default function Controls({ form, onChange, presetId, onPreset, valid, bare = false }) {
  const rpsValue = Number(form.peak_rps)
  const rps = Number.isFinite(rpsValue) ? rpsValue : MIN_RPS
  const ratio = Number(form.read_write_ratio)

  return (
        <section
      aria-label="Traffic inputs"
      className={`space-y-8 ${bare ? '' : 'lg:border-r lg:border-line lg:pr-8'}`}>
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">Start from an example</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={presetId === p.id}
              onClick={() => onPreset(p)}
              className={`rounded-md border px-3 py-1.5 text-sm font-medium ${
                presetId === p.id
                  ? 'border-ink bg-ink text-paper'
                  : 'border-line bg-surface text-ink hover:border-ink'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Illustrative starting points, not measured data.</p>
      </div>

      <div className="space-y-5">
        <h2 className="font-display text-lg font-semibold text-ink">Your traffic</h2>

        <Field label="Application name">
          <input
            className={inputClass}
            value={form.app_name}
            maxLength={80}
            onChange={(e) => onChange({ app_name: e.target.value })}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Users">
            <input
              className={inputClass}
              type="number" min="1" inputMode="numeric"
              value={form.users}
              onChange={(e) => onChange({ users: e.target.value })}
            />
          </Field>
          <Field label="Requests per second">
            <input
              className={inputClass}
              type="number" min="1" inputMode="numeric"
              value={form.peak_rps}
              onChange={(e) => onChange({ peak_rps: e.target.value })}
            />
          </Field>
        </div>

        <div>
          <div className="flex justify-between text-sm">
            <span className="font-medium text-ink">Peak traffic</span>
            <span className="text-muted">{int(rps)} requests per second</span>
          </div>
          <input
            type="range" min="0" max="100"
            aria-label="Peak requests per second, logarithmic scale"
            className="mt-2 w-full accent-[var(--ink)]"
            value={toPos(rps)}
            onChange={(e) => onChange({ peak_rps: String(fromPos(Number(e.target.value))) })}
          />
          <div className="flex justify-between text-xs text-muted">
            <span>10</span>
            <span>100,000</span>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-sm">
            <span className="font-medium text-ink">Reads and writes</span>
            <span className="text-muted">{ratio}% reads, {100 - ratio}% writes</span>
          </div>
          <input
            type="range" min="0" max="100"
            aria-label="Percentage of requests that are reads"
            className="mt-2 w-full accent-[var(--ink)]"
            value={ratio}
            onChange={(e) => onChange({ read_write_ratio: Number(e.target.value) })}
          />
        </div>

        <Field label="Storage (GB)">
          <input
            className={inputClass}
            type="number" min="0" inputMode="decimal"
            value={form.storage_gb}
            onChange={(e) => onChange({ storage_gb: e.target.value })}
          />
        </Field>

        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--ink)]"
            checked={form.needs_async_processing}
            onChange={(e) => onChange({ needs_async_processing: e.target.checked })}
          />
          Needs background or async processing
        </label>

        {!valid && (
          <p role="alert" className="text-sm text-strain">
            Enter users, requests per second and storage as numbers. Users and requests must be
            at least 1.
          </p>
        )}
      </div>
    </section>
  )
}