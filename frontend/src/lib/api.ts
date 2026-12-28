import { supabase } from './supabase'

const BASE = import.meta.env.VITE_API_URL ?? ''

/** Call our Flask API with the login token attached. */
export async function api<T>(path: string): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const headers: Record<string, string> = {}
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`

  let response: Response
  try {
    response = await fetch(`${BASE}/api${path}`, { headers })
  } catch {
    throw new Error('We could not reach DayEnd. Check your internet connection and try again.')
  }

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(body?.error ?? 'DayEnd is not responding. Try again in a minute.')
  }
  return body as T
}
