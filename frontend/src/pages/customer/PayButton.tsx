import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api'
import { openRazorpay } from '../../lib/razorpay'
import { rupees, type Order } from '../../lib/shop'

type Started = { provider: 'razorpay' | 'demo'; key_id: string | null; gateway_order: string; amount_paise: number }
type Proof = { payment_id: string; signature: string }

/** Stands in for Razorpay's window when no Razorpay keys are set. */
function DemoWindow({ amount, onPay, onClose }: { amount: number; onPay: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="demo-title"
      className="m-auto w-[min(24rem,calc(100%-2.5rem))] rounded-lg bg-white p-6 text-plum">
      <h2 id="demo-title" className="text-3xl">Demo payment</h2>
      <p className="mt-2">This is a student project. No money moves, and you do not need a card or UPI.</p>
      <p className="mt-4 font-display text-4xl font-bold">{rupees(amount)}</p>
      <div className="mt-5 grid gap-3">
        <button className="btn btn-main" onClick={onPay}>Pay {rupees(amount)}</button>
        <button className="btn btn-plain" onClick={() => dialog.current?.close()}>Go back without paying</button>
      </div>
    </dialog>
  )
}

export function PayButton({ order, onPaid, onProblem }: {
  order: Order
  onPaid: (order: Order) => void
  onProblem: (message: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [demo, setDemo] = useState<Started | null>(null)
  const path = `/orders/${order.id}`

  /** Send the proof to our server, which checks the signature before marking the order paid. */
  async function verify(getProof: () => Promise<Proof>) {
    setBusy(true)
    try {
      onPaid(await api<Order>(`${path}/verify`, 'POST', await getProof()))
    } catch (e) {
      onProblem((e as Error).message)
      setBusy(false)
    }
  }

  async function start() {
    setBusy(true)
    onProblem('')
    try {
      const started = await api<Started>(`${path}/pay`, 'POST')
      if (started.provider === 'demo') {
        setDemo(started)
        return
      }
      const result = await openRazorpay(started.key_id!, started.gateway_order, started.amount_paise, order.title)
      if (result) {
        await verify(async () => ({ payment_id: result.razorpay_payment_id, signature: result.razorpay_signature }))
      } else {
        setBusy(false)
      }
    } catch (e) {
      onProblem((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <>
      <button className="btn btn-main" disabled={busy} onClick={start}>
        {busy ? 'Paying…' : `Pay ${rupees(order.total_paise)}`}
      </button>
      {demo && (
        <DemoWindow
          amount={demo.amount_paise}
          onPay={() => {
            setDemo(null)
            void verify(() => api<Proof>(`${path}/demo-pay`, 'POST'))
          }}
          onClose={() => {
            setDemo(null)
            setBusy(false)
          }}
        />
      )}
    </>
  )
}
