import type { ReactNode } from 'react'
import { useSlowHint } from '../../lib/use-slow-hint'

interface SubmitButtonProps {
  pending: boolean
  pendingLabel: string
  children: ReactNode
  className?: string
}

export const SLOW_HINT = 'Server is waking up, this can take up to a minute…'

// A form's submit button: disabled while its request runs, with a cold-start hint after 5 s.
export function SubmitButton({ pending, pendingLabel, children, className = '' }: SubmitButtonProps) {
  const slow = useSlowHint(pending)

  return (
    <div className="space-y-2">
      <button
        type="submit"
        disabled={pending}
        className={`inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 font-medium text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      >
        {pending ? pendingLabel : children}
      </button>
      {slow && (
        <p role="status" className="text-center text-sm text-slate-500">
          {SLOW_HINT}
        </p>
      )}
    </div>
  )
}
