import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { FoodPhoto } from '../../components/FoodPhoto'
import { Loading } from '../../components/Loading'
import { VegMark } from '../../components/VegMark'
import { api, useApi } from '../../lib/api'
import { dateAndTime, mapLink, pickupTime, rupees, type Order } from '../../lib/shop'
import { STATUS } from './Orders'
import { PayButton } from './PayButton'
import { RateOrder } from './RateOrder'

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
    <div className="relative grid size-32 shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r="46" fill="none" stroke="var(--color-line)" strokeWidth="4" />
        <circle cx="50" cy="50" r="46" fill="none" stroke="var(--color-plum)" strokeWidth="4" strokeLinecap="round"
          pathLength={1} strokeDasharray={1} strokeDashoffset={1 - left / 600} className="transition-[stroke-dashoffset] duration-500 ease-linear" />
      </svg>
      <span role="timer" className="text-4xl font-semibold tabular-nums">
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
      </span>
    </div>
  )
}

export function OrderPage() {
  const { id } = useParams()
  const { data: order, error, reload, setData } = useApi<Order>(`/orders/${encodeURIComponent(id!)}`)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  // While the code is on screen, notice when the bakery scans it.
  const waiting = order?.status === 'paid'
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(reload, 5_000)
    return () => clearInterval(timer)
  }, [waiting, reload])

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

  async function playBaker() {
    setBusy(true)
    setProblem('')
    try {
      setData(await api<Order>(`/orders/${order!.id}/sample-pickup`, 'POST'))
    } catch (e) {
      setProblem((e as Error).message)
      reload()
    }
    setBusy(false)
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8 md:py-12">
      <Link className="link" to="/orders" viewTransition>My orders</Link>
      {order.status === 'collected' && (
        <svg viewBox="0 0 100 100" className="tick mt-8 size-24" aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="none" stroke="var(--color-leaf)" strokeWidth="6" pathLength={1} />
          <path d="M30 52l14 14 27-31" fill="none" stroke="var(--color-leaf)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
        </svg>
      )}
      <h1 className="mt-5 text-5xl sm:text-6xl">{STATUS[order.status]}</h1>

      {order.status === 'reserved' && (
        <section className="mt-8 flex flex-wrap items-center gap-8 rounded-3xl bg-mist p-6 sm:p-8">
          <Countdown key={order.seconds_left} seconds={order.seconds_left} onEnd={reload} />
          <div className="min-w-0 flex-1 basis-64">
          <p className="text-lg">Pay {rupees(order.total_paise)} before the time runs out. After that, the food goes back on sale.</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <PayButton
              order={order}
              onPaid={setData}
              onProblem={(message) => {
                setProblem(message)
                if (message) reload()
              }}
            />
            <button className="min-h-11 link disabled:opacity-60" disabled={busy} onClick={cancel}>
              {busy ? 'Cancelling…' : 'Cancel order'}
            </button>
          </div>
          </div>
        </section>
      )}
      {order.status === 'paid' && order.pickup_code && (
        <section className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-6 rounded-3xl bg-mist p-6 sm:p-8">
          <div className="rounded-2xl bg-white p-4">
            <QRCodeSVG value={order.pickup_code} size={200} fgColor="#2b0f23" title="Pickup QR code" />
          </div>
          <div className="min-w-0 flex-1 basis-56">
            <p>Show this at the bakery. If it does not scan, read out this code:</p>
            <p className="mt-2 text-5xl font-semibold uppercase tabular-nums">
              {order.pickup_code.slice(0, 4)} {order.pickup_code.slice(4, 8)}
            </p>
            <p className="mt-3 text-base">Share it only with the baker. Anyone who has it can collect your food.</p>
          </div>
        </section>
      )}
      {order.status === 'paid' && order.is_sample && (
        <section className="mt-4 rounded-3xl bg-note p-6 sm:p-8">
          <h2 className="text-2xl">Play the baker</h2>
          <p className="mt-1">This bakery is invented, so nobody is there to scan your code. Press the button to do it yourself.</p>
          <button className="btn btn-main mt-3" disabled={busy} onClick={playBaker}>{busy ? 'Scanning…' : 'Scan my code'}</button>
        </section>
      )}
      {order.status === 'collected' && <p className="mt-4">Enjoy it. You kept good food out of the bin.</p>}
      {order.status === 'collected' && <RateOrder order={order} onSaved={setData} />}
      {(order.status === 'expired' || order.status === 'cancelled') && (
        <p className="mt-4">{order.payment_status === 'refund_due'
          ? `Your payment arrived after the food went back on sale. ${rupees(order.total_paise)} is due back to you.`
          : order.payment_status === 'refunded' ? 'Your payment was refunded.' : 'You were not charged.'} <Link className="link" to="/deals">See tonight's deals</Link></p>
      )}
      {problem && <p role="alert" className="mt-3 font-semibold text-alarm">{problem}</p>}

      <section className="mt-8 grid grid-cols-[6rem_1fr] gap-5 border-t border-line pt-8 sm:grid-cols-[9rem_1fr]">
        <FoodPhoto url={order.image_url} className="aspect-square w-full rounded-2xl" />
        <div className="min-w-0">
          <h2 className="flex items-start gap-2 text-2xl"><VegMark veg={order.is_veg} /><span className="min-w-0 break-words">{order.title}</span></h2>
          <p>{order.quantity} × {rupees(order.unit_price_paise)} = <strong className="font-semibold">{rupees(order.total_paise)}</strong></p>
          <p className="mt-3"><span className="font-semibold">Pickup:</span> {pickupTime(order.pickup_start, order.pickup_end)}</p>
          <p><span className="font-semibold">Best before:</span> {dateAndTime(order.best_before)}</p>
          <p className="mt-3"><Link className="link" to={`/bakeries/${order.shop_id}`} viewTransition>{order.shop_name}</Link></p>
          <p>{order.shop_address}</p>
          {!order.is_sample && (
            <a className="link" href={mapLink(order)} target="_blank" rel="noreferrer">Open in Google Maps</a>
          )}
        </div>
      </section>
    </main>
  )
}
