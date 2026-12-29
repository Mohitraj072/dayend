import { useEffect, useState } from 'react'

/** Appears after a few seconds, when the free server has to wake up first. */
export function Waking() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4_000)
    return () => clearTimeout(timer)
  }, [])
  return slow && <p className="mt-3" role="status">Our free server was asleep and is waking up. This can take about a minute.</p>
}

/** Shown while a page's data is on its way, or when it did not arrive. */
export function Loading({ error, retry }: { error: string; retry: () => void }) {
  if (!error) {
    return (
      <main className="mx-auto max-w-lg grow px-5 py-20 text-center">
        <p role="status">Loading…</p>
        <Waking />
      </main>
    )
  }
  return (
    <main className="mx-auto max-w-lg px-5 py-20" role="alert">
      <h1 className="text-3xl">This page did not load</h1>
      <p className="mt-3">{error}</p>
      <button className="btn btn-main mt-6" onClick={retry}>Try again</button>
    </main>
  )
}
