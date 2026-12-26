import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getHealth } from './api'

function PageHeader({ title, children }) {
  return (
    <div className="mb-8 max-w-2xl">
      <h1 className="font-display text-4xl font-semibold tracking-tight text-ink">{title}</h1>
      <p className="mt-3 text-base leading-relaxed text-muted">{children}</p>
    </div>
  )
}

function Soon({ stage, children }) {
  return (
    <div className="rounded-md border border-dashed border-line bg-surface p-8 text-muted">
      <p className="max-w-xl">{children}</p>
      <p className="mt-2 text-sm">Coming in stage {stage}.</p>
    </div>
  )
}

function ConnectionStatus() {
  const [state, setState] = useState('checking')

  useEffect(() => {
    getHealth()
      .then(() => setState('ok'))
      .catch(() => setState('down'))
  }, [])

  const styles = {
    checking: ['bg-caution', 'Checking the backend…'],
    ok: ['bg-healthy', 'Backend connected'],
    down: ['bg-strain', 'Backend not reachable. Start it with uvicorn and reload this page.'],
  }[state]

  return (
    <p className="mt-4 flex items-center gap-2 text-sm text-ink" role="status">
      <span className={`h-2.5 w-2.5 rounded-full ${styles[0]}`} />
      {styles[1]}
    </p>
  )
}

export function Planner() {
  return (
    <>
      <PageHeader title="Plan a backend for your traffic">
        Enter your users, request rate and read/write mix. You get the servers, cache, database and
        queue you need, what they cost each month, and where the design will break first.
      </PageHeader>
      <Soon stage="B">
        The planner and its live 3D blueprint are built next.
      </Soon>
      <ConnectionStatus />
    </>
  )
}

export function Review() {
  return (
    <>
      <PageHeader title="Review my design">
        Set your own servers, replicas, cache and queue, and see how they hold up against your traffic.
      </PageHeader>
      <Soon stage="D">Your design will be scored and critiqued here.</Soon>
    </>
  )
}

export function Stress() {
  return (
    <>
      <PageHeader title="Stress test">
        Raise the traffic and watch which parts of your design overload first.
      </PageHeader>
      <Soon stage="E">Drag a traffic slider and see what to add at each level.</Soon>
    </>
  )
}

export function HowItWorks() {
  return (
    <>
      <PageHeader title="How it works">
        Every number the planner uses, why it was chosen, and where the prices come from.
      </PageHeader>
      <Soon stage="F">The assumptions and formulas will be laid out here.</Soon>
    </>
  )
}

export function Practice() {
  return (
    <>
      <PageHeader title="Interview practice">
        Answer system design questions about your own architecture and get feedback.
      </PageHeader>
      <Soon stage="F">Questions based on your generated design will appear here.</Soon>
    </>
  )
}

export function NotFound() {
  return (
    <>
      <PageHeader title="Page not found">
        That address doesn't match any page on this site.
      </PageHeader>
      <Link to="/" className="inline-block rounded-md bg-ink px-4 py-2 text-sm font-semibold text-paper">
        Go to the planner
      </Link>
    </>
  )
}