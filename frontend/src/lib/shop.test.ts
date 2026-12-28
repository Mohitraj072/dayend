import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { distanceKm, mapLink, pickupTime, rupees, toInput } from './shop'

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

describe('mapLink', () => {
  const place = { shop_name: 'A & B', shop_address: '1 Main Road', latitude: null, longitude: null }
  it('uses the address safely when there is no location', () => expect(mapLink(place)).toContain('query=A%20%26%20B'))
  it('uses the location when there is one', () =>
    expect(mapLink({ ...place, latitude: 0, longitude: 77.5 })).toContain('query=0%2C77.5'))
})

it('toInput keeps the local time', () => expect(toInput(new Date(2026, 0, 5, 9, 30))).toBe('2026-01-05T09:30'))
