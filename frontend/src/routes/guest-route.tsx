import { type Location, Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../features/auth/auth-context'

// ProtectedRoute stores the page a visitor was sent away from as `from`.
function destinationFrom(state: unknown): Partial<Location> | string {
  if (typeof state === 'object' && state !== null && 'from' in state) {
    const from = state.from as Partial<Location> | undefined
    if (typeof from?.pathname === 'string') return from
  }
  return '/'
}

// Login and register are for visitors. A signed-in user goes on to the page they were sent away
// from, or to the events. This guard is also what moves the user on right after logging in, so the
// login page itself never navigates.
export function GuestRoute() {
  const { user } = useAuth()
  const location = useLocation()
  if (user !== null) return <Navigate to={destinationFrom(location.state)} replace />
  return <Outlet />
}
