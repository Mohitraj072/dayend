type Result = { razorpay_payment_id: string; razorpay_signature: string }
type Checkout = { open: () => void }

declare global {
  interface Window {
    Razorpay?: new (options: object) => Checkout
  }
}

let script: Promise<void> | undefined

function loadScript() {
  script ??= new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = 'https://checkout.razorpay.com/v1/checkout.js'
    tag.onload = () => resolve()
    tag.onerror = () => {
      script = undefined // allow another try
      reject(new Error('The payment window did not load. Check your internet connection and try again.'))
    }
    document.head.append(tag)
  })
  return script
}

/** Opens Razorpay's own window. Card and UPI details never touch DayEnd. Null means it was closed. */
export async function openRazorpay(keyId: string, orderId: string, amountPaise: number, title: string): Promise<Result | null> {
  await loadScript()
  return new Promise((resolve) => {
    new window.Razorpay!({
      key: keyId,
      order_id: orderId,
      amount: amountPaise,
      currency: 'INR',
      name: 'DayEnd',
      description: title,
      theme: { color: '#3b1030' },
      handler: (result: Result) => resolve(result),
      modal: { ondismiss: () => resolve(null) },
    }).open()
  })
}
