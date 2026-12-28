/** The green dot and brown triangle printed on food packets in India. */
export function VegMark({ veg }: { veg: boolean }) {
  const colour = veg ? 'var(--color-leaf)' : '#8a3b12'
  return (
    <svg viewBox="0 0 20 20" className="mt-[0.1em] inline-block size-5 shrink-0" role="img" aria-label={veg ? 'Veg' : 'Non-veg'}>
      <rect x="1.5" y="1.5" width="17" height="17" fill="#fff" stroke={colour} strokeWidth="2" />
      {veg ? <circle cx="10" cy="10" r="4.5" fill={colour} /> : <path d="M10 5l5 9H5z" fill={colour} />}
    </svg>
  )
}
