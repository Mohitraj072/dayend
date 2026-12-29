import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Choice } from '../components/Choice'
import { Field } from '../components/Field'
import { FormPage } from '../components/FormPage'
import { supabase } from '../lib/supabase'

const roles = [
  { value: 'customer', title: 'I want to buy food', text: 'Find deals and pick them up' },
  { value: 'owner', title: 'I run a bakery', text: 'Sell what is left at closing' },
] as const

export function SignUp() {
  const [params] = useSearchParams()
  const [role, setRole] = useState<'customer' | 'owner'>(params.get('role') === 'owner' ? 'owner' : 'customer')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (name.trim().length < 2) return setError('Enter your name.')
    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim(), role } },
    })
    setBusy(false)
    if (error) {
      setError(
        error.code === 'user_already_exists'
          ? 'This email already has an account. Log in instead.'
          : error.message,
      )
    } else if (!data.session) {
      setCheckEmail(true)
    }
    // With a session, AuthProvider notices the login and opens the right page.
  }

  if (checkEmail) {
    return (
      <main className="mx-auto max-w-md px-5 py-16" role="status">
        <h1 className="text-4xl">Check your email</h1>
        <p className="mt-3">Open the link we sent to {email} to finish creating your account.</p>
      </main>
    )
  }

  return (
    <FormPage>
      <h1 className="text-5xl sm:text-6xl">Create your account</h1>
      <form className="mt-7 space-y-5" onSubmit={submit}>
        <Choice name="role" legend="What brings you here?" options={[...roles]} value={role} onChange={setRole} />
        <Field label="Your name" autoComplete="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters"
          value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p role="alert" className="font-semibold text-alarm">{error}</p>}
        <button className="btn btn-main w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="mt-6">Already have an account? <Link className="link" to={params.get('next') ? `/login?next=${encodeURIComponent(params.get('next')!)}` : '/login'}>Log in</Link></p>
    </FormPage>
  )
}
