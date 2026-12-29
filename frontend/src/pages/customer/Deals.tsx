import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FoodPhoto } from '../../components/FoodPhoto'
import { Loading } from '../../components/Loading'
import { PriceTag } from '../../components/PriceTag'
import { VegMark } from '../../components/VegMark'
import { useApi } from '../../lib/api'
import { distanceKm, pickupTime, type Deal, type Point } from '../../lib/shop'

function howFar(deal: Deal, me: Point | null) {
  if (!me || deal.latitude === null || deal.longitude === null) return null
  return distanceKm(me, { latitude: deal.latitude, longitude: deal.longitude })
}

function DealTile({ deal, km }: { deal: Deal; km: number | null }) {
  return (
    <li>
      <Link to={`/deals/${deal.id}`} className="group block">
        <div className="relative">
          <FoodPhoto url={deal.image_url} className="aspect-[4/3] w-full rounded-lg" />
          {deal.is_sample && <span className="absolute left-3 top-3 rounded bg-white px-2 text-base font-semibold">Sample</span>}
        </div>
        <h2 className="mt-3 flex items-start gap-2 text-2xl">
          <VegMark veg={deal.is_veg} />
          <span className="min-w-0 break-words group-hover:underline">{deal.title}</span>
        </h2>
        <div className="mt-1"><PriceTag sale={deal.sale_price_paise} original={deal.original_price_paise} /></div>
        <p className="mt-2 font-semibold">
          {deal.shop_name}{km !== null && `, ${km < 1 ? 'under 1' : km.toFixed(1)} km away`}
        </p>
        <p className="text-base text-plum-soft">Pickup: {pickupTime(deal.pickup_start, deal.pickup_end)}</p>
        {deal.quantity_left <= 3 && <p className="text-base font-semibold text-alarm">Only {deal.quantity_left} left</p>}
      </Link>
    </li>
  )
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

  if (data === undefined) return <Loading error={error} retry={reload} />

  const shown = data
    .filter((deal) => (!vegOnly || deal.is_veg) && (!maxPrice || deal.sale_price_paise <= Number(maxPrice) * 100))
    .map((deal) => ({ deal, km: howFar(deal, me) }))
  // The server already sends the deals that end soonest first.
  if (me) shown.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || 0)

  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="text-4xl sm:text-5xl">Tonight's deals</h1>

      {data.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="flex min-h-11 items-center gap-2 font-semibold">
            <input type="checkbox" className="size-5 accent-plum" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />
            Veg only
          </label>
          <label className="flex items-center gap-2 font-semibold">
            Price
            <select className="min-h-11 rounded-lg border-2 border-plum/60 bg-white px-2" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}>
              <option value="">Any</option>
              <option value="50">Up to ₹50</option>
              <option value="100">Up to ₹100</option>
              <option value="250">Up to ₹250</option>
            </select>
          </label>
          {me ? (
            <p>Nearest first</p>
          ) : (
            <button className="min-h-11 font-semibold underline" onClick={findMe} disabled={locating}>
              {locating ? 'Finding you…' : 'Show nearest first'}
            </button>
          )}
        </div>
      )}
      {locationError && <p role="alert" className="mt-2 font-semibold text-alarm">{locationError}</p>}

      {shown.some(({ deal }) => deal.is_sample) && (
        <p className="mt-5 max-w-2xl">
          Food marked Sample comes from invented bakeries, so you can try DayEnd at any time. Please don't travel to collect it.
        </p>
      )}

      {shown.length > 0 ? (
        <ul className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ deal, km }) => <DealTile key={deal.id} deal={deal} km={km} />)}
        </ul>
      ) : (
        <section className="mt-8 rounded-lg bg-box-light px-6 py-10">
          <h2 className="text-2xl">{data.length ? 'No deals match' : 'No deals right now'}</h2>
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
