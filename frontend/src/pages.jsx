import { Link } from 'react-router-dom'

export function NotFound() {
  return (
    <>
      <div className="mb-8 max-w-2xl">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-ink">Page not found</h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          That address doesn't match any page on this site.
        </p>
      </div>
      <Link to="/" className="inline-block rounded-md bg-ink px-4 py-2 text-sm font-semibold text-paper">
        Go to the planner
      </Link>
    </>
  )
}