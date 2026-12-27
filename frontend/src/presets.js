export const PRESETS = [
  {
    id: 'startup',
    name: 'Early startup',
    inputs: { app_name: 'Early startup', users: 10000, peak_rps: 150, read_write_ratio: 75, storage_gb: 20, needs_async_processing: false },
  },
  {
    id: 'saas',
    name: 'SaaS API',
    inputs: { app_name: 'SaaS API', users: 50000, peak_rps: 800, read_write_ratio: 60, storage_gb: 200, needs_async_processing: true },
  },
  {
    id: 'food',
    name: 'Food delivery',
    inputs: { app_name: 'Food delivery', users: 500000, peak_rps: 3000, read_write_ratio: 80, storage_gb: 500, needs_async_processing: true },
  },
  {
    id: 'shop',
    name: 'Online shop',
    inputs: { app_name: 'Online shop', users: 1000000, peak_rps: 5000, read_write_ratio: 85, storage_gb: 2000, needs_async_processing: true },
  },
  {
    id: 'feed',
    name: 'Social feed',
    inputs: { app_name: 'Social feed', users: 2000000, peak_rps: 8000, read_write_ratio: 90, storage_gb: 5000, needs_async_processing: true },
  },
  {
    id: 'video',
    name: 'Video streaming',
    inputs: { app_name: 'Video streaming', users: 5000000, peak_rps: 12000, read_write_ratio: 95, storage_gb: 20000, needs_async_processing: false },
  },
]

export const DEFAULT_PRESET = PRESETS.find((p) => p.id === 'food')

export function toForm(inputs) {
  return {
    app_name: inputs.app_name,
    users: String(inputs.users),
    peak_rps: String(inputs.peak_rps),
    read_write_ratio: inputs.read_write_ratio,
    storage_gb: String(inputs.storage_gb),
    needs_async_processing: inputs.needs_async_processing,
  }
}

/** Form strings to the API shape, or null if something is missing or out of range. */
export function toInputs(f) {
  const users = Number(f.users)
  const rps = Number(f.peak_rps)
  const storage = Number(f.storage_gb)
  const ok =
    Number.isFinite(users) && users >= 1 && users <= 1e9 &&
    Number.isFinite(rps) && rps >= 1 && rps <= 1e6 &&
    Number.isFinite(storage) && storage >= 0 && storage <= 1e7
  if (!ok) return null
  return {
    app_name: f.app_name.trim() || 'My App',
    users: Math.round(users),
    peak_rps: Math.round(rps),
    read_write_ratio: Number(f.read_write_ratio),
    storage_gb: storage,
    needs_async_processing: f.needs_async_processing,
  }
}