/** "★ 4.5 (12)". Shows nothing until someone has rated the bakery. */
export function Rating({ rating, count }: { rating: number | null; count: number }) {
  if (rating == null) return null // also while an older server is still answering
  return (
    <span className="whitespace-nowrap">
      <span className="sr-only">Rated {rating.toFixed(1)} out of 5 by {count} {count === 1 ? 'customer' : 'customers'}</span>
      <span aria-hidden="true"><span className="text-plum">★</span> {rating.toFixed(1)} ({count})</span>
    </span>
  )
}
