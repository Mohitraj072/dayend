import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '../lib/api'
import { supabase } from '../lib/supabase'

export type Role = 'customer' | 'owner' | 'admin'
export type Profile = { id: string; full_name: string; role: Role; is_demo: boolean }

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; profile: Profile }
  | { status: 'error'; message: string }

type Auth = { state: AuthState; retry: () => void; logOut: () => Promise<void> }

const AuthContext = createContext<Auth | null>(null)

/** Knows who is logged in, and shares it with every page. */
export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined = still checking, null = logged out
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session === undefined ? undefined : (session?.user.id ?? null)

  useEffect(() => {
    if (userId === undefined) return
    if (userId === null) {
      setState({ status: 'signedOut' })
      return
    }
    let cancelled = false
    setState({ status: 'loading' })
    api<Profile>('/me')
      .then((profile) => !cancelled && setState({ status: 'signedIn', profile }))
      .catch((error: Error) => !cancelled && setState({ status: 'error', message: error.message }))
    return () => {
      cancelled = true
    }
  }, [userId, attempt])

  const auth: Auth = {
    state,
    retry: () => setAttempt((n) => n + 1),
    logOut: async () => {
      await supabase.auth.signOut({ scope: 'local' })
    },
  }
  return <AuthContext value={auth}>{children}</AuthContext>
}

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside AuthProvider')
  return auth
}
