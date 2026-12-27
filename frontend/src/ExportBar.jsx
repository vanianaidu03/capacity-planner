import { useState } from 'react'
import { int, money, percent } from './format'

function summaryText(plan, name) {
  const { architecture: a, load, cost, scores, bottlenecks } = plan
  const lines = [
    `${name}: capacity plan for ${int(plan.rps)} requests per second`,
    '',
    `API servers: ${a.api_servers} (${percent(load.server_utilisation)} busy at peak)`,
    `Load balancer: ${a.load_balancers}`,
    `Database: 1 primary, ${a.db_replicas} read replica(s)`,
    `Cache: ${a.cache ? 'yes' : 'no'}, Queue: ${a.queue ? 'yes' : 'no'}`,
    `Estimated cost: ${money(cost.total_monthly_usd)} per month (AWS on-demand estimate)`,
    `Scalability ${scores.scalability}/100, availability ${scores.availability}% (modelled)`,
  ]
  if (bottlenecks.length) lines.push('', 'Risks:', ...bottlenecks.map((b) => `- ${b}`))
  return lines.join('\n')
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'capacity'

function Btn({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:border-ink"
    >
      {children}
    </button>
  )
}

export default function ExportBar({ plan, name }) {
  const [note, setNote] = useState('')

  const flash = (text) => {
    setNote(text)
    setTimeout(() => setNote(''), 2500)
  }

  const copy = async (text, done) => {
    try {
      await navigator.clipboard.writeText(text)
      flash(done)
    } catch {
      flash('Copying was blocked by the browser.')
    }
  }

  const download = () => {
    const { rps, ...data } = plan
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${slug(name)}-plan.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="no-print mt-10 flex flex-wrap items-center gap-2 border-t border-line pt-4">
      <Btn onClick={() => copy(window.location.href, 'Link copied')}>Copy link to this plan</Btn>
      <Btn onClick={() => copy(summaryText(plan, name), 'Summary copied')}>Copy text summary</Btn>
      <Btn onClick={download}>Download JSON</Btn>
      <Btn onClick={() => window.print()}>Print or save as PDF</Btn>
      <span role="status" className="text-sm text-muted">{note}</span>
    </div>
  )
}