import { lazy, Suspense } from 'react'
import { Link, Route, Routes } from 'react-router'
import { GuestOnly, RequireRole } from './auth/guards'
import { Header } from './components/Header'
import { Loading } from './components/Loading'
import { Home } from './pages/Home'
import { Landing } from './pages/Landing'
import { Login } from './pages/Login'
import { SignUp } from './pages/SignUp'

// Owner pages are downloaded only when an owner opens them.
const ShopHome = lazy(() => import('./pages/owner/ShopHome').then((m) => ({ default: m.ShopHome })))
const ItemForm = lazy(() => import('./pages/owner/ItemForm').then((m) => ({ default: m.ItemForm })))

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
      <Suspense fallback={<Loading error="" retry={() => {}} />}>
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
            <Route path="/shop" element={<ShopHome />} />
            <Route path="/shop/items/new" element={<ItemForm />} />
            <Route path="/shop/items/:id" element={<ItemForm />} />
          </Route>
          <Route element={<RequireRole role="admin" />}>
            <Route path="/admin" element={<Home role="admin" />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  )
}
