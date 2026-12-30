import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { loginLink } from '../../auth/guards'
import { FoodPhoto } from '../../components/FoodPhoto'
import { Loading } from '../../components/Loading'
import { PriceEvening } from '../../components/PriceEvening'
import { PriceTag } from '../../components/PriceTag'
import { Rating } from '../../components/Rating'
import { VegMark } from '../../components/VegMark'
import { api, useApi } from '../../lib/api'
import { dateAndTime, mapLink, nextDrop, pickupTime, rupees, type Deal, type Order } from '../../lib/shop'

function Reserve({ deal, refresh }: { deal: Deal; refresh: () => void }) {
  const { state } = useAuth()
  const navigate = useNavigate()
  const [wanted, setWanted] = useState(1)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const most = Math.min(10, deal.quantity_left)
  const quantity = Math.min(wanted, most) // stock may have dropped since they chose

  if (state.status === 'signedOut') {
    return <Link className="btn btn-main" to={loginLink(`/deals/${deal.id}`)}>Log in to reserve</Link>
  }
  if (state.status === 'signedIn' && state.profile.role !== 'customer') {
    return <p>To order food, log in with a customer account.</p>
  }

  async function reserve() {
    setBusy(true)
    setError('')
    try {
      const order = await api<Order>('/orders', 'POST', { listing_id: deal.id, quantity })
      navigate(`/orders/${order.id}`, { viewTransition: true })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
      refresh()
    }
  }

  const step = 'grid size-12 place-items-center rounded-full text-2xl shadow-[inset_0_0_0_1.5px_var(--color-plum)] transition-colors hover:bg-mist disabled:opacity-30'
  return (
    <div>
      <div className="flex items-center gap-4" role="group" aria-label="Quantity">
        <button className={step} aria-label="One fewer" disabled={quantity <= 1} onClick={() => setWanted(quantity - 1)}>−</button>
        <output className="min-w-6 text-center text-2xl font-semibold" aria-live="polite">{quantity}</output>
        <button className={step} aria-label="One more" disabled={quantity >= most} onClick={() => setWanted(quantity + 1)}>+</button>
        <span className="text-plum-soft">{deal.quantity_left} left</span>
      </div>
      <button className="btn btn-main mt-6 min-h-14 w-full text-lg" disabled={busy || state.status !== 'signedIn'} onClick={reserve}>
        {busy ? 'Reserving…' : `Reserve for ${rupees(quantity * deal.sale_price_paise)}`}
      </button>
      <p className="mt-2 text-base text-plum-soft">We hold it at this price for 10 minutes while you pay.</p>
      {error && <p role="alert" className="mt-2 font-semibold text-alarm">{error}</p>}
    </div>
  )
}

export function DealPage() {
  const { id } = useParams()
  const { data, error, reload } = useApi<Deal>(`/deals/${encodeURIComponent(id!)}`)
  // The list already knows this deal, so show it at once and refresh it quietly.
  const known = (useLocation().state as { deal?: Deal } | null)?.deal
  const deal = data ?? (known?.id === id && !error ? known : undefined)
  // Fetch the new price just after it falls.
  const dropsAt = nextDrop(deal?.price_steps ?? null)?.at
  useEffect(() => {
    if (!dropsAt) return
    const wait = dropsAt - Date.now() + 1000
    if (wait > 24 * 60 * 60_000) return
    const timer = setTimeout(reload, wait)
    return () => clearTimeout(timer)
  }, [dropsAt, reload])
  if (!deal) return <Loading error={error} retry={reload} />

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-6 md:py-10">
      <Link className="link" to="/deals" viewTransition>All deals</Link>
      <div className="mt-5 grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-14">
        <div className="self-start overflow-hidden rounded-3xl [view-transition-name:food-photo]">
          <FoodPhoto url={deal.image_url} className="aspect-[4/3] w-full" />
        </div>
        <div className="lg:py-6">
          <h1 className="flex items-start gap-3 text-5xl sm:text-6xl"><VegMark veg={deal.is_veg} /><span className="min-w-0 break-words">{deal.title}</span></h1>
          <div className="mt-6"><PriceTag large sale={deal.sale_price_paise} original={deal.original_price_paise} /></div>
          {deal.price_steps && deal.available && <PriceEvening steps={deal.price_steps} end={deal.pickup_end} />}
          {deal.description && <p className="mt-6 whitespace-pre-line break-words text-lg">{deal.description}</p>}
          <dl className="mt-7 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 border-y border-line py-6">
            <dt className="font-semibold">Pickup</dt>
            <dd>{pickupTime(deal.pickup_start, deal.pickup_end)}</dd>
            <dt className="font-semibold">Best before</dt>
            <dd className="first-letter:uppercase">{dateAndTime(deal.best_before)}</dd>
            <dt className="font-semibold">Bakery</dt>
            <dd>
              <Link className="link" to={`/bakeries/${deal.shop_id}`} viewTransition>{deal.shop_name}</Link> <Rating rating={deal.rating} count={deal.rating_count} /><br />{deal.shop_address}<br />
              {deal.is_sample
                ? <span className="text-plum-soft">An invented bakery, for trying DayEnd.</span>
                : <a className="link" href={mapLink(deal)} target="_blank" rel="noreferrer">Open in Google Maps</a>}
            </dd>
          </dl>
          <div className="mt-7">
            {deal.available ? <Reserve deal={deal} refresh={reload} /> : (
              <p className="rounded-2xl bg-mist px-6 py-5 font-semibold">This deal is over. <Link className="underline" to="/deals">See other deals</Link></p>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
