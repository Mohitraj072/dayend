import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { HOME } from '../auth/guards'

export function Header() {
  const { state, logOut } = useAuth()
  const home = useLocation().pathname === '/'
  // On the home page the food floats behind the header, until the 3D part has scrolled past.
  const [past, setPast] = useState(false)
  useEffect(() => {
    if (!home) return
    const check = () => setPast(scrollY > innerHeight * 2.35)
    check()
    addEventListener('scroll', check, { passive: true })
    return () => removeEventListener('scroll', check)
  }, [home])
  const signedIn = state.status === 'signedIn'
  const shopping = state.status === 'signedOut' || (signedIn && state.profile.role === 'customer')
  const item = 'grid min-h-11 place-items-center underline-offset-8 decoration-2 hover:underline aria-[current=page]:underline'
  return (
    <header className={`sticky top-0 z-20 h-16 [view-transition-name:header] ${home && !past ? 'bg-linear-to-b from-white to-transparent' : 'bg-white/85 backdrop-blur-xl'}`}>
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-5">
        <Link to={signedIn ? HOME[state.profile.role] : '/'} viewTransition className="text-2xl font-bold sm:text-[1.65rem] tracking-tight [font-stretch:115%]">
          DayEnd
        </Link>
        <nav className="flex items-center gap-3 whitespace-nowrap text-base font-semibold sm:gap-7 sm:text-[1.0625rem]">
          {shopping && <NavLink className={item} to="/deals" viewTransition>Deals</NavLink>}
          {signedIn && state.profile.role === 'customer' && <NavLink className={item} to="/orders" viewTransition>My orders</NavLink>}
          {signedIn && state.profile.role === 'owner' && (
            <>
              {/* No room on phones, where the DayEnd name leads to the same page. */}
              <NavLink className={`${item} max-sm:hidden`} to="/shop" end viewTransition>Bakery</NavLink>
              <NavLink className={item} to="/shop/sales" viewTransition>Sales</NavLink>
              <NavLink className={item} to="/shop/forecast" viewTransition>Forecast</NavLink>
            </>
          )}
          {signedIn && (
            <button className={item} onClick={logOut}>{state.profile.is_demo ? 'Leave demo' : 'Log out'}</button>
          )}
          {state.status === 'signedOut' && (
            <>
              <NavLink className={item} to="/login" viewTransition>Log in</NavLink>
              <Link className="btn btn-main min-h-11 px-5" to="/signup" viewTransition>Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
