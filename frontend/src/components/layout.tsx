import { useId, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../features/auth/auth-context'
import { CloseIcon, MenuIcon } from './ui/icons'
import { Logo } from './logo'

function navLinkClass({ isActive }: { isActive: boolean }): string {
  const base = 'block rounded-lg px-3 py-2 text-sm font-medium transition'
  return isActive ? `${base} bg-indigo-50 text-indigo-700` : `${base} text-slate-600 hover:bg-slate-100 hover:text-slate-900`
}

// The frame around every signed-in page. Login and register have no navbar. Below md the links
// fold behind a Menu button; it is one list, shown or hidden with CSS, so there are never two copies.
export function Layout() {
  const { user, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const linksId = useId()
  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <nav aria-label="Main" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Logo />
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls={linksId}
            onClick={() => setMenuOpen(!menuOpen)}
            className="ml-auto rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          >
            {menuOpen ? <CloseIcon className="h-6 w-6" /> : <MenuIcon className="h-6 w-6" />}
            <span className="sr-only">Menu</span>
          </button>
          <div
            id={linksId}
            className={`${menuOpen ? 'flex' : 'hidden'} w-full flex-col gap-1 border-t border-slate-100 pt-2 md:flex md:w-auto md:flex-1 md:flex-row md:items-center md:border-0 md:pt-0`}
          >
            <NavLink to="/" end className={navLinkClass} onClick={closeMenu}>
              Events
            </NavLink>
            <NavLink to="/bookings" className={navLinkClass} onClick={closeMenu}>
              My Bookings
            </NavLink>
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={navLinkClass} onClick={closeMenu}>
                Admin
              </NavLink>
            )}
            <div className="mt-2 flex items-center justify-between gap-4 border-t border-slate-100 pt-3 md:mt-0 md:ml-auto md:border-0 md:pt-0">
              <span className="flex items-center gap-2 text-sm text-slate-600">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700"
                >
                  {user?.name.charAt(0).toUpperCase()}
                </span>
                {user?.name}
              </span>
              <button
                type="button"
                onClick={logout}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Log out
              </button>
            </div>
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  )
}
