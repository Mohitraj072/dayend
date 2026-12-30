import { Link, useViewTransitionState } from 'react-router'
import { distance, nextDrop, pickupTime, type Deal } from '../lib/shop'
import { FoodPhoto } from './FoodPhoto'
import { PriceTag } from './PriceTag'
import { Rating } from './Rating'
import { VegMark } from './VegMark'

export function DealTile({ deal, km, heading: Heading = 'h3' }: { deal: Deal; km: number | null; heading?: 'h2' | 'h3' }) {
  const to = `/deals/${deal.id}`
  // While moving to the deal, this photo grows into the photo on the next page.
  const opening = useViewTransitionState(to)
  const next = nextDrop(deal.price_steps)
  return (
    <li>
      <Link to={to} state={{ deal }} viewTransition className="group block rounded-3xl">
        <div className="relative overflow-hidden rounded-3xl" style={{ viewTransitionName: opening ? 'food-photo' : undefined }}>
          <FoodPhoto url={deal.image_url} className="aspect-[4/3] w-full transition-transform duration-700 ease-soft group-hover:scale-[1.04]" />
          {deal.is_sample && <span className="absolute left-4 top-4 rounded-full bg-white/85 px-3 text-base">Sample</span>}
          {deal.quantity_left <= 3 && (
            <span className="absolute right-4 top-4 rounded-full bg-alarm px-3 text-base font-semibold text-white">Only {deal.quantity_left} left</span>
          )}
        </div>
        <div className="mt-4 flex items-start justify-between gap-4">
          <Heading className="flex min-w-0 items-start gap-2 text-2xl">
            <VegMark veg={deal.is_veg} />
            <span className="min-w-0 break-words">{deal.title}</span>
          </Heading>
          <PriceTag sale={deal.sale_price_paise} original={deal.original_price_paise} />
        </div>
        <p className="mt-1.5">{deal.shop_name}{km !== null && `, ${distance(km)}`} <Rating rating={deal.rating} count={deal.rating_count} /></p>
        {next && <p className="font-semibold">{next.text}</p>}
        <p className="text-plum-soft">Pickup: {pickupTime(deal.pickup_start, deal.pickup_end)}</p>
      </Link>
    </li>
  )
}

export function DealTileSkeleton() {
  return (
    <li aria-hidden="true">
      <div className="skeleton aspect-[4/3] w-full rounded-3xl" />
      <div className="skeleton mt-4 h-7 w-2/3 rounded-lg" />
      <div className="skeleton mt-2 h-5 w-1/2 rounded-lg" />
    </li>
  )
}
