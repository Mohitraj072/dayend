import { useState, type FormEvent } from 'react'
import { Field, TextArea } from '../../components/Field'
import { api } from '../../lib/api'
import type { Shop } from '../../lib/shop'

type Props = { shop: Shop | null; onSaved: (shop: Shop) => void; onCancel?: () => void }

export function ShopForm({ shop, onSaved, onCancel }: Props) {
  const [name, setName] = useState(shop?.name ?? '')
  const [address, setAddress] = useState(shop?.address ?? '')
  const [license, setLicense] = useState(shop?.fssai_license ?? '')
  const [place, setPlace] = useState(
    shop?.latitude != null && shop.longitude != null ? { latitude: shop.latitude, longitude: shop.longitude } : null,
  )
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function findPlace() {
    setLocationError('')
    if (!navigator.geolocation) return setLocationError('This browser cannot share a location.')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPlace({ latitude: coords.latitude, longitude: coords.longitude })
        setLocating(false)
      },
      () => {
        setLocationError('We could not get your location. Allow location for this site in your browser and try again.')
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    )
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      onSaved(
        await api<Shop>('/shop', 'PUT', {
          name,
          address,
          fssai_license: license.replace(/\s/g, ''),
          latitude: place?.latitude ?? null,
          longitude: place?.longitude ?? null,
        }),
      )
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-10 md:py-14">
      <h1 className="text-4xl">{shop ? 'Edit your bakery' : 'Set up your bakery'}</h1>
      <p className="mt-3">
        {shop?.status === 'approved'
          ? 'If you change the name, address or FSSAI number, we need to approve your bakery again. Customers cannot order until then.'
          : 'We check these details before customers can order from you.'}
      </p>
      <form className="mt-7 space-y-5" onSubmit={submit}>
        <Field label="Bakery name" required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <TextArea label="Full address" required minLength={10} maxLength={300} hint="Add a landmark so customers can find you."
          value={address} onChange={(e) => setAddress(e.target.value)} />
        <Field label="FSSAI number" required inputMode="numeric" pattern="\s*(\d\s*){14}" title="14 digits"
          hint="The 14-digit number on your FSSAI licence or registration." value={license} onChange={(e) => setLicense(e.target.value)} />
        <div>
          <p className="font-semibold">Location on the map</p>
          <p className="text-base text-plum-soft">
            {place ? 'Location added.' : 'Press this while you are at the bakery, so nearby customers can find you.'}
          </p>
          <button type="button" className="btn btn-plain mt-2" onClick={findPlace} disabled={locating}>
            {locating ? 'Finding you…' : place ? 'Update location' : 'Use my current location'}
          </button>
          {locationError && <p role="alert" className="mt-2 font-semibold text-alarm">{locationError}</p>}
        </div>
        {error && <p role="alert" className="font-semibold text-alarm">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-main" disabled={busy}>{busy ? 'Saving…' : 'Save bakery'}</button>
          {onCancel && <button type="button" className="btn btn-plain" onClick={onCancel}>Cancel</button>}
        </div>
      </form>
    </main>
  )
}
