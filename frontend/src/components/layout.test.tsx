import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { sessionStore } from '../features/auth/session-store'
import { aSession, anAdmin, aUser } from '../test/fixtures'
import { renderApp } from '../test/render-app'
import { stubEmptyPages } from '../test/api-handlers'

function navigation() {
  return screen.getByRole('navigation', { name: 'Main' })
}

// The pages these tests land on load data; answer with nothing.
beforeEach(() => {
  stubEmptyPages()
})

describe('Layout navbar', () => {
  it("shows a user the Events and My Bookings links and their name, but no Admin link", () => {
    renderApp({ session: aSession({ user: aUser({ name: 'Asha Rao' }) }) })

    expect(screen.getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'My Bookings' })).toHaveAttribute('href', '/bookings')
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
    expect(navigation()).toHaveTextContent('Asha Rao')
  })

  it('shows an admin the Admin link', () => {
    renderApp({ session: aSession({ user: anAdmin() }) })

    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin')
  })

  it('navigates between pages', async () => {
    renderApp({ session: aSession() })

    await userEvent.click(screen.getByRole('link', { name: 'My Bookings' }))

    expect(screen.getByRole('heading', { level: 1, name: 'My bookings' })).toBeInTheDocument()
  })

  it('logs out: the session ends and the login page shows', async () => {
    renderApp({ route: '/bookings', session: aSession() })

    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))

    expect(sessionStore.get()).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument()
  })

  it('shows the Eventify brand, linking to the events page', () => {
    renderApp({ route: '/bookings', session: aSession() })

    expect(screen.getByRole('link', { name: 'Eventify' })).toHaveAttribute('href', '/')
  })

  it('has a Menu button for small screens that opens and closes the links, and closes after navigating', async () => {
    renderApp({ session: aSession() })
    const menu = screen.getByRole('button', { name: 'Menu' })
    const links = document.getElementById(menu.getAttribute('aria-controls') ?? '')

    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(links).toContainElement(screen.getByRole('link', { name: 'My Bookings' }))

    await userEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(screen.getByRole('link', { name: 'My Bookings' }))
    expect(menu).toHaveAttribute('aria-expanded', 'false')
  })

  it('is not shown on the login page', () => {
    renderApp({ route: '/login' })

    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })
})
