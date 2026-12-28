function Tag({ x, price }: { x: number; price: string }) {
  return (
    <g transform={`translate(${x} 364) rotate(-4)`}>
      <rect x="-40" y="-21" width="80" height="42" rx="5" fill="var(--color-sticker)" />
      <text textAnchor="middle" y="9" fontSize="27" fontWeight="700" fill="var(--color-plum)" fontFamily="var(--font-display)">
        {price}
      </text>
    </g>
  )
}

/** A bakery window near closing time, with the shutter halfway down. */
export function BakeryCounter() {
  return (
    <svg viewBox="0 0 520 440" className="block w-full" role="img"
      aria-label="A bakery counter near closing time: a cake slice, a doughnut and a loaf with low price tags, under a half-closed shutter">
      <defs>
        <clipPath id="window"><rect x="20" y="20" width="480" height="400" rx="6" /></clipPath>
      </defs>
      <g clipPath="url(#window)">
        <rect x="20" y="20" width="480" height="400" fill="#ffe9a8" />
        <rect x="20" y="312" width="480" height="108" fill="#fff" />
        <rect x="20" y="306" width="480" height="12" fill="var(--color-plum)" />

        {/* cake slice */}
        <path d="M58 306v-68l112-26v94z" fill="#f7a8bb" />
        <path d="M58 272l112-18v14L58 286z" fill="#fff" />
        <path d="M58 238l112-26v-16L58 224z" fill="var(--color-plum)" />
        <circle cx="122" cy="197" r="13" fill="#d4213d" />

        {/* doughnut */}
        <ellipse cx="260" cy="262" rx="62" ry="44" fill="#c9802f" />
        <path d="M200 254c0-26 27-42 60-42s60 16 60 42c0 14-12 8-20 16s-20-6-32 2-24-4-34-1-34 1-34-17z" fill="#f0628b" />
        <ellipse cx="260" cy="247" rx="19" ry="10" fill="#ffe9a8" />
        <path d="M222 238l9-6M246 226l10 2M286 226l8 6M300 246l-4 9M224 256l8 5M276 262l9-3" stroke="#fff" strokeWidth="5" strokeLinecap="round" />

        {/* loaf */}
        <path d="M352 306v-52c-12-6-14-46 28-46h66c42 0 40 40 28 46v52z" fill="#b8671f" />
        <path d="M364 306v-54c-14-6-12-32 18-32h62c30 0 32 26 18 32v54z" fill="#f3cf8e" />

        <Tag x={114} price="₹60" />
        <Tag x={260} price="₹35" />
        <Tag x={414} price="₹45" />

        <g className="shutter">
          <rect x="20" y="-280" width="480" height="432" fill="#c4a6b6" />
          {Array.from({ length: 24 }, (_, i) => (
            <rect key={i} x="20" y={-280 + i * 18} width="480" height="4" fill="#a17f92" />
          ))}
          <rect x="20" y="146" width="480" height="16" fill="var(--color-plum)" />
          <rect x="228" y="150" width="64" height="8" rx="4" fill="#c4a6b6" />
        </g>
      </g>
      <rect x="14" y="14" width="492" height="412" rx="10" fill="none" stroke="var(--color-plum)" strokeWidth="12" />
    </svg>
  )
}
