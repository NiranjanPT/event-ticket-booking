import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { register } from '../../api/auth'
import type { RegisterRequest } from '../../api/types'
import { useAuth } from './auth-context'
import { fieldErrorsOf, formErrorOf } from './form-errors'

export function RegisterPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // Register returns no token (A-21), so the page logs in right after. If that second call fails,
  // the account exists already: send the user to log in rather than let a retry hit EMAIL_TAKEN.
  // On success the session changes and GuestRoute moves the user on.
  const registerMutation = useMutation({
    mutationFn: async (request: RegisterRequest) => {
      await register(request)
      try {
        await login({ email: request.email, password: request.password })
      } catch {
        toast('Account created. Please log in.')
        await navigate('/login')
      }
    },
  })

  const fieldErrors = fieldErrorsOf(registerMutation.error)
  const formError = formErrorOf(registerMutation.error)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    registerMutation.mutate({ name, email, password })
  }

  return (
    <main className="mx-auto max-w-sm px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-900">Create an account</h1>
      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        {formError && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError}
          </p>
        )}
        <div>
          <label htmlFor="register-name" className="block text-sm font-medium text-slate-700">
            Name
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={fieldErrors.name ? 'register-name-error' : undefined}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          />
          {fieldErrors.name && (
            <p id="register-name-error" className="mt-1 text-sm text-red-700">
              {fieldErrors.name}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="register-email" className="block text-sm font-medium text-slate-700">
            Email
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={fieldErrors.email ? true : undefined}
            aria-describedby={fieldErrors.email ? 'register-email-error' : undefined}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          />
          {fieldErrors.email && (
            <p id="register-email-error" className="mt-1 text-sm text-red-700">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="register-password" className="block text-sm font-medium text-slate-700">
            Password
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={fieldErrors.password ? true : undefined}
            aria-describedby={fieldErrors.password ? 'register-password-error' : undefined}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          />
          {fieldErrors.password && (
            <p id="register-password-error" className="mt-1 text-sm text-red-700">
              {fieldErrors.password}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={registerMutation.isPending}
          className="w-full rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {registerMutation.isPending ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="mt-6 text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="text-indigo-600 underline">
          Log in
        </Link>
      </p>
    </main>
  )
}
