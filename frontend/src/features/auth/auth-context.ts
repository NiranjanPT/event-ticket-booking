import { createContext, useContext } from 'react'
import type { LoginRequest, User } from '../../api/types'

export interface AuthState {
  user: User | null
  login(credentials: LoginRequest): Promise<void>
  logout(): void
}

// Kept apart from AuthProvider so that file exports only a component (react-refresh).
export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const auth = useContext(AuthContext)
  if (auth === null) throw new Error('useAuth must be used inside <AuthProvider>')
  return auth
}
