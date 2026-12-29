import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { DealTile, DealTileSkeleton } from '../components/DealTile'
import { HomeStory } from '../components/HomeStory'
import { TryDemo } from '../components/TryDemo'
import { useApi } from '../lib/api'
import type { Deal } from '../lib/shop'

const steps = [
  ['The bakery lists what is left', 'Near closing time, it adds the item, the lower price and the pickup time.'],
  ['You reserve and pay', 'Your food is held for 10 minutes while you pay.'],
  ['You show your QR code and collect', 'Reach the shop before pickup ends. The baker scans the code and hands it over.'],
]

export function Landing() {
  const { state } = useAuth()
  const { data, error } = useApi<Deal[]>('/deals')
  return (
    <main>
      <HomeStory />

      {!error && data?.length !== 0 && (
        <section className="mx-auto max-w-7xl px-5 py-16 md:py-24">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h2 className="text-4xl sm:text-6xl">On the counter tonight</h2>
            <Link className="link text-lg" to="/deals" viewTransition>All deals</Link>
          </div>
          <ul className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {data ? data.slice(0, 3).map((deal) => <DealTile key={deal.id} deal={deal} km={null} />)
              : [0, 1, 2].map((i) => <DealTileSkeleton key={i} />)}
          </ul>
        </section>
      )}

      {state.status !== 'signedIn' && (
        <section className="mx-auto max-w-7xl px-5">
          <div className="grid items-center overflow-hidden rounded-[2rem] bg-[#f4efe9] md:grid-cols-2">
            <div className="px-6 py-12 sm:px-12 lg:py-20">
              <h2 className="text-4xl sm:text-5xl">Look around without signing up</h2>
              <p className="mb-7 mt-4 max-w-md text-lg">
                Get a private demo account in one click. The sample bakeries are invented and no money moves.
              </p>
              <TryDemo />
            </div>
            <img src="/samples/croissant.webp" alt="" width="1200" height="900" loading="lazy" className="size-full object-cover" />
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-5 py-20 md:py-28">
        <h2 className="text-4xl sm:text-6xl">How it works</h2>
        <ol className="mt-12 grid gap-x-10 gap-y-10 md:grid-cols-3">
          {steps.map(([title, text], i) => (
            <li key={title} className="border-t-2 border-plum pt-5">
              <span className="text-2xl font-semibold" aria-hidden="true">{i + 1}</span>
              <h3 className="mt-8 text-3xl">{title}</h3>
              <p className="mt-3 text-lg text-plum-soft">{text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-14 text-lg">
          Do you run a bakery? <Link className="link" to="/signup?role=owner" viewTransition>Sell what is left tonight</Link>
        </p>
      </section>
    </main>
  )
}
