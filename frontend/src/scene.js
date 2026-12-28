// These mirror the backend's database limits (assumptions.py). They only decide which
// colour the database is drawn in. Every score and finding comes from the server.
const DB_READ_LIMIT = 5000 * 0.7
const DB_WRITE_LIMIT = 1000 * 0.7

export function marksFor(review) {
  const a = review.architecture
  const rec = review.recommended
  const load = review.load

  let db = 'healthy'
  if (
    a.db_replicas === 0 ||
    load.db_read_qps > DB_READ_LIMIT * Math.max(a.db_replicas, 1) ||
    load.db_write_qps > DB_WRITE_LIMIT
  ) {
    db = 'strain'
  } else if (load.db_write_qps > DB_WRITE_LIMIT * 0.5) {
    db = 'caution'
  }

  const missing = []
  if (rec.cache && !a.cache) missing.push('cache')
  if (rec.queue && !a.queue) missing.push('queue')
  if (a.db_replicas === 0) missing.push('replica')

  return { db, servers: a.api_servers < 2 ? 'strain' : undefined, missing }
}

export function toScenePlan(review, rps) {
  return {
    architecture: review.architecture,
    load: review.load,
    bottlenecks: [],
    scores: { scalability: review.score },
    rps,
    marks: marksFor(review),
  }
}