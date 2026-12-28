import { rupees } from '../lib/shop'

/** The yellow price sticker, with the usual price crossed out beside it. */
export function PriceTag({ sale, original }: { sale: number; original: number }) {
  return (
    <p className="flex items-center gap-3">
      <span className="-rotate-2 rounded bg-sticker px-2.5 font-display text-2xl font-bold leading-snug">
        <span className="sr-only">DayEnd price </span>{rupees(sale)}
      </span>
      <s className="text-plum-soft"><span className="sr-only">Usual price </span>{rupees(original)}</s>
    </p>
  )
}
