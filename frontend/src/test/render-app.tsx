import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { Toaster } from 'sonner'
import { AuthProvider } from '../features/auth/auth-provider'
import { type Session, sessionStore } from '../features/auth/session-store'
import { AppRoutes } from '../routes/app-routes'

// The current path and query, so tests can check what a page wrote to the URL.
function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location" hidden>{`${location.pathname}${location.search}`}</output>
}

// Renders the whole app at `route`, signed in as `session` when one is given.
// It mirrors main.tsx, with a MemoryRouter instead of a BrowserRouter and no retries.
export function renderApp({ route = '/', session }: { route?: string; session?: Session } = {}) {
  if (session) sessionStore.save(session)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <AppRoutes />
          <Toaster />
          <LocationProbe />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
