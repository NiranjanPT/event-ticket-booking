import { setupServer } from 'msw/node'

// No default handlers: each test declares the API answers it relies on, and any request it didn't
// expect fails the test (onUnhandledFrame: 'error' in setup.ts).
export const server = setupServer()
