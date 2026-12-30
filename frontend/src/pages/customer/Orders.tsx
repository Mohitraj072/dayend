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
    <main className="mx-auto w-full max-w-4xl px-5 py-10 md:py-14">
      <h1 className="text-5xl sm:text-7xl">My orders</h1>
      {data.length === 0 ? (
        <section className="mt-10 rounded-3xl bg-mist px-8 py-14">
          <h2 className="text-2xl">No orders yet</h2>
          <p className="mt-2">Reserve something and it will show up here.</p>
          <Link className="btn btn-main mt-5" to="/deals">See tonight's deals</Link>
        </section>
      ) : (
        <ul className="mt-8 divide-y divide-line border-y border-line">
          {data.map((order) => (
            <li key={order.id}>
              <Link to={`/orders/${order.id}`} viewTransition className="group grid grid-cols-[6.5rem_1fr] items-center gap-5 py-6">
                <FoodPhoto url={order.image_url} className="aspect-square w-full rounded-2xl" />
                <div className="min-w-0">
                  <h2 className="break-words text-2xl group-hover:underline">{order.quantity} × {order.title}</h2>
                  <p className="font-semibold">{STATUS[order.status]}{order.status === 'collected' && (order.my_stars ? `. You gave ${order.my_stars} out of 5` : '. Tell us how it was')}</p>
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
