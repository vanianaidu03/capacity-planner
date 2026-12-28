function Stepper({ label, hint, value, min, max, onChange }) {
  const set = (v) => onChange(Math.min(max, Math.max(min, Math.round(v))))
  const btn =
    'h-9 w-9 border border-line bg-surface text-lg text-ink hover:border-ink disabled:opacity-40'

  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <div className="text-sm font-medium text-ink">{label}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      <div className="flex items-center">
        <button type="button" aria-label={`Fewer: ${label}`} className={btn} disabled={value <= min} onClick={() => set(value - 1)}>
          −
        </button>
        <input
          aria-label={label}
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => e.target.value !== '' && set(Number(e.target.value))}
          className="h-9 w-14 border-y border-line bg-surface text-center text-sm text-ink focus:outline-none"
        />
        <button type="button" aria-label={`More: ${label}`} className={btn} disabled={value >= max} onClick={() => set(value + 1)}>
          +
        </button>
      </div>
    </div>
  )
}

function Switch({ label, hint, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        className="mt-1 h-4 w-4 accent-[var(--ink)]"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}

export default function DesignControls({ design, onChange, onUseRecommended, canUseRecommended, onReset }) {
  return (
    <section aria-label="Your design" className="space-y-5">
      <h2 className="font-display text-lg font-semibold text-ink">Your design</h2>

      <Stepper
        label="Load balancers" hint="Spread traffic, detect failures"
        value={design.load_balancers} min={0} max={5}
        onChange={(v) => onChange({ load_balancers: v })}
      />
      <Stepper
        label="API servers" hint="The machines handling requests"
        value={design.api_servers} min={1} max={200}
        onChange={(v) => onChange({ api_servers: v })}
      />
      <Stepper
        label="Database replicas" hint="Copies of the database for reads"
        value={design.db_replicas} min={0} max={20}
        onChange={(v) => onChange({ db_replicas: v })}
      />
      <Switch
        label="Cache" hint="Keeps popular reads away from the database"
        checked={design.cache} onChange={(v) => onChange({ cache: v })}
      />
      <Switch
        label="Queue" hint="Absorbs bursts and background work"
        checked={design.queue} onChange={(v) => onChange({ queue: v })}
      />

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={onUseRecommended}
          disabled={!canUseRecommended}
          className="rounded-md bg-ink px-3 py-1.5 text-sm font-semibold text-paper disabled:opacity-50"
        >
          Use the recommended design
        </button>
        <button
          type="button"
          onClick={onReset}
          className="rounded-md border border-line px-3 py-1.5 text-sm font-medium text-ink hover:border-ink"
        >
          Reset
        </button>
      </div>
    </section>
  )
}