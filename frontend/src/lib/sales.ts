import { rupees } from './shop'

export type Sales = {
  days: number
  totals: { earned_paise: number; earned_before_paise: number | null; items_saved: number; orders: number }
  daily: { day: string; earned_paise: number; items: number }[]
  hours: { hour: number; orders: number }[]
  items: { title: string; image_url: string | null; listed: number; sold: number; earned_paise: number }[]
}

export type Forecast =
  | { ready: false; evenings_so_far: number; evenings_needed: number }
  | {
      ready: true
      day: string
      is_today: boolean
      items: { item: string; title: string; image_url: string | null; latest_id: string; expected: number; low: number; high: number }[]
      /** How many items the prediction, and last week's number, were wrong by on average. */
      error: number
      error_last_week: number
      evenings: { day: string; actual: number; guess: number }[]
    }

export type Bar = { key: string; label: string; short: string; value: number; text: string }

/** A round number for the top of the chart, just above the tallest bar. */
export function roundTop(value: number) {
  if (value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  return power * [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((step) => step * power >= value)!
}

const date = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const weekday = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

/** "2026-12-31" becomes "Thu, 31 Dec". */
export const dayName = (day: string) => weekday.format(new Date(day))

/** One bar for each day, or for each week when 91 bars would be too thin to read. */
export function earningBars(daily: Sales['daily']): Bar[] {
  const size = daily.length > 31 ? 7 : 1
  const bars: Bar[] = []
  for (let i = 0; i < daily.length; i += size) {
    const group = daily.slice(i, i + size)
    const first = new Date(group[0].day)
    const earned = group.reduce((sum, one) => sum + one.earned_paise, 0)
    const items = group.reduce((sum, one) => sum + one.items, 0)
    bars.push({
      key: group[0].day,
      label: size === 1 ? weekday.format(first) : `Week from ${date.format(first)}`,
      short: date.format(first),
      value: earned / 100,
      text: `${rupees(earned)}, ${items} ${items === 1 ? 'item' : 'items'}`,
    })
  }
  return bars
}

export const hourName = (hour: number) => `${hour % 12 || 12} ${hour % 24 < 12 ? 'am' : 'pm'}`

/** Every hour from the first sale to the last, with at least 5 pm to 10 pm, so gaps are visible. */
export function hourBars(hours: Sales['hours']): Bar[] {
  const from = Math.min(17, ...hours.map((one) => one.hour))
  const to = Math.max(21, ...hours.map((one) => one.hour))
  return Array.from({ length: to - from + 1 }, (_, i) => {
    const hour = from + i
    const orders = hours.find((one) => one.hour === hour)?.orders ?? 0
    return {
      key: String(hour), label: `${hourName(hour)} to ${hourName(hour + 1)}`, short: hourName(hour),
      value: orders, text: `${orders} ${orders === 1 ? 'order' : 'orders'}`,
    }
  })
}
