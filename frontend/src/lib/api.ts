import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

/** Call our Flask API with the login token attached. */
export async function api<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const { data: auth } = await supabase.auth.getSession()
  const headers: Record<string, string> = {}
  if (auth.session) headers.Authorization = `Bearer ${auth.session.access_token}`
  if (data !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${BASE}/api${path}`, {
      method,
      headers,
      body: data === undefined ? undefined : JSON.stringify(data),
    })
  } catch {
    throw new Error('We could not reach DayEnd. Check your internet connection and try again.')
  }

  const body = await response.json().catch(() => undefined)
  if (!response.ok || body === undefined) {
    throw new Error(body?.error ?? 'DayEnd is not responding. Try again in a minute.')
  }
  return body as T
}

/** Load something when a page opens. `data` is undefined until it arrives. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (path === null) return
    let cancelled = false
    setError('')
    api<T>(path)
      .then((result) => !cancelled && setData(result))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [path, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  return { data, error, reload, setData }
}
