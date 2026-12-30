import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { Choice } from '../../components/Choice'
import { Field, TextArea } from '../../components/Field'
import { FoodPhoto } from '../../components/FoodPhoto'
import { Loading } from '../../components/Loading'
import { api, useApi } from '../../lib/api'
import { uploadPhoto } from '../../lib/photo'
import { rupees, toInput, type Item } from '../../lib/shop'

const toPaise = (text: string) => Math.round(Number(text) * 100)

/** Start at the next quarter hour. End at 9:30 pm, or two hours later if that is too soon. */
function usualPickup() {
  const quarter = 15 * 60_000
  const start = new Date(Math.ceil(Date.now() / quarter) * quarter)
  const end = new Date(start)
  end.setHours(21, 30, 0, 0)
  if (end.getTime() - start.getTime() < 60 * 60_000) end.setTime(start.getTime() + 2 * 60 * 60_000)
  return { start: toInput(start), end: toInput(end) }
}

function Form({ source, editing, amount }: { source?: Item; editing: boolean; amount: string | null }) {
  const navigate = useNavigate()
  const { state } = useAuth()
  const [usual] = useState(usualPickup)
  const [title, setTitle] = useState(source?.title ?? '')
  const [description, setDescription] = useState(source?.description ?? '')
  const [veg, setVeg] = useState<'yes' | 'no' | ''>(source ? (source.is_veg ? 'yes' : 'no') : '')
  const [original, setOriginal] = useState(source ? String(source.original_price_paise / 100) : '')
  const [sale, setSale] = useState(source ? String(source.sale_price_paise / 100) : '')
  const [falls, setFalls] = useState(source ? source.lowest_price_paise !== null : false)
  const [lowest, setLowest] = useState(source?.lowest_price_paise ? String(source.lowest_price_paise / 100) : '')
  const [quantity, setQuantity] = useState(amount ?? (source ? String(source.quantity_total) : ''))
  const [start, setStart] = useState(editing && source ? toInput(new Date(source.pickup_start)) : usual.start)
  const [end, setEnd] = useState(editing && source ? toInput(new Date(source.pickup_end)) : usual.end)
  const [bestBefore, setBestBefore] = useState(editing && source ? toInput(new Date(source.best_before)) : '')
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState(source?.image_url ?? null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  const ordered = editing && source ? source.quantity_total - source.quantity_left : 0
  const isDemo = state.status === 'signedIn' && state.profile.is_demo
  const locked = ordered > 0
  const off = Math.round((1 - Number(sale) / Number(original)) * 100)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (state.status !== 'signedIn') return
    if (Number(sale) >= Number(original)) return setError('The DayEnd price must be lower than the usual price.')
    if (falls && Number(lowest) >= Number(sale)) return setError('The lowest price must be lower than the DayEnd price.')
    if (end <= start) return setError('Pickup must end after it starts.')
    if (falls && new Date(end).getTime() - new Date(start).getTime() < 60 * 60_000) return setError('A falling price needs a pickup time of at least 1 hour.')
    if (bestBefore < end) return setError('The food must be good to eat until pickup ends. Check the best before time.')
    setBusy(true)
    try {
      const image_url = photo ? await uploadPhoto(photo, state.profile.id) : (source?.image_url ?? null)
      await api<Item>(editing ? `/shop/items/${source!.id}` : '/shop/items', editing ? 'PUT' : 'POST', {
        title,
        description,
        image_url,
        is_veg: veg === 'yes',
        original_price_paise: toPaise(original),
        sale_price_paise: toPaise(sale),
        lowest_price_paise: falls ? toPaise(lowest) : null,
        quantity_total: Number(quantity),
        pickup_start: new Date(start).toISOString(),
        pickup_end: new Date(end).toISOString(),
        best_before: new Date(bestBefore).toISOString(),
      })
      navigate('/shop')
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-10 md:py-14">
      <h1 className="text-4xl">{editing ? 'Edit food' : 'Add food'}</h1>
      {locked && (
        <p className="mt-4 rounded-2xl bg-note px-4 py-3">
          Customers have ordered {ordered}. The name, food type and times are fixed so their order stays the same.
        </p>
      )}
      <form className="mt-7 space-y-6" onSubmit={submit}>
        <Field label="What is it?" placeholder="Honey cake slice" required minLength={2} maxLength={100} disabled={locked}
          value={title} onChange={(e) => setTitle(e.target.value)} />

        <div className="flex items-end gap-4">
          <FoodPhoto url={preview} className="size-28 shrink-0 rounded-lg" />
          {isDemo ? <p className="text-base text-plum-soft">Photo upload is off in the demo.</p> : <div className="min-w-0">
            <label className="btn btn-plain cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-plum">
              {preview ? 'Change photo' : 'Add a photo'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
                onChange={(e: ChangeEvent<HTMLInputElement>) => setPhoto(e.target.files?.[0] ?? photo)} />
            </label>
            <p className="mt-1 text-base text-plum-soft">Optional. Use a photo of today's food.</p>
          </div>}
        </div>

        <Choice name="veg" legend="Is it veg?" value={veg} onChange={setVeg} disabled={locked}
          options={[{ value: 'yes', title: 'Veg', text: 'No egg, no meat' }, { value: 'no', title: 'Non-veg', text: 'Contains egg or meat' }]} />

        <div>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Usual price (₹)" type="number" inputMode="decimal" required min={1} max={100000} step={0.01}
              value={original} onChange={(e) => setOriginal(e.target.value)} />
            <Field label="DayEnd price (₹)" type="number" inputMode="decimal" required min={1} max={100000} step={0.01}
              value={sale} onChange={(e) => setSale(e.target.value)} />
            <Field label="How many?" type="number" inputMode="numeric" required min={Math.max(1, ordered)} max={500} step={1}
              value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </div>
          {off > 0 && off < 100 && Number(sale) > 0 && (
            <p className="mt-2 text-base">Customers pay {rupees(toPaise(sale))} and save {off}%.</p>
          )}
        </div>

        <div className="rounded-3xl bg-mist px-5 py-5">
          <label className="flex cursor-pointer items-center gap-3 font-semibold">
            <input type="checkbox" className="size-5 shrink-0 accent-plum" aria-describedby="falls-hint" checked={falls} onChange={(e) => setFalls(e.target.checked)} />
            Lower the price through the evening
          </label>
          <p id="falls-hint" className="mt-1 text-base text-plum-soft sm:pl-8">
            It starts at the DayEnd price and falls every 30 minutes. The last half hour has the lowest price.
          </p>
          {falls && (
            <div className="mt-4 max-w-56">
              <Field label="Lowest price (₹)" type="number" inputMode="decimal" required min={1} max={100000} step={0.01}
                value={lowest} onChange={(e) => setLowest(e.target.value)} />
            </div>
          )}
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Pickup starts" type="datetime-local" required disabled={locked} value={start} onChange={(e) => setStart(e.target.value)} />
          <Field label="Pickup ends" type="datetime-local" required disabled={locked} value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <Field label="Best before" type="datetime-local" required disabled={locked} min={end}
          hint="The last time this food is good to eat. It must be after pickup ends."
          value={bestBefore} onChange={(e) => setBestBefore(e.target.value)} />
        <TextArea label="Description (optional)" maxLength={500} hint="Weight, flavour, and allergens such as nuts or milk."
          value={description} onChange={(e) => setDescription(e.target.value)} />

        {error && <p role="alert" className="font-semibold text-alarm">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-main" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Put on sale'}</button>
          <button type="button" className="btn btn-plain" onClick={() => navigate('/shop')}>Cancel</button>
        </div>
      </form>
    </main>
  )
}

/** /shop/items/new, /shop/items/new?copy=ID (the forecast adds &quantity=9) and /shop/items/ID */
export function ItemForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const from = id ?? params.get('copy')
  const { data, error, reload } = useApi<Item>(from ? `/shop/items/${encodeURIComponent(from)}` : null)
  if (from && !data) return <Loading error={error} retry={reload} />
  return <Form key={from ?? 'new'} source={data} editing={Boolean(id)} amount={params.get('quantity')} />
}
