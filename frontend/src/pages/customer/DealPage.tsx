import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { loginLink } from '../../auth/guards'
import { FoodPhoto } from '../../components/FoodPhoto'
import { Loading } from '../../components/Loading'
import { PriceTag } from '../../components/PriceTag'
import { VegMark } from '../../components/VegMark'
import { api, useApi } from '../../lib/api'
import { dateAndTime, mapLink, pickupTime, rupees, type Deal, type Order } from '../../lib/shop'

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
      navigate(`/orders/${order.id}`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
      refresh()
    }
  }

  const step = 'grid size-12 place-items-center rounded-lg border-2 border-plum text-2xl font-semibold disabled:opacity-30'
  return (
    <div>
      <div className="flex items-center gap-4" role="group" aria-label="Quantity">
        <button className={step} aria-label="One fewer" disabled={quantity <= 1} onClick={() => setWanted(quantity - 1)}>−</button>
        <output className="min-w-6 text-center text-2xl font-semibold" aria-live="polite">{quantity}</output>
        <button className={step} aria-label="One more" disabled={quantity >= most} onClick={() => setWanted(quantity + 1)}>+</button>
        <span className="text-plum-soft">{deal.quantity_left} left</span>
      </div>
      <button className="btn btn-main mt-5 w-full sm:w-auto" disabled={busy || state.status !== 'signedIn'} onClick={reserve}>
        {busy ? 'Reserving…' : `Reserve for ${rupees(quantity * deal.sale_price_paise)}`}
      </button>
      <p className="mt-2 text-base text-plum-soft">We hold it for 10 minutes while you pay.</p>
      {error && <p role="alert" className="mt-2 font-semibold text-alarm">{error}</p>}
    </div>
  )
}

export function DealPage() {
  const { id } = useParams()
  const { data: deal, error, reload } = useApi<Deal>(`/deals/${encodeURIComponent(id!)}`)
  if (!deal) return <Loading error={error} retry={reload} />

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <Link className="font-semibold underline" to="/deals">All deals</Link>
      <div className="mt-5 grid gap-8 md:grid-cols-2">
        <FoodPhoto url={deal.image_url} className="aspect-[4/3] w-full rounded-lg" />
        <div>
          <h1 className="flex items-start gap-3 text-4xl"><VegMark veg={deal.is_veg} /><span className="min-w-0 break-words">{deal.title}</span></h1>
          <div className="mt-3"><PriceTag sale={deal.sale_price_paise} original={deal.original_price_paise} /></div>
          {deal.description && <p className="mt-4 whitespace-pre-line break-words">{deal.description}</p>}
          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2">
            <dt className="font-semibold">Pickup</dt>
            <dd>{pickupTime(deal.pickup_start, deal.pickup_end)}</dd>
            <dt className="font-semibold">Best before</dt>
            <dd className="first-letter:uppercase">{dateAndTime(deal.best_before)}</dd>
            <dt className="font-semibold">Bakery</dt>
            <dd>
              {deal.shop_name}<br />{deal.shop_address}<br />
              {deal.is_sample
                ? <span className="text-plum-soft">An invented bakery, for trying DayEnd.</span>
                : <a className="font-semibold underline" href={mapLink(deal)} target="_blank" rel="noreferrer">Open in Google Maps</a>}
            </dd>
          </dl>
          <div className="mt-7">
            {deal.available ? <Reserve deal={deal} refresh={reload} /> : (
              <p className="rounded-lg bg-box-light px-5 py-4 font-semibold">This deal is over. <Link className="underline" to="/deals">See other deals</Link></p>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
