import { useState } from 'react'
import { Loading } from '../components/Loading'
import { api, useApi } from '../lib/api'
import { dateAndTime, mapLink, rupees, type Shop } from '../lib/shop'

type AdminShop = Omit<Shop, 'kind'> & { created_at: string; owner_name: string }
type Refund = { order_id: string; total_paise: number; created_at: string; customer_name: string; title: string }
type Overview = {
  totals: { items_saved: number; orders: number; sales_paise: number; bakeries: number }
  shops: AdminShop[]
  refunds: Refund[]
  log: { id: number; action: string; created_at: string; subject: string; admin_name: string }[]
}

const LABEL: Record<Shop['status'], string> = {
  pending: 'Waiting for approval',
  approved: 'Approved',
  rejected: 'Not approved',
  suspended: 'Suspended',
}

function ShopDetails({ shop }: { shop: AdminShop }) {
  return (
    <div className="min-w-0">
      <h3 className="break-words text-2xl">{shop.name}</h3>
      <p className="break-words">{shop.address}</p>
      <p className="text-base text-plum-soft">
        FSSAI {shop.fssai_license}, owner {shop.owner_name || 'unnamed'}.{' '}
        <a className="underline" target="_blank" rel="noreferrer"
          href={mapLink({ shop_name: shop.name, shop_address: shop.address, latitude: shop.latitude, longitude: shop.longitude })}>
          See on map
        </a>
      </p>
    </div>
  )
}

export function AdminHome() {
  const { data, error, reload, setData } = useApi<Overview>('/admin')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  if (!data) return <Loading error={error} retry={reload} />

  async function run(path: string, method: string, body?: unknown) {
    setBusy(true)
    setProblem('')
    try {
      setData(await api<Overview>(path, method, body))
    } catch (e) {
      setProblem((e as Error).message)
      reload()
    }
    setBusy(false)
  }

  // Sends back the details on screen, so nothing is approved unseen.
  const decide = (shop: AdminShop, status: Shop['status']) =>
    run(`/admin/shops/${shop.id}/status`, 'PUT', {
      status, name: shop.name, address: shop.address, fssai_license: shop.fssai_license,
    })

  const pending = data.shops.filter((shop) => shop.status === 'pending')
  const others = data.shops.filter((shop) => shop.status !== 'pending')
  const totals = [
    [String(data.totals.items_saved), 'items saved from the bin'],
    [String(data.totals.orders), 'paid orders'],
    [rupees(data.totals.sales_paise), 'earned by bakeries'],
    [String(data.totals.bakeries), 'bakeries selling'],
  ]

  return (
    <main className="mx-auto max-w-4xl px-5 py-12">
      <h1 className="text-4xl sm:text-5xl">DayEnd so far</h1>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 rounded-lg bg-box px-6 py-6 sm:grid-cols-4">
        {totals.map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="text-base leading-snug">{label}</dt>
            <dd className="font-display text-4xl font-bold leading-tight">{value}</dd>
          </div>
        ))}
      </dl>
      {problem && <p role="alert" className="mt-5 font-semibold text-alarm">{problem}</p>}

      <section className="mt-12">
        <h2 className="text-3xl">Waiting for approval</h2>
        {pending.length === 0 ? <p className="mt-3">No bakeries are waiting.</p> : (
          <ul className="mt-3 divide-y-2 divide-box border-y-2 border-box">
            {pending.map((shop) => (
              <li key={shop.id} className="grid gap-4 py-5 sm:grid-cols-[1fr_auto] sm:items-center">
                <ShopDetails shop={shop} />
                <div className="flex flex-wrap gap-3">
                  <button className="btn btn-main" disabled={busy} onClick={() => decide(shop, 'approved')}>Approve</button>
                  <button className="btn btn-plain" disabled={busy} onClick={() => decide(shop, 'rejected')}>Reject</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.refunds.length > 0 && (
        <section className="mt-12">
          <h2 className="text-3xl">Refunds to send</h2>
          <p className="mt-1">These customers paid after their order had ended.</p>
          <ul className="mt-3 divide-y-2 divide-box border-y-2 border-box">
            {data.refunds.map((refund) => (
              <li key={refund.order_id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <p><span className="font-semibold">{refund.customer_name || 'Customer'}</span>, {refund.title}, ordered {dateAndTime(refund.created_at)}</p>
                <button className="btn btn-main" disabled={busy} onClick={() => run(`/admin/orders/${refund.order_id}/refund`, 'POST')}>
                  Refund {rupees(refund.total_paise)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {others.length > 0 && (
        <section className="mt-12">
          <h2 className="text-3xl">All bakeries</h2>
          <ul className="mt-3 divide-y-2 divide-box border-y-2 border-box">
            {others.map((shop) => (
              <li key={shop.id} className="grid gap-x-4 gap-y-1 py-5 sm:grid-cols-[1fr_auto] sm:items-center">
                <ShopDetails shop={shop} />
                <div className="flex items-center gap-5 sm:flex-col sm:items-end sm:gap-0">
                  <p className="font-semibold">{LABEL[shop.status]}</p>
                  {shop.status === 'approved' ? (
                    <button className="min-h-11 font-semibold text-alarm underline" disabled={busy}
                      onClick={() => confirm(`Suspend ${shop.name}? Customers will stop seeing its food.`) && decide(shop, 'suspended')}>
                      Suspend
                    </button>
                  ) : (
                    <button className="min-h-11 font-semibold underline" disabled={busy} onClick={() => decide(shop, 'approved')}>Approve</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.log.length > 0 && (
        <section className="mt-12">
          <h2 className="text-3xl">Recent decisions</h2>
          <ul className="mt-3 space-y-1">
            {data.log.map((entry) => (
              <li key={entry.id}>
                {entry.admin_name || 'Admin'} {entry.action} {entry.subject}
                <span className="text-plum-soft">, {dateAndTime(entry.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
