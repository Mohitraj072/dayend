export type Shop = {
  id: string
  name: string
  address: string
  latitude: number | null
  longitude: number | null
  fssai_license: string
  status: 'pending' | 'approved' | 'rejected' | 'suspended'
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
