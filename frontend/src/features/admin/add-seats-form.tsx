import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useId, useState } from 'react'
import { toast } from 'sonner'
import { addSeats } from '../../api/events'
import type { Event } from '../../api/types'
import { FieldError } from '../../components/ui/text-field'
import { fieldErrorsOf, formErrorOf } from '../../lib/form-errors'

interface AddSeatsFormProps {
  event: Event
  onDone: () => void
}

// Inline in the table row. The API checks the count (1..10 000, D37); an empty field is sent as
// null so its message appears here.
export function AddSeatsForm({ event, onDone }: AddSeatsFormProps) {
  const inputId = useId()
  const errorId = `${inputId}-error`
  const [text, setText] = useState('')
  const queryClient = useQueryClient()

  const add = useMutation({
    mutationFn: (seats: number) => addSeats(event.id, seats),
    onSuccess: (_updated, seats) => {
      toast.success(`Added ${seats} seats to ${event.name}`)
      void queryClient.invalidateQueries({ queryKey: ['events'] })
      onDone()
    },
    onError: (error) => {
      if (Object.keys(fieldErrorsOf(error)).length === 0) toast.error(formErrorOf(error) ?? 'Something went wrong.')
    },
  })
  const error = fieldErrorsOf(add.error).seats

  function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault()
    add.mutate(text.trim() === '' ? Number.NaN : Number(text))
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={inputId} className="sr-only">
          Seats to add
        </label>
        <input
          id={inputId}
          type="number"
          inputMode="numeric"
          min={1}
          max={10000}
          placeholder="Seats"
          value={text}
          onChange={(changeEvent) => setText(changeEvent.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          autoFocus
          className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm aria-invalid:border-red-500"
        />
        <button
          type="submit"
          disabled={add.isPending}
          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {add.isPending ? 'Adding…' : 'Add'}
        </button>
        <button type="button" onClick={onDone} className="rounded-lg px-2 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
          Cancel
        </button>
      </div>
      <FieldError id={errorId} message={error} />
    </form>
  )
}
