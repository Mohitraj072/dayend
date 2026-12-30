import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { loginLink } from '../auth/guards'
import { api, useApi } from '../lib/api'
import type { Favourite } from '../lib/shop'

/** The bakeries this customer saved. Undefined while loading, and for everyone else. */
export function useFavourites() {
  const { state } = useAuth()
  const isCustomer = state.status === 'signedIn' && state.profile.role === 'customer'
  const { data, setData } = useApi<Favourite[]>(isCustomer ? '/favourites' : null)
  return { favourites: isCustomer ? data : undefined, isCustomer, setData }
}

const Heart = ({ full }: { full: boolean }) => (
  <svg viewBox="0 0 24 24" className={`size-5 transition-transform duration-300 ease-soft ${full ? 'scale-115' : ''}`} aria-hidden="true"
    fill={full ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
    <path d="M12 20.5S3.5 15.6 3.5 9.3A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.5 2.5c0 6.3-8.5 11.2-8.5 11.2Z" />
  </svg>
)

export function FavouriteButton({ shopId }: { shopId: string }) {
  const { state } = useAuth()
  const { pathname } = useLocation()
  const { favourites, isCustomer, setData } = useFavourites()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const look = 'btn btn-plain min-h-11 gap-2 px-5'

  if (state.status === 'signedOut') {
    return <Link className={look} to={loginLink(pathname)}><Heart full={false} />Log in to save this bakery</Link>
  }
  if (!isCustomer) return null
  const saved = favourites?.some((one) => one.id === shopId) ?? false

  async function toggle() {
    setBusy(true)
    setError('')
    try {
      setData(await api<Favourite[]>(`/bakeries/${shopId}/favourite`, 'PUT', { is_favourite: !saved }))
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <div>
      <button className={`${look} disabled:opacity-60`} disabled={busy || !favourites} onClick={toggle}>
        <Heart full={saved} />{saved ? 'Remove from favourites' : 'Add to favourites'}
      </button>
      {error && <p role="alert" className="mt-2 font-semibold text-alarm">{error}</p>}
    </div>
  )
}
