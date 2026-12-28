import { Link, Route, Routes } from 'react-router'
import { GuestOnly, RequireRole } from './auth/guards'
import { Header } from './components/Header'
import { Home } from './pages/Home'
import { Landing } from './pages/Landing'
import { Login } from './pages/Login'
import { SignUp } from './pages/SignUp'

function NotFound() {
  return (
    <main className="mx-auto max-w-md px-5 py-20">
      <h1 className="text-4xl">This page does not exist</h1>
      <Link className="btn btn-main mt-6" to="/">Go to DayEnd</Link>
    </main>
  )
}

export function App() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<SignUp />} />
        </Route>
        <Route element={<RequireRole role="customer" />}>
          <Route path="/deals" element={<Home role="customer" />} />
        </Route>
        <Route element={<RequireRole role="owner" />}>
          <Route path="/shop" element={<Home role="owner" />} />
        </Route>
        <Route element={<RequireRole role="admin" />}>
          <Route path="/admin" element={<Home role="admin" />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  )
}
