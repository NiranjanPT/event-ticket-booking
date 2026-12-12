import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { register } from '../../api/auth'
import type { RegisterRequest } from '../../api/types'
import { AuthCard } from '../../components/auth-card'
import { FormError } from '../../components/ui/form-error'
import { SubmitButton } from '../../components/ui/submit-button'
import { TextField } from '../../components/ui/text-field'
import { useAuth } from './auth-context'
import { fieldErrorsOf, formErrorOf } from '../../lib/form-errors'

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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    registerMutation.mutate({ name, email, password })
  }

  return (
    <AuthCard
      title="Create an account"
      subtitle="Join Eventify to book seats at concerts, conferences, sports and theatre."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormError message={formErrorOf(registerMutation.error)} />
        <TextField label="Name" autoComplete="name" value={name} onChange={setName} error={fieldErrors.name} />
        <TextField label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} error={fieldErrors.email} />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          error={fieldErrors.password}
        />
        <SubmitButton pending={registerMutation.isPending} pendingLabel="Creating account…">
          Create account
        </SubmitButton>
      </form>
    </AuthCard>
  )
}
