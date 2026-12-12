import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { aToken, aUser } from '../../test/fixtures'
import { server } from '../../test/msw-server'
import { API } from '../../test/record-requests'
import { renderApp } from '../../test/render-app'
import { sessionStore } from './session-store'
import { stubEmptyPages } from '../../test/api-handlers'

const token = aToken()
const user = aUser({ name: 'Asha Rao', email: 'asha@example.com' })

// Answers register and login separately and records the body each one received, in order.
function answerAuth({
  register = () => HttpResponse.json({ user }, { status: 201 }),
  login = () => HttpResponse.json({ token, user }),
}: { register?: () => Response | Promise<Response>; login?: () => Response | Promise<Response> } = {}) {
  const calls: { endpoint: string; body: unknown }[] = []
  server.use(
    http.post(`${API}/api/auth/register`, async ({ request }) => {
      calls.push({ endpoint: 'register', body: await request.json() })
      return register()
    }),
    http.post(`${API}/api/auth/login`, async ({ request }) => {
      calls.push({ endpoint: 'login', body: await request.json() })
      return login()
    }),
  )
  return calls
}

async function fillAndSubmit() {
  await userEvent.type(screen.getByLabelText('Name'), 'Asha Rao')
  await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com')
  await userEvent.type(screen.getByLabelText('Password'), 'secret-pass')
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

// The pages these tests land on load data; answer with nothing.
beforeEach(() => {
  stubEmptyPages()
})

describe('RegisterPage', () => {
  it('has labelled name, email and password inputs and a link to log in', () => {
    renderApp({ route: '/register' })

    expect(screen.getByLabelText('Name')).toHaveAttribute('type', 'text')
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
  })

  it('registers, then logs in with the same credentials and opens the events page', async () => {
    const calls = answerAuth()
    renderApp({ route: '/register' })

    await fillAndSubmit()

    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument()
    expect(calls).toEqual([
      { endpoint: 'register', body: { name: 'Asha Rao', email: 'asha@example.com', password: 'secret-pass' } },
      { endpoint: 'login', body: { email: 'asha@example.com', password: 'secret-pass' } },
    ])
    expect(sessionStore.get()).toEqual({ token, user })
  })

  it('disables the button while the account is being created', async () => {
    let answer!: () => void
    const answered = new Promise<void>((resolve) => {
      answer = resolve
    })
    answerAuth({
      register: async () => {
        await answered
        return HttpResponse.json({ user }, { status: 201 })
      },
    })
    renderApp({ route: '/register' })

    await fillAndSubmit()

    expect(await screen.findByRole('button', { name: 'Creating account…' })).toBeDisabled()
    answer()
    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument()
  })

  it('sends the user to the login page with a note when the automatic login fails', async () => {
    answerAuth({
      login: () => HttpResponse.json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } }, { status: 500 }),
    })
    renderApp({ route: '/register' })

    await fillAndSubmit()

    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument()
    expect(await screen.findByText('Account created. Please log in.')).toBeInTheDocument()
    expect(sessionStore.get()).toBeNull()
  })
})

describe('RegisterPage errors', () => {
  it('shows a taken email as a form error, without logging in', async () => {
    const calls = answerAuth({
      register: () =>
        HttpResponse.json({ error: { code: 'EMAIL_TAKEN', message: 'Email is already registered' } }, { status: 409 }),
    })
    renderApp({ route: '/register' })

    await fillAndSubmit()

    expect(await screen.findByRole('alert')).toHaveTextContent('Email is already registered')
    expect(calls.map((call) => call.endpoint)).toEqual(['register'])
    expect(sessionStore.get()).toBeNull()
  })

  it("shows the API's validation messages under the matching fields", async () => {
    answerAuth({
      register: () =>
        HttpResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Request validation failed',
              details: { name: 'is required', email: 'must be a valid email', password: 'must be at least 8 characters' },
            },
          },
          { status: 400 },
        ),
    })
    renderApp({ route: '/register' })

    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true'))
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('is required')
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('must be a valid email')
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('must be at least 8 characters')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
