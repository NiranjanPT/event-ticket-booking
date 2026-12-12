import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import type { LoginRequest } from '../../api/types'
import { FormError } from '../../components/ui/form-error'
import { TextField } from '../../components/ui/text-field'
import { useAuth } from './auth-context'
import { fieldErrorsOf, formErrorOf } from './form-errors'

export function LoginPage() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // On success the session changes and GuestRoute moves the user on.
  const loginMutation = useMutation({ mutationFn: (credentials: LoginRequest) => login(credentials) })
  const fieldErrors = fieldErrorsOf(loginMutation.error)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    loginMutation.mutate({ email, password })
  }

  return (
    <main className="mx-auto max-w-sm px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-900">Log in</h1>
      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <FormError message={formErrorOf(loginMutation.error)} />
        <TextField label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} error={fieldErrors.email} />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          error={fieldErrors.password}
        />
        <button
          type="submit"
          disabled={loginMutation.isPending}
          className="w-full rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {loginMutation.isPending ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <p className="mt-6 text-sm text-slate-600">
        New here?{' '}
        <Link to="/register" className="text-indigo-600 underline">
          Create an account
        </Link>
      </p>
    </main>
  )
}
