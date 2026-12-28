import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { FoodPhoto } from '../../components/FoodPhoto'
import { Loading } from '../../components/Loading'
import { VegMark } from '../../components/VegMark'
import { api, useApi } from '../../lib/api'
import { dateAndTime, mapLink, pickupTime, rupees, type Order } from '../../lib/shop'
import { STATUS } from './Orders'

/** Counts down from the server's number, so a wrong clock on the phone does not matter. */
function Countdown({ seconds, onEnd }: { seconds: number; onEnd: () => void }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const end = performance.now() + seconds * 1000
    const timer = setInterval(() => {
      const now = Math.max(0, Math.ceil((end - performance.now()) / 1000))
      setLeft(now)
      if (now === 0) {
        clearInterval(timer)
        onEnd()
      }
    }, 500)
    return () => clearInterval(timer)
  }, [seconds, onEnd])
  return (
    <span role="timer" className="font-display text-4xl font-bold tabular-nums">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  )
}

export function OrderPage() {
  const { id } = useParams()
  const { data: order, error, reload, setData } = useApi<Order>(`/orders/${encodeURIComponent(id!)}`)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  if (!order) return <Loading error={error} retry={reload} />

  async function cancel() {
    setBusy(true)
    setProblem('')
    try {
      setData(await api<Order>(`/orders/${order!.id}/cancel`, 'POST'))
    } catch (e) {
      setProblem((e as Error).message)
      reload()
    }
    setBusy(false)
  }

  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <Link className="font-semibold underline" to="/orders">My orders</Link>
      <h1 className="mt-4 text-4xl">{STATUS[order.status]}</h1>

      {order.status === 'reserved' && (
        <section className="mt-5 rounded-lg bg-sticker px-5 py-5">
          <Countdown key={order.seconds_left} seconds={order.seconds_left} onEnd={reload} />
          <p>left to pay {rupees(order.total_paise)}. After that, the food goes back on sale.</p>
          <p className="mt-2 text-base">Online payment is not connected yet.</p>
          <button className="mt-3 min-h-11 font-semibold underline disabled:opacity-60" disabled={busy} onClick={cancel}>
            {busy ? 'Cancelling…' : 'Cancel order'}
          </button>
        </section>
      )}
      {(order.status === 'expired' || order.status === 'cancelled') && (
        <p className="mt-4">You were not charged. <Link className="font-semibold underline" to="/deals">See tonight's deals</Link></p>
      )}
      {problem && <p role="alert" className="mt-3 font-semibold text-alarm">{problem}</p>}

      <section className="mt-8 grid grid-cols-[6rem_1fr] gap-5 border-t-2 border-box pt-6 sm:grid-cols-[9rem_1fr]">
        <FoodPhoto url={order.image_url} className="aspect-square w-full rounded-lg" />
        <div className="min-w-0">
          <h2 className="flex items-start gap-2 text-2xl"><VegMark veg={order.is_veg} /><span className="min-w-0 break-words">{order.title}</span></h2>
          <p>{order.quantity} × {rupees(order.unit_price_paise)} = <strong className="font-semibold">{rupees(order.total_paise)}</strong></p>
          <p className="mt-3"><span className="font-semibold">Pickup:</span> {pickupTime(order.pickup_start, order.pickup_end)}</p>
          <p><span className="font-semibold">Best before:</span> {dateAndTime(order.best_before)}</p>
          <p className="mt-3 font-semibold">{order.shop_name}</p>
          <p>{order.shop_address}</p>
          <a className="font-semibold underline" href={mapLink(order)} target="_blank" rel="noreferrer">Open in Google Maps</a>
        </div>
      </section>
    </main>
  )
}
