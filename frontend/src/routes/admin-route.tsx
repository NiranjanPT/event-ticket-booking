import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../features/auth/auth-context'

// Sits inside ProtectedRoute, so the user is signed in here. The API still answers 403 to a
// user (SPEC section 2); this only keeps the page out of reach.
export function AdminRoute() {
  const { user } = useAuth()
  if (user?.role !== 'admin') return <Navigate to="/" replace />
  return <Outlet />
}
