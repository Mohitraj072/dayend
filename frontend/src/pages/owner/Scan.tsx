import jsQR from 'jsqr'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Field } from '../../components/Field'
import { api } from '../../lib/api'
import type { ShopOrder } from '../../lib/shop'

/** Shows the camera and reports the first QR code it reads. */
function Camera({ onCode, onError }: { onCode: (text: string) => void; onError: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setInterval> | undefined
    let stopped = false
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })!

    function look() {
      const v = video.current
      if (!v || v.readyState < v.HAVE_ENOUGH_DATA) return
      const scale = Math.min(1, 640 / v.videoWidth)
      canvas.width = v.videoWidth * scale
      canvas.height = v.videoHeight * scale
      context.drawImage(v, 0, 0, canvas.width, canvas.height)
      const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
      const found = jsQR(data, width, height, { inversionAttempts: 'dontInvert' })
      if (found?.data) {
        clearInterval(timer)
        onCode(found.data)
      }
    }

    async function begin() {
      try {
        if (!navigator.mediaDevices) throw new Error()
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stopped) return stream.getTracks().forEach((track) => track.stop())
        video.current!.srcObject = stream
        await video.current!.play()
        timer = setInterval(look, 200)
      } catch {
        if (!stopped) onError('We could not open the camera. Allow the camera for this site, or type the code below.')
      }
    }
    void begin()

    return () => {
      stopped = true
      clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [onCode, onError])

  return <video ref={video} muted playsInline aria-label="Camera view" className="aspect-square w-full rounded-lg bg-plum object-cover" />
}

export function Scan() {
  const [camera, setCamera] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<ShopOrder | null>(null)

  const collect = useCallback(async (value: string) => {
    setCamera(false)
    setError('')
    setBusy(true)
    try {
      setDone(await api<ShopOrder>('/shop/collect', 'POST', { code: value }))
      setCode('')
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }, [])

  const cameraFailed = useCallback((message: string) => {
    setCamera(false)
    setError(message)
  }, [])

  if (done) {
    return (
      <main className="mx-auto max-w-md px-5 py-12" role="status">
        <h1 className="text-4xl">Hand over the food</h1>
        <div className="mt-6 rounded-lg bg-leaf px-6 py-7 text-white">
          <p className="font-display text-3xl font-bold leading-tight">{done.quantity} × {done.title}</p>
          <p className="mt-2 text-xl">For {done.customer_name || 'the customer'}. Already paid.</p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button className="btn btn-main" onClick={() => setDone(null)}>Scan another</button>
          <Link className="btn btn-plain" to="/shop">Back to my bakery</Link>
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-md px-5 py-10">
      <Link className="font-semibold underline" to="/shop">My bakery</Link>
      <h1 className="mt-4 text-4xl">Scan pickup code</h1>
      <div className="mt-6">
        {camera ? (
          <>
            <Camera onCode={collect} onError={cameraFailed} />
            <button className="btn btn-plain mt-3" onClick={() => setCamera(false)}>Close camera</button>
          </>
        ) : (
          <button className="btn btn-main w-full" disabled={busy} onClick={() => { setError(''); setCamera(true) }}>
            {busy ? 'Checking…' : 'Open camera'}
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg border-2 border-alarm px-4 py-3 font-semibold text-alarm">{error}</p>}
      <form className="mt-8 space-y-4 border-t-2 border-box pt-6" onSubmit={(e: FormEvent) => { e.preventDefault(); void collect(code) }}>
        <Field label="Or type the code" placeholder="A1B2 C3D4" autoComplete="off" autoCapitalize="characters" spellCheck={false}
          required maxLength={40} value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn btn-plain" disabled={busy}>Check code</button>
      </form>
    </main>
  )
}
