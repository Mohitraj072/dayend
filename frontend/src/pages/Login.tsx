import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { TryDemo } from '../components/TryDemo'
import { Field } from '../components/Field'
import { FormPage } from '../components/FormPage'
import { supabase } from '../lib/supabase'

export function Login() {
  const { search } = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) {
      setError(
        error.code === 'invalid_credentials'
          ? 'That email and password do not match. Check both and try again.'
          : error.message,
      )
    }
    // On success, AuthProvider notices the login and opens the right page.
  }

  return (
    <FormPage>
      <h1 className="text-5xl sm:text-6xl">Log in</h1>
      <form className="mt-7 space-y-5" onSubmit={submit}>
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p role="alert" className="font-semibold text-alarm">{error}</p>}
        <button className="btn btn-main w-full" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="mt-6">New to DayEnd? <Link className="link" to={`/signup${search}`}>Create an account</Link></p>
      <section className="mt-8 border-t border-line pt-6">
        <h2 className="text-2xl">Just looking?</h2>
        <p className="mb-4 mt-1">Open a private demo account. No email needed.</p>
        <TryDemo />
      </section>
    </FormPage>
  )
}
