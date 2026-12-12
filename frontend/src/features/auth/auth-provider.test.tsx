import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { aBooking, aSession, aToken, aUser } from '../../test/fixtures'
import { recordRequests } from '../../test/record-requests'
import { useAuth } from './auth-context'
import { AuthProvider } from './auth-provider'
import { sessionStore } from './session-store'

function renderAuth() {
  const queryClient = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  )
  return { queryClient, ...renderHook(() => useAuth(), { wrapper }) }
}

describe('AuthProvider', () => {
  it('starts logged out when there is no session', () => {
    const { result } = renderAuth()

    expect(result.current.user).toBeNull()
  })

  it('exposes the user of a stored session', () => {
    const session = aSession()
    sessionStore.save(session)

    const { result } = renderAuth()

    expect(result.current.user).toEqual(session.user)
  })

  it('login() sends the credentials and keeps the returned token and user', async () => {
    const token = aToken()
    const user = aUser()
    const seen = recordRequests(() => HttpResponse.json({ token, user }))
    const { result } = renderAuth()

    await act(() => result.current.login({ email: 'asha@example.com', password: 'secret-pass' }))

    expect(seen[0]).toMatchObject({ path: '/api/auth/login', body: { email: 'asha@example.com', password: 'secret-pass' } })
    expect(sessionStore.get()).toEqual({ token, user })
    expect(result.current.user).toEqual(user)
  })

  it('login() rejects with the API error and stays logged out', async () => {
    recordRequests(() =>
      HttpResponse.json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } }, { status: 401 }),
    )
    const { result } = renderAuth()

    await act(() =>
      expect(result.current.login({ email: 'asha@example.com', password: 'wrong' })).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
      }),
    )

    expect(result.current.user).toBeNull()
  })

  it("logout() ends the session and forgets the previous user's cached data", () => {
    sessionStore.save(aSession())
    const { result, queryClient } = renderAuth()
    queryClient.setQueryData(['bookings'], [aBooking()])

    act(() => result.current.logout())

    expect(result.current.user).toBeNull()
    expect(sessionStore.get()).toBeNull()
    expect(queryClient.getQueryData(['bookings'])).toBeUndefined()
  })

  it('follows a session ended outside React (a 401 in the HTTP client)', async () => {
    sessionStore.save(aSession())
    const { result, queryClient } = renderAuth()
    queryClient.setQueryData(['bookings'], [aBooking()])

    act(() => sessionStore.clear())

    await waitFor(() => expect(result.current.user).toBeNull())
    expect(queryClient.getQueryData(['bookings'])).toBeUndefined()
  })

  it('useAuth() outside an AuthProvider fails loudly', () => {
    expect(() => renderHook(() => useAuth())).toThrow('useAuth must be used inside <AuthProvider>')
  })
})
