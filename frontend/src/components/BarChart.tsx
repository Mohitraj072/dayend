import { useState } from 'react'
import { roundTop, type Bar } from '../lib/sales'

/**
 * Bars in one colour. Pointing at or tapping a bar shows its exact numbers above the chart.
 * The table underneath has the same numbers for screen readers and anyone who prefers it.
 */
export function BarChart({ bars, summary, axis, head }: {
  bars: Bar[]
  summary: string
  axis: (value: number) => string
  head: [string, string]
}) {
  const [active, setActive] = useState<string | null>(null)
  const top = roundTop(Math.max(...bars.map((bar) => bar.value)))
  const shown = bars.find((bar) => bar.key === active)
  // Enough dates to read, without them touching each other. Phones show half as many.
  const every = Math.ceil(bars.length / 7)

  return (
    <div>
      <p className="min-h-7 text-lg">{shown ? <><strong className="font-semibold">{shown.label}:</strong> {shown.text}</> : summary}</p>
      <div className="mt-5 grid grid-cols-[auto_1fr] gap-x-3" aria-hidden="true">
        <div className="relative h-56 w-15 text-right text-base text-plum-soft tabular-nums">
          {[1, 0.5, 0].map((part) => (
            <span key={part} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${(1 - part) * 100}%` }}>
              {Number.isInteger(top * part) ? axis(top * part) : ''}
            </span>
          ))}
        </div>
        <div className="relative h-56" onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
          {[0, 50, 100].map((y) => <div key={y} className="absolute inset-x-0 border-t border-line" style={{ top: `${y}%` }} />)}
          <div className="absolute inset-0 flex">
            {bars.map((bar) => (
              // The whole column reacts, so thin and empty bars are easy to hit.
              <div key={bar.key} className="flex h-full flex-1 cursor-default items-end justify-center px-px sm:px-0.5"
                onPointerEnter={() => setActive(bar.key)} onPointerDown={() => setActive(bar.key)}>
                <div className={`w-full max-w-9 rounded-t transition-colors ${active && active !== bar.key ? 'bg-plum/35' : 'bg-plum'}`}
                  style={{ height: `${(bar.value / top) * 100}%` }} />
              </div>
            ))}
          </div>
        </div>
        <div />
        <div className="mt-2 flex text-base text-plum-soft">
          {bars.map((bar, i) => (
            <div key={bar.key} className="relative h-6 flex-1">
              {i % every === 0 && <span className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap ${i % (every * 2) ? 'max-sm:hidden' : ''}`}>{bar.short}</span>}
            </div>
          ))}
        </div>
      </div>
      <details className="mt-4">
        <summary className="link w-fit cursor-pointer">Show as a table</summary>
        <div className="mt-3 max-h-80 overflow-y-auto rounded-2xl border border-line">
          <table className="w-full text-left text-base">
            <thead><tr className="border-b border-line">{head.map((name) => <th key={name} scope="col" className="px-4 py-2 font-semibold">{name}</th>)}</tr></thead>
            <tbody>
              {bars.map((bar) => (
                <tr key={bar.key} className="border-b border-line last:border-0"><th scope="row" className="px-4 py-2 font-normal">{bar.label}</th><td className="px-4 py-2 tabular-nums">{bar.text}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
