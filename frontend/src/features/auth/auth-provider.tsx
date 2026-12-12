import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect, useMemo, useSyncExternalStore } from 'react'
import { login as loginRequest } from '../../api/auth'
import type { LoginRequest } from '../../api/types'
import { AuthContext, type AuthState } from './auth-context'
import { sessionStore } from './session-store'

export function AuthProvider({ children }: { children: ReactNode }) {
  const session = useSyncExternalStore(sessionStore.subscribe, sessionStore.get)
  const queryClient = useQueryClient()

  // Whenever the session ends (logout, or a 401 in the HTTP client), drop every cached query, so
  // the next person to sign in on this browser never sees the previous user's data.
  useEffect(
    () =>
      sessionStore.subscribe(() => {
        if (sessionStore.get() === null) queryClient.clear()
      }),
    [queryClient],
  )

  const auth = useMemo<AuthState>(
    () => ({
      user: session?.user ?? null,
      async login(credentials: LoginRequest) {
        const { token, user } = await loginRequest(credentials)
        sessionStore.save({ token, user })
      },
      logout: () => sessionStore.clear(),
    }),
    [session],
  )

  return <AuthContext value={auth}>{children}</AuthContext>
}
