import { NavLink, Outlet } from 'react-router-dom'
import { useTheme } from './theme'

const links = [
  ['/', 'Planner'],
  ['/review', 'Review my design'],
  ['/stress', 'Stress test'],
  ['/how-it-works', 'How it works'],
  ['/practice', 'Practice'],
]

function Mark() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M12 2l9 5v10l-9 5-9-5V7z" />
      <path d="M12 12l9-5M12 12L3 7M12 12v10" />
    </svg>
  )
}

export default function Layout() {
  const [theme, toggleTheme] = useTheme()

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-5 py-3">
          <NavLink to="/" className="flex shrink-0 items-center gap-2 font-display text-lg font-semibold text-ink">
            <Mark />
            Capacity Planner
          </NavLink>

          <nav aria-label="Main" className="flex flex-1 gap-1 overflow-x-auto">
            {links.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${
                    isActive ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <button
            type="button"
            onClick={toggleTheme}
            className="shrink-0 rounded-md border border-line px-3 py-1.5 text-sm text-ink hover:bg-paper"
          >
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 py-4 text-sm text-muted">
          Costs are estimates from AWS on-demand list prices (us-east-1). Capacity figures come from
          documented assumptions, not benchmarks.
        </div>
      </footer>
    </div>
  )
}