import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api } from '../../lib/api'
import { TAGS, type Order, type Tag } from '../../lib/shop'

const WORDS = ['', 'Bad', 'Not great', 'Fine', 'Good', 'Excellent']

/** Stars and reasons for an order that was collected. It can be changed later. */
export function RateOrder({ order, onSaved }: { order: Order; onSaved: (order: Order) => void }) {
  const [editing, setEditing] = useState(order.my_stars === null)
  const [stars, setStars] = useState(order.my_stars ?? 0)
  const [tags, setTags] = useState<Tag[]>(order.my_tags)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!editing) {
    return (
      <section className="mt-8 rounded-3xl bg-mist p-6 sm:p-8">
        <h2 className="text-2xl">You rated this {order.my_stars} out of 5</h2>
        <p className="mt-2">Your rating helps other customers choose. Only the stars and reasons are shown, never your name.</p>
        <div className="mt-3 flex flex-wrap gap-x-6">
          <button className="link min-h-11" onClick={() => setEditing(true)}>Change my rating</button>
          <Link className="link grid min-h-11 place-items-center" to={`/bakeries/${order.shop_id}`} viewTransition>See {order.shop_name}</Link>
        </div>
      </section>
    )
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!stars) return setError('Choose 1 to 5 stars.')
    setBusy(true)
    setError('')
    try {
      onSaved(await api<Order>(`/orders/${order.id}/review`, 'PUT', { stars, tags }))
      setEditing(false)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <form className="mt-8 rounded-3xl bg-mist p-6 sm:p-8" onSubmit={save}>
      <fieldset>
        <legend className="text-2xl font-semibold tracking-tight">How was your food?</legend>
        <div className="mt-3 flex flex-wrap items-center gap-x-4">
          <div className="-ml-1 flex">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="cursor-pointer rounded-lg px-1 text-5xl leading-none transition-transform hover:scale-110 has-focus-visible:outline-3 has-focus-visible:outline-plum">
                <input type="radio" name="stars" className="sr-only" checked={stars === n} onChange={() => { setStars(n); setError('') }} />
                <span className="sr-only">{n} {n === 1 ? 'star' : 'stars'}, {WORDS[n]}</span>
                <span aria-hidden="true" className={n <= stars ? 'text-plum' : 'text-plum/20'}>★</span>
              </label>
            ))}
          </div>
          <p className="text-lg font-semibold" aria-hidden="true">{WORDS[stars]}</p>
        </div>
      </fieldset>
      <fieldset className="mt-5">
        <legend className="font-semibold">What was good? (optional)</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(TAGS) as Tag[]).map((tag) => (
            <label key={tag} className="flex min-h-11 cursor-pointer items-center rounded-full bg-white px-5 font-semibold shadow-[inset_0_0_0_1.5px_var(--color-line)] transition-colors has-checked:bg-plum has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-plum">
              <input type="checkbox" className="sr-only" checked={tags.includes(tag)}
                onChange={(e) => setTags(e.target.checked ? [...tags, tag] : tags.filter((one) => one !== tag))} />
              {TAGS[tag]}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="mt-4 font-semibold text-alarm">{error}</p>}
      <button className="btn btn-main mt-6" disabled={busy}>{busy ? 'Saving…' : 'Save rating'}</button>
    </form>
  )
}
