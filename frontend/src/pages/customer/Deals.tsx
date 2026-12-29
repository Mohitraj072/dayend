import { useEffect, useState } from 'react'
import { DealTile, DealTileSkeleton } from '../../components/DealTile'
import { Loading, Waking } from '../../components/Loading'
import { useApi } from '../../lib/api'
import { distanceKm, type Deal, type Point } from '../../lib/shop'

function howFar(deal: Deal, me: Point | null) {
  if (!me || deal.latitude === null || deal.longitude === null) return null
  return distanceKm(me, { latitude: deal.latitude, longitude: deal.longitude })
}

export function Deals() {
  const { data, error, reload } = useApi<Deal[]>('/deals')
  const [vegOnly, setVegOnly] = useState(false)
  const [maxPrice, setMaxPrice] = useState('')
  const [me, setMe] = useState<Point | null>(null)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')

  // Food sells quickly, so check again every 30 seconds.
  useEffect(() => {
    const timer = setInterval(reload, 30_000)
    return () => clearInterval(timer)
  }, [reload])

  // The location stays in this browser. It is never sent to our server.
  function findMe() {
    setLocationError('')
    if (!navigator.geolocation) return setLocationError('This browser cannot share a location.')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setMe({ latitude: coords.latitude, longitude: coords.longitude })
        setLocating(false)
      },
      () => {
        setLocationError('We could not get your location. Allow location for this site in your browser and try again.')
        setLocating(false)
      },
      { timeout: 15_000 },
    )
  }

  if (data === undefined && error) return <Loading error={error} retry={reload} />
  if (data === undefined) {
    return (
      <main className="mx-auto w-full max-w-7xl px-5 py-10 md:py-14">
        <h1 className="text-5xl sm:text-7xl">Tonight's deals</h1>
        <Waking />
        <ul className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => <DealTileSkeleton key={i} />)}
        </ul>
      </main>
    )
  }

  const shown = data
    .filter((deal) => (!vegOnly || deal.is_veg) && (!maxPrice || deal.sale_price_paise <= Number(maxPrice) * 100))
    .map((deal) => ({ deal, km: howFar(deal, me) }))
  // The server already sends the deals that end soonest first.
  if (me) shown.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || 0)

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-10 md:py-14">
      <h1 className="text-5xl sm:text-7xl">Tonight's deals</h1>

      {data.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-5 font-semibold shadow-[inset_0_0_0_1.5px_var(--color-line)] transition-colors has-checked:bg-plum has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-plum">
            <input type="checkbox" className="sr-only" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />
            Veg only
          </label>
          <label className="flex min-h-11 items-center gap-1 rounded-full pl-5 pr-3 font-semibold shadow-[inset_0_0_0_1.5px_var(--color-line)]">
            Price
            <select className="min-h-9 cursor-pointer rounded-full bg-transparent px-1 font-semibold" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}>
              <option value="">Any</option>
              <option value="50">Up to ₹50</option>
              <option value="100">Up to ₹100</option>
              <option value="250">Up to ₹250</option>
            </select>
          </label>
          {me ? (
            <p className="grid min-h-11 place-items-center rounded-full bg-plum px-5 font-semibold text-white">Nearest first</p>
          ) : (
            <button className="min-h-11 rounded-full px-5 font-semibold shadow-[inset_0_0_0_1.5px_var(--color-line)] hover:bg-mist" onClick={findMe} disabled={locating}>
              {locating ? 'Finding you…' : 'Show nearest first'}
            </button>
          )}
        </div>
      )}
      {locationError && <p role="alert" className="mt-2 font-semibold text-alarm">{locationError}</p>}

      {shown.some(({ deal }) => deal.is_sample) && (
        <p className="mt-5 max-w-2xl text-plum-soft">
          Food marked Sample comes from invented bakeries, so you can try DayEnd at any time. Please don't travel to collect it.
        </p>
      )}

      {shown.length > 0 ? (
        <ul className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ deal, km }) => <DealTile key={deal.id} deal={deal} km={km} heading="h2" />)}
        </ul>
      ) : (
        <section className="mt-10 rounded-3xl bg-mist px-8 py-14">
          <h2 className="text-3xl">{data.length ? 'No deals match' : 'No deals right now'}</h2>
          <p className="mt-2">
            {data.length
              ? 'Change the price or turn off Veg only to see more.'
              : 'Bakeries usually add food in the evening, close to closing time. Check again then.'}
          </p>
        </section>
      )}
    </main>
  )
}
