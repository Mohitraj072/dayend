import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { HOME, safeNext } from '../auth/guards'
import { supabase } from '../lib/supabase'

/** One click opens a private, temporary account. No email or password. */
export function TryDemo() {
  const { state } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState<'customer' | 'owner' | null>(null)
  const [error, setError] = useState('')
  if (state.status !== 'signedOut' && !busy) return null

  async function open(role: 'customer' | 'owner') {
    setBusy(role)
    setError('')
    const { error } = await supabase.auth.signInAnonymously({ options: { data: { role, full_name: 'Demo visitor' } } })
    if (error) {
      setError(
        error.code === 'over_request_rate_limit'
          ? 'Too many demos were opened from your network. Try again in an hour, or sign up.'
          : 'The demo did not open. Try again in a minute, or sign up.',
      )
      setBusy(null)
      return
    }
    // A customer goes back to the food or bakery they were looking at.
    navigate((role === 'customer' && safeNext(params)) || HOME[role])
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-main" disabled={busy !== null} onClick={() => open('customer')}>
          {busy === 'customer' ? 'Opening…' : 'Try as a customer'}
        </button>
        <button className="btn btn-plain" disabled={busy !== null} onClick={() => open('owner')}>
          {busy === 'owner' ? 'Opening…' : 'Try as a bakery'}
        </button>
      </div>
      {error && <p role="alert" className="mt-3 font-semibold text-alarm">{error}</p>}
    </div>
  )
}
