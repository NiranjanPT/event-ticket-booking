import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { sessionStore } from '../features/auth/session-store'
import { server } from './msw-server'

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

// Testing Library only unmounts automatically when Vitest globals are on; they are off here.
afterEach(() => {
  cleanup()
  server.resetHandlers()
  sessionStore.clear()
  localStorage.clear()
})

afterAll(() => {
  server.close()
})
