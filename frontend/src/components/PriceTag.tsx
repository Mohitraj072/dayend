import { rupees } from '../lib/shop'

/** The yellow price sticker, with the usual price crossed out beside it. */
export function PriceTag({ sale, original, large }: { sale: number; original: number; large?: boolean }) {
  return (
    <p className={`flex shrink-0 items-center gap-2 leading-snug ${large ? 'text-xl' : ''}`}>
      <s className="text-plum-soft"><span className="sr-only">Usual price </span>{rupees(original)}</s>
      <span className={`rounded-lg bg-sticker px-2 font-semibold tabular-nums ${large ? 'text-4xl' : 'text-2xl'}`}>
        <span className="sr-only">DayEnd price </span>{rupees(sale)}
      </span>
    </p>
  )
}
