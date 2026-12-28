import { Link } from 'react-router'
import { FoodPhoto } from '../../components/FoodPhoto'
import { Loading } from '../../components/Loading'
import { useApi } from '../../lib/api'
import { pickupTime, rupees, type Order } from '../../lib/shop'

export const STATUS: Record<Order['status'], string> = {
  reserved: 'Waiting for payment',
  paid: 'Ready to collect',
  collected: 'Collected',
  expired: 'Expired, not paid in time',
  cancelled: 'Cancelled',
}

export function Orders() {
  const { data, error, reload } = useApi<Order[]>('/orders')
  if (data === undefined) return <Loading error={error} retry={reload} />
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="text-4xl sm:text-5xl">My orders</h1>
      {data.length === 0 ? (
        <section className="mt-8 rounded-lg bg-box-light px-6 py-10">
          <h2 className="text-2xl">No orders yet</h2>
          <p className="mt-2">Reserve something and it will show up here.</p>
          <Link className="btn btn-main mt-5" to="/deals">See tonight's deals</Link>
        </section>
      ) : (
        <ul className="mt-6 divide-y-2 divide-box border-y-2 border-box">
          {data.map((order) => (
            <li key={order.id}>
              <Link to={`/orders/${order.id}`} className="group grid grid-cols-[5.5rem_1fr] items-center gap-4 py-5">
                <FoodPhoto url={order.image_url} className="aspect-square w-full rounded-lg" />
                <div className="min-w-0">
                  <h2 className="break-words text-2xl group-hover:underline">{order.quantity} × {order.title}</h2>
                  <p className="font-semibold">{STATUS[order.status]}</p>
                  <p className="text-base text-plum-soft">{order.shop_name}, {rupees(order.total_paise)}</p>
                  <p className="text-base text-plum-soft">Pickup: {pickupTime(order.pickup_start, order.pickup_end)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
