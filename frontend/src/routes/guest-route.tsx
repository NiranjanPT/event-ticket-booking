import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../features/auth/auth-context'

// Login and register are for visitors; a signed-in user goes to the events.
export function GuestRoute() {
  const { user } = useAuth()
  if (user !== null) return <Navigate to="/" replace />
  return <Outlet />
}
