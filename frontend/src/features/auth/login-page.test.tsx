import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { aToken, aUser } from '../../test/fixtures'
import { server } from '../../test/msw-server'
import { API, recordRequests } from '../../test/record-requests'
import { renderApp } from '../../test/render-app'
import { sessionStore } from './session-store'
import { stubEmptyPages } from '../../test/api-handlers'

const token = aToken()
const user = aUser()

async function fillAndSubmit(email = 'asha@example.com', password = 'secret-pass') {
  await userEvent.type(screen.getByLabelText('Email'), email)
  await userEvent.type(screen.getByLabelText('Password'), password)
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
}

// The pages these tests land on load data; answer with nothing.
beforeEach(() => {
  stubEmptyPages()
})

describe('LoginPage', () => {
  it('has labelled email and password inputs and a link to create an account', () => {
    renderApp({ route: '/login' })

    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register')
  })

  it('logs in with the typed credentials and opens the events page', async () => {
    const seen = recordRequests(() => HttpResponse.json({ token, user }))
    renderApp({ route: '/login' })

    await fillAndSubmit()

    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument()
    expect(seen[0]).toMatchObject({ path: '/api/auth/login', body: { email: 'asha@example.com', password: 'secret-pass' } })
    expect(sessionStore.get()).toEqual({ token, user })
  })

  it('returns the user to the page they were sent away from', async () => {
    recordRequests(() => HttpResponse.json({ token, user }))
    renderApp({ route: '/bookings' })

    await fillAndSubmit()

    expect(await screen.findByRole('heading', { level: 1, name: 'My bookings' })).toBeInTheDocument()
  })

  it('disables the button while the login request is pending', async () => {
    let answer!: () => void
    const answered = new Promise<void>((resolve) => {
      answer = resolve
    })
    server.use(
      http.post(`${API}/api/auth/login`, async () => {
        await answered
        return HttpResponse.json({ token, user })
      }),
    )
    renderApp({ route: '/login' })

    await fillAndSubmit()

    expect(await screen.findByRole('button', { name: 'Logging in…' })).toBeDisabled()
    answer()
    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument()
  })
})

describe('LoginPage errors', () => {
  it('shows a wrong email or password as a form error and stays logged out', async () => {
    recordRequests(() =>
      HttpResponse.json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } }, { status: 401 }),
    )
    renderApp({ route: '/login' })

    await fillAndSubmit('asha@example.com', 'wrong-pass')

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password')
    expect(sessionStore.get()).toBeNull()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled()
  })

  it("shows the API's validation messages under the matching fields", async () => {
    recordRequests(() =>
      HttpResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: { email: 'must be a non-empty string', password: 'must be a non-empty string' },
          },
        },
        { status: 400 },
      ),
    )
    renderApp({ route: '/login' })

    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))

    const email = screen.getByLabelText('Email')
    await waitFor(() => expect(email).toHaveAttribute('aria-invalid', 'true'))
    expect(email).toHaveAccessibleDescription('must be a non-empty string')
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('must be a non-empty string')
  })

  it('shows a network failure as a form error', async () => {
    recordRequests(() => HttpResponse.error())
    renderApp({ route: '/login' })

    await fillAndSubmit()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server. Please try again.')
  })
})
