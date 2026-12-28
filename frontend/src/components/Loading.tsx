import { useEffect, useState } from 'react'

/** Shown while a page's data is on its way, or when it did not arrive. */
export function Loading({ error, retry }: { error: string; retry: () => void }) {
  // The free server sleeps when nobody visits, and takes about a minute to wake up.
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4_000)
    return () => clearTimeout(timer)
  }, [])

  if (!error) {
    return (
      <main className="mx-auto max-w-lg px-5 py-20 text-center" role="status">
        <p>Loading…</p>
        {slow && <p className="mt-3">Our free server was asleep and is waking up. This can take about a minute.</p>}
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
