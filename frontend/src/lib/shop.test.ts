import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bakeriesOf, distanceKm, mapLink, nextDrop, pickupTime, rupees, toInput, type Deal } from './shop'

// Different computers use different kinds of spaces in dates and prices.
const plain = (text: string) => text.replace(/\s/g, ' ')

describe('rupees', () => {
  it('shows paise only when needed, with Indian commas', () => {
    expect([6000, 1550, 12345600].map((p) => plain(rupees(p)))).toEqual(['₹60', '₹15.50', '₹1,23,456'])
  })
})

describe('distanceKm', () => {
  it('is zero for the same place', () => {
    const here = { latitude: 12.97, longitude: 77.59 }
    expect(distanceKm(here, here)).toBe(0)
  })
  it('is about 290 km from Bengaluru to Chennai', () => {
    const km = distanceKm({ latitude: 12.9716, longitude: 77.5946 }, { latitude: 13.0827, longitude: 80.2707 })
    expect(km).toBeGreaterThan(285)
    expect(km).toBeLessThan(295)
  })
})

describe('pickupTime', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 28, 18, 0))
  })
  afterEach(() => vi.useRealTimers())

  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()

  it('says Today', () => expect(plain(pickupTime(at(28, 19), at(28, 21)))).toMatch(/^Today, 7:00 pm to 9:00 pm$/i))
  it('names the next day when pickup passes midnight', () =>
    expect(plain(pickupTime(at(28, 23), at(29, 1)))).toMatch(/^Today, 11:00 pm to Tue, 29 Dec, 1:00 am$/i))
})

describe('nextDrop', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 28, 18, 10))
  })
  afterEach(() => vi.useRealTimers())

  const step = (hour: number, minute: number, price_paise: number) =>
    ({ at: new Date(2026, 11, 28, hour, minute).toISOString(), price_paise })

  it('finds the next lower price', () =>
    expect(plain(nextDrop([step(18, 0, 10000), step(18, 30, 9500), step(19, 0, 9000)])!.text)).toMatch(/^Drops to ₹95 at 6:30 pm$/i))
  it('ignores the first price, which is not a drop', () => expect(nextDrop([step(19, 0, 10000)])).toBeNull())
  it('is null after the last drop and for fixed prices', () => {
    expect(nextDrop([step(17, 0, 10000), step(17, 30, 9500)])).toBeNull()
    expect(nextDrop(null)).toBeNull()
  })
})

it('bakeriesOf groups deals and leaves out bakeries with no location', () => {
  const deal = (id: string, shop_id: string, latitude: number | null) => ({ deal: { id, shop_id, latitude, longitude: 77.5 } as Deal, km: null })
  const found = bakeriesOf([deal('1', 'a', 12.9), deal('2', 'b', null), deal('3', 'a', 12.9)])
  expect(found.map((b) => [b.id, b.deals.length])).toEqual([['a', 2]])
})

describe('mapLink', () => {
  const place = { shop_name: 'A & B', shop_address: '1 Main Road', latitude: null, longitude: null }
  it('uses the address safely when there is no location', () => expect(mapLink(place)).toContain('query=A%20%26%20B'))
  it('uses the location when there is one', () =>
    expect(mapLink({ ...place, latitude: 0, longitude: 77.5 })).toContain('query=0%2C77.5'))
})

it('toInput keeps the local time', () => expect(toInput(new Date(2026, 0, 5, 9, 30))).toBe('2026-01-05T09:30'))
