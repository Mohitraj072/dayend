export type Shop = {
  id: string
  name: string
  address: string
  latitude: number | null
  longitude: number | null
  fssai_license: string
  status: 'pending' | 'approved' | 'rejected' | 'suspended'
  kind: 'real' | 'demo'
}

export type Item = {
  id: string
  title: string
  description: string
  image_url: string | null
  is_veg: boolean
  original_price_paise: number
  sale_price_paise: number
  quantity_total: number
  quantity_left: number
  pickup_start: string
  pickup_end: string
  best_before: string
  is_active: boolean
}

/** What customers see: an item together with its bakery. */
type Place = {
  shop_name: string
  shop_address: string
  latitude: number | null
  longitude: number | null
  is_sample: boolean
}

export type Deal = Place &
  Pick<Item, 'id' | 'title' | 'description' | 'image_url' | 'is_veg' | 'original_price_paise' | 'sale_price_paise'
    | 'quantity_left' | 'pickup_start' | 'pickup_end' | 'best_before'> & { available: boolean }

export type Order = Place &
  Pick<Item, 'title' | 'image_url' | 'is_veg' | 'pickup_start' | 'pickup_end' | 'best_before'> & {
    id: string
    status: 'reserved' | 'paid' | 'collected' | 'expired' | 'cancelled'
    quantity: number
    unit_price_paise: number
    total_paise: number
    created_at: string
    collected_at: string | null
    seconds_left: number
    pickup_code: string | null
    payment_status: 'created' | 'captured' | 'refund_due' | 'refunded' | null
  }

/** What a bakery sees about an order. */
export type ShopOrder = Pick<Order, 'id' | 'status' | 'quantity' | 'total_paise' | 'collected_at' | 'title' | 'is_veg'
  | 'pickup_start' | 'pickup_end'> & { customer_name: string; demo_code: string | null }

/** 6000 becomes "₹60", and 1550 becomes "₹15.50". */
export function rupees(paise: number) {
  const decimals = paise % 100 === 0 ? 0 : 2
  return (paise / 100).toLocaleString('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  })
}

const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })

/** "Today, 7:00 pm to 9:30 pm" */
export function pickupTime(start: string, end: string) {
  const from = new Date(start)
  const to = new Date(end)
  const name = (d: Date) => (d.toDateString() === new Date().toDateString() ? 'Today' : day.format(d))
  const until = from.toDateString() === to.toDateString() ? time.format(to) : `${name(to)}, ${time.format(to)}`
  return `${name(from)}, ${time.format(from)} to ${until}`
}

/** A date in the form a date-and-time box needs, in local time. */
export function toInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export const dateAndTime = (iso: string) => {
  const date = new Date(iso)
  return `${date.toDateString() === new Date().toDateString() ? 'today' : day.format(date)}, ${time.format(date)}`
}

export type Point = { latitude: number; longitude: number }

/** Straight-line distance in km (haversine formula). */
export function distanceKm(a: Point, b: Point) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export const mapLink = (place: Omit<Place, 'is_sample'>) =>
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent(
    place.latitude !== null && place.longitude !== null
      ? `${place.latitude},${place.longitude}`
      : `${place.shop_name}, ${place.shop_address}`,
  )
