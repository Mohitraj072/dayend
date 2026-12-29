import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { BakeryCounter } from '../components/BakeryCounter'
import { TryDemo } from '../components/TryDemo'

const steps = [
  ['The bakery lists what is left', 'Near closing time, it adds the item, the lower price and the pickup time.'],
  ['You reserve and pay', 'Your food is held for 10 minutes while you pay.'],
  ['You show your QR code and collect', 'Reach the shop before pickup ends. The baker scans the code and hands it over.'],
]

export function Landing() {
  const { state } = useAuth()
  return (
    <main>
      <section className="bg-box">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-12 md:grid-cols-[1.05fr_1fr] md:py-20">
          <div>
            <h1 className="text-5xl sm:text-6xl lg:text-7xl">Good food, before the shutter comes down</h1>
            <p className="mt-5 max-w-md text-xl">
              Bakeries sell what is left at the end of the day for less. You pick it up, and it does not go in the bin.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link className="btn btn-main" to="/deals">See tonight's deals</Link>
              <Link className="btn btn-plain" to="/signup?role=owner">I run a bakery</Link>
            </div>
          </div>
          <BakeryCounter />
        </div>
      </section>

      {state.status !== 'signedIn' && (
        <section className="bg-sticker">
          <div className="mx-auto grid max-w-6xl gap-5 px-5 py-9 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <h2 className="text-3xl">Look around without signing up</h2>
              <p className="mt-1 max-w-xl">
                Get a private demo account in one click. The sample bakeries are invented and no money moves.
              </p>
            </div>
            <TryDemo />
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-5 py-16 md:py-20">
        <h2 className="text-4xl">How it works</h2>
        <ol className="mt-8 divide-y-2 divide-box border-y-2 border-box">
          {steps.map(([title, text], i) => (
            <li key={title} className="grid gap-x-6 py-5 sm:grid-cols-[3rem_1fr_1.3fr] sm:items-baseline">
              <span className="font-display text-3xl font-bold" aria-hidden="true">{i + 1}</span>
              <h3 className="text-2xl">{title}</h3>
              <p className="text-plum-soft">{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  )
}
