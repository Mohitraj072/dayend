import { clock, nextDrop, rupees, type PriceStep } from '../lib/shop'

const W = 600
const H = 150

/** The price through the evening, drawn as a staircase, with a dot at this moment. */
export function PriceEvening({ steps, end }: { steps: PriceStep[]; end: string }) {
  const from = Date.parse(steps[0].at)
  const until = Date.parse(end)
  const high = steps[0].price_paise
  const low = steps[steps.length - 1].price_paise
  const x = (at: number) => 10 + ((Math.min(until, Math.max(from, at)) - from) / (until - from)) * (W - 20)
  const y = (price: number) => 14 + ((high - price) / (high - low)) * (H - 28)

  const path = steps.map((step, i) => `${i ? 'H' : 'M'}${x(Date.parse(step.at))}${i ? `V${y(step.price_paise)}` : ` ${y(step.price_paise)}`}`).join('') + `H${x(until)}`
  const now = Date.now()
  const current = steps.findLast((step) => Date.parse(step.at) <= now) ?? steps[0]
  const next = nextDrop(steps)

  return (
    <figure className="mt-6 rounded-3xl bg-mist px-6 py-5">
      <figcaption>
        <p className="text-xl font-semibold">{next ? next.text : 'This is the lowest price tonight'}</p>
        {next && <p className="text-plum-soft">Wait and you pay less, but someone else may take it.</p>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 w-full overflow-visible" role="img"
        aria-label={`The price falls from ${rupees(high)} at ${clock(steps[0].at)} to ${rupees(low)} at ${clock(steps[steps.length - 1].at)}.`}>
        <path d={path} fill="none" stroke="var(--color-plum)" strokeOpacity="0.22" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
        <clipPath id="so-far"><rect x="-10" y="-10" width={x(now) + 10} height={H + 20} /></clipPath>
        <path d={path} clipPath="url(#so-far)" fill="none" stroke="var(--color-plum)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(now)} cy={y(current.price_paise)} r="11" fill="var(--color-sticker)" stroke="var(--color-plum)" strokeWidth="5" />
      </svg>
      <div className="mt-2 flex justify-between text-base" aria-hidden="true">
        <span><strong className="font-semibold">{rupees(high)}</strong><br />{clock(steps[0].at)}</span>
        <span className="text-right"><strong className="font-semibold">{rupees(low)}</strong><br />{clock(steps[steps.length - 1].at)}</span>
      </div>
    </figure>
  )
}
