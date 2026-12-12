import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../features/auth/auth-context'

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return isActive ? 'font-semibold text-indigo-700' : 'text-slate-600 hover:text-slate-900'
}

// The frame around every signed-in page. Login and register have no navbar.
export function Layout() {
  const { user, logout } = useAuth()

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <nav aria-label="Main" className="mx-auto flex max-w-5xl items-center gap-6 px-6 py-3">
          <NavLink to="/" end className={navLinkClass}>
            Events
          </NavLink>
          <NavLink to="/bookings" className={navLinkClass}>
            My Bookings
          </NavLink>
          {user?.role === 'admin' && (
            <NavLink to="/admin" className={navLinkClass}>
              Admin
            </NavLink>
          )}
          <span className="ml-auto text-sm text-slate-600">{user?.name}</span>
          <button
            type="button"
            onClick={logout}
            className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-700 hover:bg-slate-100"
          >
            Log out
          </button>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}
