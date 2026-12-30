import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { HomeScene } from '../three/homeScene'

const food = [
  { name: 'Truffle slice', before: 140, after: 60, picture: '/samples/truffle-slice.webp' },
  { name: 'Doughnut', before: 90, after: 35, picture: '/samples/doughnuts.webp' },
  { name: 'Cupcake', before: 110, after: 45, picture: '/samples/cupcakes.webp' },
]
const OPEN = 20 * 60 // 8:00 pm, in minutes
const CLOSE = 22 * 60 + 30
const clockText = (minutes: number) => `${Math.floor(minutes / 60) - 12}:${String(minutes % 60).padStart(2, '0')} pm`
const between = (from: number, to: number, x: number) => Math.min(1, Math.max(0, (x - from) / (to - from)))

function Headline() {
  return (
    <div className="mx-auto max-w-4xl px-5 text-center">
      <h1 className="text-[clamp(3.1rem,8.6vw,7.4rem)] leading-[0.94]">Good food, before the shutter comes down</h1>
      <p className="mx-auto mt-6 max-w-lg text-xl leading-snug sm:text-2xl">
        Bakeries sell what is left at closing time for less. You pick it up tonight.
      </p>
      <Link className="btn btn-main mt-8 text-lg" to="/deals" viewTransition>See tonight's deals</Link>
    </div>
  )
}

/** The same story without 3D, for old devices and people who prefer less movement. */
function StillStory() {
  return (
    <section>
      <div className="py-24 sm:py-32"><Headline /></div>
      <div className="mx-auto max-w-6xl px-5 pb-8">
        <h2 className="max-w-2xl text-4xl sm:text-6xl">As closing time gets closer, the price comes down</h2>
        <ul className="mt-10 grid gap-6 sm:grid-cols-3">
          {food.map((item) => (
            <li key={item.name}>
              <img src={item.picture} alt="" className="aspect-[4/3] w-full rounded-3xl object-cover" />
              <p className="mt-3 text-xl font-semibold">{item.name}</p>
              <p><s className="text-plum-soft">₹{item.before}</s> <span className="rounded-md bg-sticker px-2 text-xl font-semibold">₹{item.after}</span></p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** The opening of the home page: a 3D scene that is moved by scrolling. */
export function HomeStory() {
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const track = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const intro = useRef<HTMLDivElement>(null)
  const counter = useRef<HTMLDivElement>(null)
  const time = useRef<HTMLParagraphElement>(null)
  const lines = useRef<(HTMLParagraphElement | null)[]>([])
  const tags = useRef<(HTMLDivElement | null)[]>([])
  const prices = useRef<(HTMLSpanElement | null)[]>([])

  useEffect(() => {
    if (still) return
    let scene: HomeScene | undefined
    let gone = false
    let visible = true
    const run = () => scene?.setRunning(visible && !document.hidden)

    // Scrolling changes these many times a second, so they skip React.
    function onScroll() {
      if (!track.current) return // the page is already closing
      const box = track.current.getBoundingClientRect()
      const p = between(0, box.height - innerHeight, -box.top)
      scene?.setProgress(p)
      const leave = between(0.03, 0.16, p)
      intro.current!.style.opacity = String(1 - leave)
      intro.current!.style.transform = `translateY(${leave * -60}px)`
      intro.current!.inert = leave > 0.9
      counter.current!.style.opacity = String(between(0.24, 0.36, p))
      const fall = between(0.46, 0.84, p)
      time.current!.textContent = clockText(Math.round((OPEN + (CLOSE - OPEN) * fall) / 5) * 5)
      lines.current[0]!.style.opacity = String(1 - between(0.42, 0.46, p))
      lines.current[1]!.style.opacity = String(between(0.47, 0.52, p))
      food.forEach((item, i) => {
        prices.current[i]!.textContent = `₹${Math.round((item.before + (item.after - item.before) * fall) / 5) * 5}`
      })
    }

    import('../three/homeScene')
      .then(({ startHomeScene }) => {
        if (gone) return
        scene = startHomeScene(canvas.current!, (i, x, y, shown) => {
          const tag = tags.current[i]
          if (!tag) return
          tag.style.transform = `translate(${x}px, ${y}px) translateX(-50%)`
          tag.style.opacity = String(shown)
        })
        onScroll()
        run()
      })
      .catch(() => !gone && setStill(true))

    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      run()
    })
    seen.observe(track.current!)
    addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', onScroll)
    document.addEventListener('visibilitychange', run)
    onScroll()
    return () => {
      gone = true
      seen.disconnect()
      removeEventListener('scroll', onScroll)
      removeEventListener('resize', onScroll)
      document.removeEventListener('visibilitychange', run)
      scene?.dispose()
    }
  }, [still])

  if (still) return <StillStory />

  return (
    <section ref={track} className="relative -mt-16 h-[340svh]">
      <div className="sticky top-0 h-svh overflow-hidden">
        <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />

        <div ref={intro} className="absolute inset-0 grid place-items-center pt-14">
          <Headline />
        </div>

        <div ref={counter} className="pointer-events-none absolute inset-0 opacity-0">
          <div className="absolute inset-x-0 top-[20svh] sm:top-[13svh] px-5 text-center">
            <p ref={time} className="text-[clamp(3.4rem,9vw,7.5rem)] font-semibold leading-none tracking-tight tabular-nums [font-stretch:112%]" aria-hidden="true">8:00 pm</p>
            <div className="mx-auto mt-3 grid max-w-xl text-xl leading-snug sm:text-2xl [&>*]:col-start-1 [&>*]:row-start-1">
              <p ref={(el) => { lines.current[0] = el }}>Baked this morning. Still good tonight.</p>
              <p ref={(el) => { lines.current[1] = el }} className="opacity-0">As closing time gets closer, the price comes down.</p>
            </div>
          </div>
          {food.map((item, i) => (
            <div key={item.name} ref={(el) => { tags.current[i] = el }} className="absolute left-0 top-0 w-28 pt-4 text-center opacity-0 sm:w-48">
              <p className="leading-tight max-sm:text-base sm:text-lg">{item.name}</p>
              <p className="mt-1.5">
                <span className="sr-only">From ₹{item.before} to ₹{item.after}</span>
                <span ref={(el) => { prices.current[i] = el }} aria-hidden="true"
                  className="inline-block rounded-lg bg-sticker px-2.5 text-2xl font-semibold tabular-nums sm:text-4xl">₹{item.before}</span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
