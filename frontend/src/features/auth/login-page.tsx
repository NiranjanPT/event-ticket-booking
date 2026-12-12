import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import type { LoginRequest } from '../../api/types'
import { AuthCard } from '../../components/auth-card'
import { FormError } from '../../components/ui/form-error'
import { SubmitButton } from '../../components/ui/submit-button'
import { TextField } from '../../components/ui/text-field'
import { useAuth } from './auth-context'
import { fieldErrorsOf, formErrorOf } from '../../lib/form-errors'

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
    <AuthCard
      title="Log in"
      subtitle="Welcome back. Log in to book and manage your tickets."
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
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
        <SubmitButton pending={loginMutation.isPending} pendingLabel="Logging in…">
          Log in
        </SubmitButton>
      </form>
    </AuthCard>
  )
}
