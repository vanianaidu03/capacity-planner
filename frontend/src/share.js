export function inputsToQuery(i) {
  return new URLSearchParams({
    n: i.app_name,
    u: String(i.users),
    r: String(i.peak_rps),
    rw: String(i.read_write_ratio),
    s: String(i.storage_gb),
    a: i.needs_async_processing ? '1' : '0',
  }).toString()
}

/** Form values from a shared link, or null if the link has no traffic numbers. */
export function formFromQuery(search) {
  const p = new URLSearchParams(search)
  if (!p.has('u') || !p.has('r')) return null
  const rw = Number(p.get('rw') ?? 80)
  return {
    app_name: (p.get('n') ?? 'My App').slice(0, 80),
    users: p.get('u'),
    peak_rps: p.get('r'),
    read_write_ratio: Number.isFinite(rw) ? Math.min(Math.max(rw, 0), 100) : 80,
    storage_gb: p.get('s') ?? '50',
    needs_async_processing: p.get('a') === '1',
  }
}