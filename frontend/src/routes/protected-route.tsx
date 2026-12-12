import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../features/auth/auth-context'

// Every page but login, register and 404 needs a signed-in user (the API protects them all, A-1).
// `from` lets the login page send the user back where they were going.
export function ProtectedRoute() {
  const { user } = useAuth()
  const location = useLocation()
  if (user === null) return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}
