import 'maplibre-gl/dist/maplibre-gl.css'
import { LngLatBounds, Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef, useState } from 'react'
import { mapStyle } from '../lib/mapStyle'
import { rupees, type Bakery, type Point } from '../lib/shop'

setWorkerUrl(workerUrl) // served from our own site, so the security policy can stay strict

type Pin = { marker: Marker; button: HTMLButtonElement }

/** The map with one yellow price pin for each bakery. Loaded only when someone opens it. */
export default function BakeryMap({ bakeries, chosen, onChoose, me }: {
  bakeries: Bakery[]
  chosen: string | undefined
  onChoose: (id: string) => void
  me: Point | null
}) {
  const box = useRef<HTMLDivElement>(null)
  const pins = useRef<Record<string, Pin>>({})
  const choose = useRef(onChoose)
  choose.current = onChoose
  const [map, setMap] = useState<Map>()
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let made: Map
    try {
      made = new Map({
        container: box.current!,
        style: mapStyle,
        center: [77.5946, 12.9716], // Bengaluru
        zoom: 11,
        maxZoom: 18,
        cooperativeGestures: true, // one finger scrolls the page, two fingers move the map
        dragRotate: false,
        pitchWithRotate: false,
      })
    } catch {
      setProblem('This browser cannot show the map. The list has the same deals.')
      return
    }
    made.touchZoomRotate.disableRotation()
    made.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    let drawn = false
    made.on('error', () => {
      if (!drawn) setProblem('The streets did not load. The bakeries and prices are still correct.')
    })
    made.on('sourcedata', (event) => {
      if (event.tile?.state !== 'loaded') return
      drawn = true
      setProblem('')
    })
    setMap(made)
    return () => {
      pins.current = {}
      made.remove()
    }
  }, [])

  // Add, move and remove pins as bakeries start and stop selling.
  useEffect(() => {
    if (!map) return
    for (const [id, pin] of Object.entries(pins.current)) {
      if (bakeries.some((bakery) => bakery.id === id)) continue
      pin.marker.remove()
      delete pins.current[id]
    }
    for (const bakery of bakeries) {
      let pin = pins.current[bakery.id]
      if (!pin) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'map-pin'
        button.append(document.createElement('span'))
        button.addEventListener('click', () => choose.current(bakery.id))
        const marker = new Marker({ element: button, anchor: 'bottom' })
          .setLngLat([bakery.longitude, bakery.latitude]).addTo(map)
        pin = pins.current[bakery.id] = { marker, button }
      }
      const lowest = rupees(Math.min(...bakery.deals.map((deal) => deal.sale_price_paise)))
      pin.marker.setLngLat([bakery.longitude, bakery.latitude])
      pin.button.firstElementChild!.textContent = lowest
      pin.button.setAttribute('aria-label', `${bakery.name}, food from ${lowest}`)
      pin.button.setAttribute('aria-pressed', String(bakery.id === chosen))
    }
  }, [map, bakeries, chosen])

  useEffect(() => {
    if (!map || !me) return
    const dot = document.createElement('div')
    dot.className = 'map-me'
    const marker = new Marker({ element: dot }).setLngLat([me.longitude, me.latitude]).addTo(map)
    dot.setAttribute('role', 'img')
    dot.setAttribute('aria-label', 'You are here')
    return () => {
      marker.remove()
    }
  }, [map, me])

  // Fit everything in view at the start, and again when they share their location. Not on
  // every refresh, because that would pull the map away from someone who is looking around.
  const ready = bakeries.length > 0
  useEffect(() => {
    if (!map || !ready) return
    const all = new LngLatBounds()
    for (const bakery of bakeries) all.extend([bakery.longitude, bakery.latitude])
    if (me) all.extend([me.longitude, me.latitude])
    map.fitBounds(all, { padding: { top: 90, right: 70, bottom: 50, left: 70 }, maxZoom: 14, duration: 800 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, me, ready])

  // Bring the chosen bakery into view if it is off the edge.
  useEffect(() => {
    const bakery = bakeries.find((one) => one.id === chosen)
    if (!map || !bakery || map.isMoving()) return
    const place: [number, number] = [bakery.longitude, bakery.latitude]
    if (!map.getBounds().contains(place)) map.easeTo({ center: place })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, chosen])

  return (
    <div className="relative h-full">
      <div ref={box} className="h-full" role="region" aria-label="Map of bakeries" />
      {problem && <p role="status" className="absolute inset-x-4 bottom-12 rounded-2xl bg-white px-4 py-2 text-base">{problem}</p>}
    </div>
  )
}
