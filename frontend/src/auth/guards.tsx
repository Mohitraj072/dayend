import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router'
import { Loading } from '../components/Loading'
import { useAuth, type Role } from './AuthProvider'

export const HOME: Record<Role, string> = { customer: '/deals', owner: '/shop', admin: '/admin' }

/** The login page, which brings the person back here afterwards. */
export const loginLink = (path: string) => `/login?next=${encodeURIComponent(path)}`

/** Where to go after logging in. Only addresses inside DayEnd, never a link to another website. */
export function safeNext(params: URLSearchParams) {
  const next = params.get('next')
  return next !== null && /^\/[a-z0-9]/i.test(next) ? next : null
}

function Waiting() {
  const { state, retry, logOut } = useAuth()
  if (state.status === 'error') {
    return (
      <main className="mx-auto max-w-lg px-5 py-20" role="alert">
        <h1 className="text-3xl">We could not open your account</h1>
        <p className="mt-3">{state.message}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button className="btn btn-main" onClick={retry}>Try again</button>
          <button className="btn btn-plain" onClick={logOut}>Log out</button>
        </div>
      </main>
    )
  }
  return <Loading error="" retry={retry} />
}

/**
 * Shows a page only to the right kind of user. This is for convenience;
 * the real protection is in the backend, which checks every request.
 */
export function RequireRole({ role }: { role: Role }) {
  const { state } = useAuth()
  const { pathname } = useLocation()
  if (state.status === 'signedOut') return <Navigate to={loginLink(pathname)} replace />
  if (state.status !== 'signedIn') return <Waiting />
  if (state.profile.role !== role) return <Navigate to={HOME[state.profile.role]} replace />
  return <Outlet />
}

/** Login and sign-up pages: people already logged in go to their own home. */
export function GuestOnly() {
  const { state } = useAuth()
  const [params] = useSearchParams()
  if (state.status === 'signedIn') {
    return <Navigate to={safeNext(params) ?? HOME[state.profile.role]} replace />
  }
  if (state.status !== 'signedOut') return <Waiting />
  return <Outlet />
}
