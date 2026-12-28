/** The item's photo, or a cake box when there is none. */
export function FoodPhoto({ url, className = '' }: { url: string | null; className?: string }) {
  if (url) return <img src={url} alt="" loading="lazy" className={`bg-box-light object-cover ${className}`} />
  return (
    <svg viewBox="-45 -38 190 190" preserveAspectRatio="xMidYMid slice" className={`bg-box-light ${className}`} aria-hidden="true">
      <path d="M26 46h48v30H26z" fill="var(--color-box)" />
      <path d="M22 36h56v12H22z" fill="#f79db4" />
      <path d="M47 36h6v40h-6z" fill="var(--color-sticker)" />
      <path d="M50 36c-16-2-18-14-9-14 6 0 9 8 9 14zm0 0c16-2 18-14 9-14-6 0-9 8-9 14z" fill="none" stroke="var(--color-sticker)" strokeWidth="4" />
    </svg>
  )
}
