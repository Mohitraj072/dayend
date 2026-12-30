import { lazy, Suspense } from 'react'
import { Link, Route, Routes, ScrollRestoration } from 'react-router'
import { GuestOnly, RequireRole } from './auth/guards'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Loading } from './components/Loading'
import { BakeryPage } from './pages/customer/BakeryPage'
import { DealPage } from './pages/customer/DealPage'
import { Deals } from './pages/customer/Deals'
import { Orders } from './pages/customer/Orders'
import { Landing } from './pages/Landing'
import { Login } from './pages/Login'
import { SignUp } from './pages/SignUp'

// These pages are downloaded only when someone opens them.
const OrderPage = lazy(() => import('./pages/customer/OrderPage').then((m) => ({ default: m.OrderPage })))
const AdminHome = lazy(() => import('./pages/AdminHome').then((m) => ({ default: m.AdminHome })))
const ShopHome = lazy(() => import('./pages/owner/ShopHome').then((m) => ({ default: m.ShopHome })))
const ItemForm = lazy(() => import('./pages/owner/ItemForm').then((m) => ({ default: m.ItemForm })))
const SalesPage = lazy(() => import('./pages/owner/SalesPage').then((m) => ({ default: m.SalesPage })))
const ForecastPage = lazy(() => import('./pages/owner/ForecastPage').then((m) => ({ default: m.ForecastPage })))
const Scan = lazy(() => import('./pages/owner/Scan').then((m) => ({ default: m.Scan })))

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
    <div className="flex min-h-svh flex-col">
      <ScrollRestoration />
      <Header />
      <Suspense fallback={<Loading error="" retry={() => {}} />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/deals" element={<Deals />} />
          <Route path="/deals/:id" element={<DealPage />} />
          <Route path="/bakeries/:id" element={<BakeryPage />} />
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<SignUp />} />
          </Route>
          <Route element={<RequireRole role="customer" />}>
            <Route path="/orders" element={<Orders />} />
            <Route path="/orders/:id" element={<OrderPage />} />
          </Route>
          <Route element={<RequireRole role="owner" />}>
            <Route path="/shop" element={<ShopHome />} />
            <Route path="/shop/sales" element={<SalesPage />} />
            <Route path="/shop/forecast" element={<ForecastPage />} />
            <Route path="/shop/scan" element={<Scan />} />
            <Route path="/shop/items/new" element={<ItemForm />} />
            <Route path="/shop/items/:id" element={<ItemForm />} />
          </Route>
          <Route element={<RequireRole role="admin" />}>
            <Route path="/admin" element={<AdminHome />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Footer />
    </div>
  )
}
