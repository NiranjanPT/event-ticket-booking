import { act, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { sessionStore } from '../features/auth/session-store'
import { aSession, anAdmin, aUser } from '../test/fixtures'
import { renderApp } from '../test/render-app'
import { stubEmptyPages } from '../test/api-handlers'

const PAGE_HEADINGS = {
  login: 'Log in',
  register: 'Create an account',
  events: 'Upcoming events',
  bookings: 'My bookings',
  admin: 'Admin',
} as const

function expectPage(page: keyof typeof PAGE_HEADINGS) {
  expect(screen.getByRole('heading', { level: 1, name: PAGE_HEADINGS[page] })).toBeInTheDocument()
}

// The pages these tests land on load data; answer with nothing.
beforeEach(() => {
  stubEmptyPages()
})

describe('routes', () => {
  describe('logged out', () => {
    it.each(['/', '/bookings', '/admin'])('%s sends the visitor to the login page', (route) => {
      renderApp({ route })

      expectPage('login')
    })

    it.each([
      { route: '/login', page: 'login' },
      { route: '/register', page: 'register' },
    ] as const)('$route shows the $page page', ({ route, page }) => {
      renderApp({ route })

      expectPage(page)
    })
  })

  describe('signed in as a user', () => {
    const session = aSession({ user: aUser() })

    it.each([
      { route: '/', page: 'events' },
      { route: '/bookings', page: 'bookings' },
    ] as const)('$route shows the $page page', ({ route, page }) => {
      renderApp({ route, session })

      expectPage(page)
    })

    it('/admin sends the user back to the events page', () => {
      renderApp({ route: '/admin', session })

      expectPage('events')
      expect(screen.queryByRole('heading', { name: PAGE_HEADINGS.admin })).not.toBeInTheDocument()
    })

    it.each(['/login', '/register'])('%s sends a signed-in user to the events page', (route) => {
      renderApp({ route, session })

      expectPage('events')
    })

    it('goes to the login page when the session ends while a page is open', () => {
      renderApp({ route: '/bookings', session })

      act(() => sessionStore.clear())

      expectPage('login')
    })
  })

  describe('signed in as an admin', () => {
    it('/admin shows the admin page', () => {
      renderApp({ route: '/admin', session: aSession({ user: anAdmin() }) })

      expectPage('admin')
    })
  })

  describe('an unknown path', () => {
    it('shows a 404 page with a way back to the events', () => {
      renderApp({ route: '/no-such-page' })

      expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Back to events' })).toHaveAttribute('href', '/')
    })
  })
})
