import { expect, it } from 'vitest'
import { earningBars, hourBars, hourName, roundTop } from './sales'

const days = (n: number) => Array.from({ length: n }, (_, i) => ({ day: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), earned_paise: 10000, items: 2 }))

it('roundTop is a round number above the tallest bar', () =>
  expect([0, 1, 3, 10, 101, 840, 5000].map(roundTop)).toEqual([1, 1, 3, 10, 150, 1000, 5000]))

it('shows days for a month and weeks for a quarter, and loses no money', () => {
  expect(earningBars(days(28))).toHaveLength(28)
  const weeks = earningBars(days(91))
  expect(weeks).toHaveLength(13)
  expect(weeks.reduce((sum, bar) => sum + bar.value, 0)).toBe(9100)
  expect(weeks[0].label).toMatch(/^Week from 1 Oct/)
})

it('names hours around noon and midnight', () =>
  expect([0, 9, 12, 21, 24].map(hourName)).toEqual(['12 am', '9 am', '12 pm', '9 pm', '12 am']))

it('fills the quiet hours in between', () => {
  const bars = hourBars([{ hour: 15, orders: 2 }, { hour: 20, orders: 5 }])
  expect(bars.map((bar) => bar.value)).toEqual([2, 0, 0, 0, 0, 5, 0])
  expect(hourBars([])).toHaveLength(5)
})
