import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { FoodPhoto } from '../../components/FoodPhoto'
import { Loading } from '../../components/Loading'
import { useApi } from '../../lib/api'
import { dayName, roundTop, type Forecast } from '../../lib/sales'

/** Real leftovers as bars, and what we would have predicted as dots, for the last evenings. */
function PastEvenings({ evenings }: { evenings: Extract<Forecast, { ready: true }>['evenings'] }) {
  const top = roundTop(Math.max(...evenings.flatMap((one) => [one.actual, one.guess])))
  return (
    <div>
      <ul className="flex flex-wrap gap-x-7 text-base" aria-hidden="true">
        <li className="flex items-center gap-2"><span className="size-4 rounded-sm bg-plum/25" />Really left over</li>
        <li className="flex items-center gap-2"><span className="size-3 rounded-full bg-plum" />Our prediction</li>
      </ul>
      <div className="mt-5 grid grid-cols-[auto_1fr] gap-x-3" aria-hidden="true">
        <div className="relative h-52 w-8 text-right text-base text-plum-soft tabular-nums">
          {[1, 0.5, 0].map((part) => (
            <span key={part} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${(1 - part) * 100}%` }}>
              {Number.isInteger(top * part) ? top * part : ''}
            </span>
          ))}
        </div>
        <div className="relative h-52">
          {[0, 50, 100].map((y) => <div key={y} className="absolute inset-x-0 border-t border-line" style={{ top: `${y}%` }} />)}
          <div className="absolute inset-0 flex">
            {evenings.map((one) => (
              <div key={one.day} className="relative flex h-full flex-1 items-end justify-center px-px sm:px-0.5" title={`${dayName(one.day)}: ${one.actual} left over, we predicted ${one.guess}`}>
                <div className="w-full max-w-8 rounded-t bg-plum/25" style={{ height: `${(one.actual / top) * 100}%` }} />
                <span className="absolute left-1/2 size-3 -translate-x-1/2 translate-y-1/2 rounded-full bg-plum ring-2 ring-white" style={{ bottom: `${(one.guess / top) * 100}%` }} />
              </div>
            ))}
          </div>
        </div>
        <div />
        <div className="mt-3 flex justify-between text-base text-plum-soft">
          <span>{dayName(evenings[0].day)}</span><span>{dayName(evenings[evenings.length - 1].day)}</span>
        </div>
      </div>
      <details className="mt-4">
        <summary className="link w-fit cursor-pointer">Show as a table</summary>
        <div className="mt-3 max-h-80 overflow-y-auto rounded-2xl border border-line">
          <table className="w-full text-left text-base">
            <thead><tr className="border-b border-line">{['Evening', 'Left over', 'Predicted'].map((name) => <th key={name} scope="col" className="px-4 py-2 font-semibold">{name}</th>)}</tr></thead>
            <tbody>
              {evenings.map((one) => (
                <tr key={one.day} className="border-b border-line last:border-0">
                  <th scope="row" className="px-4 py-2 font-normal">{dayName(one.day)}</th><td className="px-4 py-2">{one.actual}</td><td className="px-4 py-2">{one.guess}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

/** /shop/forecast: how much will probably be left over on the next evening. */
export function ForecastPage() {
  const { state } = useAuth()
  const { data, error, reload } = useApi<Forecast>('/shop/sales/forecast')
  if (!data) return <Loading error={error} retry={reload} />

  if (!data.ready) {
    return (
      <main className="mx-auto w-full max-w-3xl px-5 py-10 md:py-14">
        <h1 className="text-5xl sm:text-6xl">Leftovers forecast</h1>
        <p className="mt-6 text-lg">
          After {data.evenings_needed} evenings on DayEnd, this page predicts how much you will have left over. You have {data.evenings_so_far} so far.
        </p>
        <div className="mt-5 h-3 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Evenings listed" aria-valuemin={0}
          aria-valuemax={data.evenings_needed} aria-valuenow={Math.min(data.evenings_so_far, data.evenings_needed)}>
          <div className="h-full rounded-full bg-plum" style={{ width: `${Math.min(100, (data.evenings_so_far / data.evenings_needed) * 100)}%` }} />
        </div>
        <Link className="btn btn-main mt-8" to="/shop/items/new">Add food</Link>
      </main>
    )
  }

  const isDemo = state.status === 'signedIn' && state.profile.is_demo
  const better = data.error < data.error_last_week
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10 md:py-14">
      <h1 className="text-5xl sm:text-7xl">{data.is_today ? 'Tonight' : 'Tomorrow'}'s leftovers</h1>
      <p className="mt-4 max-w-2xl text-lg">
        Our best guess for {dayName(data.day)}, learned from your earlier evenings. Use it to bake a little less, or to plan what you list.
      </p>
      {isDemo && <p className="mt-2 max-w-2xl text-plum-soft">This demo learned from invented sales.</p>}

      {data.items.length === 0 ? (
        <p className="mt-9 rounded-3xl bg-mist px-6 py-8">No item has enough recent evenings yet. Each one needs 14.</p>
      ) : (
        <ul className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((item) => (
            <li key={item.item} className="flex flex-col rounded-3xl bg-mist p-6">
              <div className="flex items-center gap-4">
                <FoodPhoto url={item.image_url} className="size-16 shrink-0 rounded-2xl" />
                <h2 className="min-w-0 break-words text-2xl">{item.title}</h2>
              </div>
              <p className="mt-6 text-7xl font-semibold leading-none tracking-tight">{item.expected}</p>
              <p className="mt-2 mb-6 text-plum-soft">{item.low === item.high ? 'It is nearly always this number' : `Usually between ${item.low} and ${item.high}`}</p>
              <Link className="btn btn-plain mt-auto" to={`/shop/items/new?copy=${item.latest_id}${item.expected > 0 ? `&quantity=${item.expected}` : ''}`}>
                List this food
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-16 grid gap-10 lg:grid-cols-[1fr_1.5fr]">
        <div>
          <h2 className="text-3xl">How good is it?</h2>
          <p className="mt-4">
            We went back over your last {data.evenings.length} evenings and predicted each one using only the days before it.
          </p>
          <p className="mt-4">
            For each item, the prediction was off by <strong className="font-semibold">{data.error}</strong> on average.
            Repeating last week's number would be off by <strong className="font-semibold">{data.error_last_week}</strong>.
          </p>
          {!better && <p className="mt-4">So for now, last week's number is just as good a guide. This can improve as you list more evenings.</p>}
          <p className="mt-4 text-plum-soft">It cannot know about holidays, rain or a big order. You know your bakery best.</p>
        </div>
        <div>
          <h2 className="text-3xl">All items together</h2>
          <div className="mt-4"><PastEvenings evenings={data.evenings} /></div>
        </div>
      </section>
    </main>
  )
}
