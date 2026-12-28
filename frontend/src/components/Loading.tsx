/** Shown while a page's data is on its way, or when it did not arrive. */
export function Loading({ error, retry }: { error: string; retry: () => void }) {
  if (!error) return <main className="px-5 py-20 text-center" role="status">Loading…</main>
  return (
    <main className="mx-auto max-w-lg px-5 py-20" role="alert">
      <h1 className="text-3xl">This page did not load</h1>
      <p className="mt-3">{error}</p>
      <button className="btn btn-main mt-6" onClick={retry}>Try again</button>
    </main>
  )
}
