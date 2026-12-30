import { Link, useParams } from 'react-router'
import { DealTile } from '../../components/DealTile'
import { FavouriteButton } from '../../components/FavouriteButton'
import { Loading } from '../../components/Loading'
import { useApi } from '../../lib/api'
import { mapLink, TAGS, type BakeryDetails } from '../../lib/shop'

/** A bakery's own page: its rating, what customers liked, and what is on sale. */
export function BakeryPage() {
  const { id } = useParams()
  const { data: bakery, error, reload } = useApi<BakeryDetails>(`/bakeries/${encodeURIComponent(id!)}`)
  if (!bakery) return <Loading error={error} retry={reload} />

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-6 md:py-10">
      <Link className="link" to="/deals" viewTransition>All deals</Link>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="break-words text-5xl sm:text-7xl">{bakery.name}</h1>
          <p className="mt-4 text-lg">{bakery.address}</p>
          {bakery.is_sample
            ? <p className="text-plum-soft">An invented bakery, for trying DayEnd.</p>
            : <a className="link" href={mapLink({ ...bakery, shop_name: bakery.name, shop_address: bakery.address })} target="_blank" rel="noreferrer">Open in Google Maps</a>}
        </div>
        <FavouriteButton shopId={bakery.id} />
      </div>

      <section className="mt-9 flex flex-wrap items-center gap-x-10 gap-y-5 rounded-3xl bg-mist px-6 py-6 sm:px-8" aria-label="Ratings">
        {bakery.rating === null ? (
          <p className="text-lg">No ratings yet. Customers can rate a bakery after they collect their food.</p>
        ) : (
          <>
            <p>
              <strong className="text-6xl font-semibold tabular-nums">{bakery.rating.toFixed(1)}</strong> <span className="text-xl">out of 5</span>
              <br />from {bakery.rating_count} {bakery.rating_count === 1 ? 'collected order' : 'collected orders'}
            </p>
            {bakery.tags.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {bakery.tags.map(({ tag, count }) => (
                  <li key={tag} className="rounded-full bg-white px-5 py-2 font-semibold">{TAGS[tag]} <span className="font-normal text-plum-soft">{count}</span></li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-4xl">On sale now</h2>
        {bakery.deals.length === 0 ? (
          <p className="mt-3">Nothing right now. Bakeries usually add food in the evening, close to closing time.</p>
        ) : (
          <ul className="mt-7 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {bakery.deals.map((deal) => <DealTile key={deal.id} deal={deal} km={null} />)}
          </ul>
        )}
      </section>
    </main>
  )
}
