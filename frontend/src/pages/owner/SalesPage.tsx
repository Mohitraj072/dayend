import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { BarChart } from '../../components/BarChart'
import { FoodPhoto } from '../../components/FoodPhoto'
import { Loading } from '../../components/Loading'
import { useApi } from '../../lib/api'
import { earningBars, hourBars, hourName, type Sales } from '../../lib/sales'
import { rupees } from '../../lib/shop'

const PERIODS = [[7, '7 days'], [28, '4 weeks'], [91, '13 weeks']] as const
const whole = new Intl.NumberFormat('en-IN')
const money = (paise: number) => rupees(Math.round(paise / 100) * 100)
const share = (sold: number, listed: number) => Math.round((sold / listed) * 100)

/** "₹1,200 more than the 4 weeks before". Nothing when there is nothing to compare with. */
function change({ earned_paise: now, earned_before_paise: before }: Sales['totals'], period: string) {
  if (before === null) return null
  if (money(now) === money(before)) return `The same as the ${period} before`
  return `${money(Math.abs(now - before))} ${now > before ? 'more' : 'less'} than the ${period} before`
}

function Numbers({ sales, period }: { sales: Sales; period: string }) {
  const listed = sales.items.reduce((sum, item) => sum + item.listed, 0)
  const sold = sales.items.reduce((sum, item) => sum + item.sold, 0)
  const compared = change(sales.totals, period)
  const small = [
    [whole.format(sales.totals.items_saved), 'items collected, not thrown away'],
    [whole.format(sales.totals.orders), 'paid orders'],
    ...(listed ? [[`${share(sold, listed)}%`, 'of the food you listed was sold']] : []),
  ]
  return (
    <section className="mt-9 grid gap-x-12 gap-y-7 rounded-3xl bg-mist px-6 py-8 sm:px-9 lg:grid-cols-[1.1fr_1.6fr] lg:items-end" aria-label="Totals">
      <div>
        <p className="text-lg">You earned</p>
        <p className="mt-1 text-6xl font-semibold leading-none tracking-tight sm:text-7xl">{money(sales.totals.earned_paise)}</p>
        {compared && <p className="mt-3">{compared}</p>}
      </div>
      <dl className="grid gap-6 sm:grid-cols-3">
        {small.map(([number, label]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="leading-snug text-plum-soft">{label}</dt>
            <dd className="text-4xl font-semibold tracking-tight">{number}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** /shop/sales: what the bakery earned, when people buy, and what sells. */
export function SalesPage() {
  const { state } = useAuth()
  const [days, setDays] = useState<number>(28)
  const { data, error, reload } = useApi<Sales>(`/shop/sales?days=${days}`)
  // Keep the old numbers on screen while the next period loads.
  const [sales, setSales] = useState<Sales>()
  useEffect(() => {
    if (data) setSales(data)
  }, [data])
  if (!sales) return <Loading error={error} retry={reload} />

  const period = PERIODS.find(([n]) => n === sales.days)![1]
  const busiest = sales.hours.reduce((best, one) => (one.orders > best.orders ? one : best), { hour: 0, orders: 0 })
  const isDemo = state.status === 'signedIn' && state.profile.is_demo

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10 md:py-14">
      <h1 className="text-5xl sm:text-7xl">Sales</h1>
      <div className="mt-8 flex w-fit rounded-full bg-mist p-1 font-semibold" role="group" aria-label="Period">
        {PERIODS.map(([n, name]) => (
          <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}
            className="min-h-10 rounded-full px-5 transition-colors aria-pressed:bg-plum aria-pressed:text-white">{name}</button>
        ))}
      </div>
      {isDemo && (
        <p className="mt-5 max-w-2xl text-plum-soft">These sales are invented, so you can see how the page works.</p>
      )}
      {error && <p role="alert" className="mt-5 font-semibold text-alarm">{error}</p>}

      <div className={`transition-opacity ${data?.days === days ? '' : 'opacity-50'}`} aria-busy={data?.days !== days}>
        <Numbers sales={sales} period={period} />

        {sales.totals.orders === 0 ? (
          <section className="mt-10">
            <h2 className="text-3xl">No sales in the last {period}</h2>
            <p className="mt-2">Charts show up here after your first paid order.</p>
            <Link className="btn btn-main mt-5" to="/shop/items/new">Add food</Link>
          </section>
        ) : (
          <div className="mt-14 grid gap-14 lg:grid-cols-[1.6fr_1fr]">
            <section>
              <h2 className="text-3xl">Earnings</h2>
              <div className="mt-3">
                <BarChart key={sales.days} bars={earningBars(sales.daily)} axis={(n) => `₹${whole.format(n)}`}
                  summary={sales.days > 31 ? 'Each bar is one week.' : 'Each bar is one day.'} head={['When', 'Earned']} />
              </div>
            </section>
            <section>
              <h2 className="text-3xl">When people order</h2>
              <div className="mt-3">
                <BarChart key={sales.days} bars={hourBars(sales.hours)} axis={(n) => whole.format(n)}
                  summary={`Busiest from ${hourName(busiest.hour)} to ${hourName(busiest.hour + 1)}.`} head={['Time', 'Orders']} />
              </div>
            </section>
          </div>
        )}

        {sales.items.length > 0 && (
          <section className="mt-16">
            <h2 className="text-3xl">What sells</h2>
            <p className="mt-2 text-plum-soft">Food whose pickup time has ended.</p>
            <ul className="mt-5 divide-y divide-line border-y border-line">
              {sales.items.map((item) => {
                const left = item.listed - item.sold
                return (
                  <li key={item.title} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-x-5 gap-y-2 py-5 sm:grid-cols-[5rem_1fr_16rem_6rem]">
                    <FoodPhoto url={item.image_url} className="aspect-square w-full rounded-2xl" />
                    <h3 className="min-w-0 break-words text-2xl">{item.title}</h3>
                    <div className="col-span-3 sm:col-span-1 sm:col-start-3 sm:row-start-1">
                      <div className="h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                        <div className="h-full rounded-full bg-plum" style={{ width: `${share(item.sold, item.listed)}%` }} />
                      </div>
                      <p className="mt-1.5 text-base">{item.sold} of {item.listed} sold{left > 0 && `, ${left} left over`}</p>
                    </div>
                    <p className="col-start-3 row-start-1 text-right text-xl font-semibold tabular-nums sm:col-start-4">{money(item.earned_paise)}</p>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
    </main>
  )
}
