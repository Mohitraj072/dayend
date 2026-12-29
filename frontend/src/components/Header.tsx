import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { HOME } from '../auth/guards'

export function Header() {
  const { state, logOut } = useAuth()
  const signedIn = state.status === 'signedIn'
  return (
    <header className="bg-plum text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
        <Link
          to={signedIn ? HOME[state.profile.role] : '/'}
          className="font-display text-2xl font-bold focus-visible:outline-white"
        >
          DayEnd
        </Link>
        <nav className="flex items-center gap-4 whitespace-nowrap text-base sm:gap-6 font-semibold">
          {(state.status === 'signedOut' || (signedIn && state.profile.role === 'customer')) && (
            <Link className="py-2 hover:underline focus-visible:outline-white" to="/deals">Deals</Link>
          )}
          {signedIn && state.profile.role === 'customer' && (
            <Link className="py-2 hover:underline focus-visible:outline-white" to="/orders">My orders</Link>
          )}
          {signedIn && (
            <button className="min-h-11 hover:underline focus-visible:outline-white" onClick={logOut}>
              {state.profile.is_demo ? 'Leave demo' : 'Log out'}
            </button>
          )}
          {state.status === 'signedOut' && (
            <>
              <Link className="py-2 hover:underline focus-visible:outline-white" to="/login">Log in</Link>
              <Link className="rounded-lg bg-sticker px-4 py-2 text-plum focus-visible:outline-white" to="/signup">
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
