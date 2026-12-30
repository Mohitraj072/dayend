import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { BakeryPanel } from '../../components/BakeryPanel'
import { DealTile, DealTileSkeleton } from '../../components/DealTile'
import { useFavourites } from '../../components/FavouriteButton'
import { Loading, Waking } from '../../components/Loading'
import { useApi } from '../../lib/api'
import { bakeriesOf, distanceKm, type Deal, type Point } from '../../lib/shop'

// The map engine is large, so it loads only when someone opens the map.
const BakeryMap = lazy(() => import('../../components/BakeryMap'))

const chip = 'flex min-h-11 cursor-pointer items-center rounded-full px-5 font-semibold shadow-[inset_0_0_0_1.5px_var(--color-line)] transition-colors has-checked:bg-plum has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-plum'

function howFar(deal: Deal, me: Point | null) {
  if (!me || deal.latitude === null || deal.longitude === null) return null
  return distanceKm(me, { latitude: deal.latitude, longitude: deal.longitude })
}

export function Deals() {
  const { data, error, reload } = useApi<Deal[]>('/deals')
  const [params, setParams] = useSearchParams()
  const onMap = params.get('view') === 'map' // in the address, so Back and sharing work
  const [chosen, setChosen] = useState<string>()
  const { favourites, isCustomer } = useFavourites()
  const [favouritesOnly, setFavouritesOnly] = useState(false)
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

  const saved = (deal: Deal) => favourites?.some((one) => one.id === deal.shop_id) ?? false
  const quiet = favourites?.filter((one) => !data.some((deal) => deal.shop_id === one.id)) ?? []
  const shown = data
    .filter((deal) => !favouritesOnly || !isCustomer || saved(deal))
    .filter((deal) => (!vegOnly || deal.is_veg) && (!maxPrice || deal.sale_price_paise <= Number(maxPrice) * 100))
    .map((deal) => ({ deal, km: howFar(deal, me) }))
  // The server already sends the deals that end soonest first.
  if (me) shown.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || 0)

  const bakeries = bakeriesOf(shown)
  const bakery = bakeries.find((one) => one.id === chosen) ?? bakeries[0]
  const unplaced = shown.filter(({ deal }) => deal.latitude === null).length

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-10 md:py-14">
      <h1 className="text-5xl sm:text-7xl">Tonight's deals</h1>

      {data.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <div className="flex rounded-full bg-mist p-1 font-semibold" role="group" aria-label="Show deals as">
            {[false, true].map((map) => (
              <button key={String(map)} aria-pressed={onMap === map} onClick={() => setParams(map ? { view: 'map' } : {}, { preventScrollReset: true })}
                className="min-h-10 rounded-full px-5 transition-colors aria-pressed:bg-plum aria-pressed:text-white">
                {map ? 'Map' : 'List'}
              </button>
            ))}
          </div>
          <label className={chip}>
            <input type="checkbox" className="sr-only" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />
            Veg only
          </label>
          {isCustomer && (
            <label className={chip}>
              <input type="checkbox" className="sr-only" checked={favouritesOnly} onChange={(e) => setFavouritesOnly(e.target.checked)} />
              Favourites
            </label>
          )}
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

      {favouritesOnly && isCustomer && quiet.length > 0 && (
        <p className="mt-5">
          Nothing on sale tonight at {quiet.map((one, i) => (
            <span key={one.id}>{i > 0 && ', '}<Link className="link" to={`/bakeries/${one.id}`} viewTransition>{one.name}</Link></span>
          ))}.
        </p>
      )}

      {onMap && bakery ? (
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.7fr_1fr]">
          <div className="h-[58svh] min-h-90 overflow-hidden rounded-3xl bg-mist lg:h-[70svh]">
            <Suspense fallback={<div className="skeleton h-full" role="status" aria-label="Loading the map" />}>
              <BakeryMap bakeries={bakeries} chosen={bakery.id} onChoose={setChosen} me={me} />
            </Suspense>
          </div>
          <div>
            <BakeryPanel bakery={bakery} />
            {unplaced > 0 && (
              <p className="mt-5 text-plum-soft">
                {unplaced === 1 ? '1 deal is' : `${unplaced} deals are`} not on the map, because the bakery has not added its location. See the list.
              </p>
            )}
          </div>
        </div>
      ) : onMap && shown.length > 0 ? (
        <p className="mt-10 rounded-3xl bg-mist px-8 py-14 text-xl">These bakeries have not added their location yet. Press List to see the deals.</p>
      ) : shown.length > 0 ? (
        <ul className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ deal, km }) => <DealTile key={deal.id} deal={deal} km={km} heading="h2" />)}
        </ul>
      ) : (
        <section className="mt-10 rounded-3xl bg-mist px-8 py-14">
          <h2 className="text-3xl">{favouritesOnly && favourites?.length === 0 ? 'No favourites yet' : data.length ? 'No deals match' : 'No deals right now'}</h2>
          <p className="mt-2">
            {favouritesOnly && favourites?.length === 0
              ? 'Open a bakery and press Add to favourites. Its food will show up here.'
              : data.length
              ? 'Change the filters to see more.'
              : 'Bakeries usually add food in the evening, close to closing time. Check again then.'}
          </p>
        </section>
      )}
    </main>
  )
}
