import { Link } from 'react-router'
import { distance, mapLink, nextDrop, pickupTime, type Bakery } from '../lib/shop'
import { FoodPhoto } from './FoodPhoto'
import { PriceTag } from './PriceTag'
import { Rating } from './Rating'
import { VegMark } from './VegMark'

/** What the chosen bakery on the map is selling. */
export function BakeryPanel({ bakery }: { bakery: Bakery }) {
  return (
    <section aria-live="polite" aria-label={bakery.name}>
      <h2 className="text-3xl"><Link className="hover:underline" to={`/bakeries/${bakery.id}`} viewTransition>{bakery.name}</Link></h2>
      <p className="mt-1.5 text-plum-soft">
        {bakery.address}{bakery.km !== null && `, ${distance(bakery.km)}`} <Rating rating={bakery.rating} count={bakery.rating_count} />
      </p>
      {!bakery.is_sample && <a className="link" href={mapLink(bakery.deals[0])} target="_blank" rel="noreferrer">Get directions</a>}
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {bakery.deals.map((deal) => {
          const next = nextDrop(deal.price_steps)
          return (
            <li key={deal.id}>
              <Link to={`/deals/${deal.id}`} state={{ deal }} viewTransition className="grid grid-cols-[5.5rem_1fr] items-center gap-4 py-4 hover:bg-mist">
                <FoodPhoto url={deal.image_url} className="aspect-square w-full rounded-2xl" />
                <div className="min-w-0">
                  <h3 className="flex items-start gap-2 text-xl"><VegMark veg={deal.is_veg} /><span className="min-w-0 break-words">{deal.title}</span></h3>
                  <div className="mt-1.5"><PriceTag sale={deal.sale_price_paise} original={deal.original_price_paise} /></div>
                  <p className="mt-1 text-base text-plum-soft">
                    {next ? next.text : `Pickup: ${pickupTime(deal.pickup_start, deal.pickup_end)}`}
                  </p>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
