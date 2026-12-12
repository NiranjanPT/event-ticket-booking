import { Route, Routes } from 'react-router'
import { Layout } from '../components/layout'
import { AdminPage } from '../features/admin/admin-page'
import { LoginPage } from '../features/auth/login-page'
import { RegisterPage } from '../features/auth/register-page'
import { MyBookingsPage } from '../features/bookings/my-bookings-page'
import { EventsPage } from '../features/events/events-page'
import { AdminRoute } from './admin-route'
import { GuestRoute } from './guest-route'
import { NotFoundPage } from './not-found-page'
import { ProtectedRoute } from './protected-route'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<EventsPage />} />
          <Route path="bookings" element={<MyBookingsPage />} />
          <Route element={<AdminRoute />}>
            <Route path="admin" element={<AdminPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
