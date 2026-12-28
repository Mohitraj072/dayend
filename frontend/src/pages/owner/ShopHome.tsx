import { useState } from 'react'
import { Link } from 'react-router'
import { FoodPhoto } from '../../components/FoodPhoto'
import { Loading } from '../../components/Loading'
import { PriceTag } from '../../components/PriceTag'
import { VegMark } from '../../components/VegMark'
import { api, useApi } from '../../lib/api'
import { pickupTime, type Item, type Shop } from '../../lib/shop'
import { ShopForm } from './ShopForm'

const notices: Partial<Record<Shop['status'], [string, string]>> = {
  pending: ['Waiting for approval', 'You can add food now. Customers will see it once your bakery is approved.'],
  rejected: ['Not approved', 'Check your bakery details and save them again to ask for another review.'],
  suspended: ['Your bakery is suspended', 'Customers cannot see your food and you cannot add more.'],
}

function ItemRow({ item, onChange }: { item: Item; onChange: (item: Item) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ended = new Date(item.pickup_end) <= new Date()
  const ordered = item.quantity_total - item.quantity_left

  async function setActive(is_active: boolean) {
    setBusy(true)
    setError('')
    try {
      onChange(await api<Item>(`/shop/items/${item.id}/active`, 'PUT', { is_active }))
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  const state = ended
    ? `Pickup ended. ${ordered} of ${item.quantity_total} ordered`
    : !item.is_active
      ? 'Stopped. Customers cannot order this'
      : item.quantity_left === 0
        ? 'Sold out'
        : `${item.quantity_left} of ${item.quantity_total} left`

  return (
    <li className="grid grid-cols-[5.5rem_1fr] gap-x-4 gap-y-3 py-5 sm:grid-cols-[7rem_1fr_auto] sm:items-center">
      <FoodPhoto url={item.image_url} className="aspect-square w-full rounded-lg" />
      <div className="min-w-0">
        <h3 className="flex items-start gap-2 text-2xl"><VegMark veg={item.is_veg} /><span className="min-w-0 break-words">{item.title}</span></h3>
        <div className="mt-1"><PriceTag sale={item.sale_price_paise} original={item.original_price_paise} /></div>
        <p className="mt-1 font-semibold">{state}</p>
        <p className="text-base text-plum-soft">Pickup: {pickupTime(item.pickup_start, item.pickup_end)}</p>
        {error && <p role="alert" className="font-semibold text-alarm">{error}</p>}
      </div>
      <div className="col-span-2 flex flex-wrap gap-x-5 text-base font-semibold sm:col-span-1 sm:flex-col sm:items-end">
        {ended ? (
          <Link className="py-2 underline" to={`/shop/items/new?copy=${item.id}`}>List again</Link>
        ) : (
          <>
            <Link className="py-2 underline" to={`/shop/items/${item.id}`}>Edit</Link>
            <button className="py-2 underline disabled:opacity-60" disabled={busy} onClick={() => setActive(!item.is_active)}>
              {item.is_active ? 'Stop selling' : 'Sell again'}
            </button>
          </>
        )}
      </div>
    </li>
  )
}

export function ShopHome() {
  const shop = useApi<Shop | null>('/shop')
  const items = useApi<Item[]>(shop.data ? '/shop/items' : null)
  const [editing, setEditing] = useState(false)

  if (shop.data === undefined) return <Loading error={shop.error} retry={shop.reload} />
  if (shop.data === null || editing) {
    return (
      <ShopForm
        shop={shop.data}
        onSaved={(saved) => {
          shop.setData(saved)
          setEditing(false)
        }}
        onCancel={shop.data ? () => setEditing(false) : undefined}
      />
    )
  }
  if (items.data === undefined) return <Loading error={items.error} retry={items.reload} />

  const now = new Date()
  const current = items.data.filter((item) => new Date(item.pickup_end) > now)
  const past = items.data.filter((item) => new Date(item.pickup_end) <= now)
  const notice = notices[shop.data.status]
  const change = (next: Item) => items.setData((all) => all?.map((item) => (item.id === next.id ? next : item)))

  return (
    <main className="mx-auto max-w-4xl px-5 py-12">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <h1 className="text-4xl break-words sm:text-5xl">{shop.data.name}</h1>
          <button className="mt-2 text-base font-semibold underline" onClick={() => setEditing(true)}>Edit bakery details</button>
        </div>
        {shop.data.status !== 'suspended' && <Link className="btn btn-main" to="/shop/items/new">Add food</Link>}
      </div>

      {notice && (
        <section className="mt-7 rounded-lg bg-sticker px-5 py-4">
          <h2 className="text-2xl">{notice[0]}</h2>
          <p>{notice[1]}</p>
        </section>
      )}

      <section className="mt-10">
        <h2 className="text-3xl">Selling now</h2>
        {current.length === 0 ? (
          <p className="mt-3">Nothing listed. When you know what will be left tonight, press Add food.</p>
        ) : (
          <ul className="mt-3 divide-y-2 divide-box border-y-2 border-box">
            {current.map((item) => <ItemRow key={item.id} item={item} onChange={change} />)}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="mt-12">
          <h2 className="text-3xl">Earlier</h2>
          <ul className="mt-3 divide-y-2 divide-box border-y-2 border-box">
            {past.map((item) => <ItemRow key={item.id} item={item} onChange={change} />)}
          </ul>
        </section>
      )}
    </main>
  )
}
