import { Navigate, Outlet } from 'react-router'
import { useAuth, type Role } from './AuthProvider'

export const HOME: Record<Role, string> = { customer: '/deals', owner: '/shop', admin: '/admin' }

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
  return <main className="px-5 py-20 text-center" role="status">Opening DayEnd…</main>
}

/**
 * Shows a page only to the right kind of user. This is for convenience;
 * the real protection is in the backend, which checks every request.
 */
export function RequireRole({ role }: { role: Role }) {
  const { state } = useAuth()
  if (state.status === 'signedOut') return <Navigate to="/login" replace />
  if (state.status !== 'signedIn') return <Waiting />
  if (state.profile.role !== role) return <Navigate to={HOME[state.profile.role]} replace />
  return <Outlet />
}

/** Login and sign-up pages: people already logged in go to their own home. */
export function GuestOnly() {
  const { state } = useAuth()
  if (state.status === 'signedIn') return <Navigate to={HOME[state.profile.role]} replace />
  if (state.status !== 'signedOut') return <Waiting />
  return <Outlet />
}
