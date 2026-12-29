import type { ReactNode } from 'react'

/** Login and sign-up: the form on one side, a large picture on the other. */
export function FormPage({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto grid w-full max-w-7xl gap-10 px-5 py-8 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-2">
      <div className="mx-auto w-full max-w-md self-center py-6">{children}</div>
      <img src="/samples/croissant.webp" alt="" className="hidden size-full max-h-[46rem] self-center rounded-[2rem] object-cover lg:block" />
    </main>
  )
}
