import { apiRequest } from './http'
import type { LoginRequest, LoginResponse, RegisterRequest, RegisterResponse } from './types'

// Neither call sends a token: they are how a visitor gets one (register returns none, A-21).
export function register(request: RegisterRequest): Promise<RegisterResponse> {
  return apiRequest('/api/auth/register', { method: 'POST', body: request, auth: false })
}

export function login(request: LoginRequest): Promise<LoginResponse> {
  return apiRequest('/api/auth/login', { method: 'POST', body: request, auth: false })
}
