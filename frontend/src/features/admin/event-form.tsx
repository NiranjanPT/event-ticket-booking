import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../../api/api-error'
import { createEvent, updateEvent } from '../../api/events'
import { CATEGORIES, type Category, type Event, type EventChanges, type NewEvent } from '../../api/types'
import { FormError } from '../../components/ui/form-error'
import { Modal } from '../../components/ui/modal'
import { SelectField } from '../../components/ui/select-field'
import { SubmitButton } from '../../components/ui/submit-button'
import { TextField } from '../../components/ui/text-field'
import { CATEGORY_LABELS } from '../../lib/categories'
import { fieldErrorsOf, formErrorOf } from '../../lib/form-errors'
import { isoToLocalDateTime, localDateTimeToIso, paiseToRupees, rupeesToPaise } from '../../lib/form-values'

const CATEGORY_OPTIONS = [{ value: '', label: 'Choose a category' }, ...CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value] }))]

interface FormValues {
  code: string
  name: string
  venue: string
  category: string
  startsAt: string
  price: string
  seats: string
}

const EMPTY: FormValues = { code: '', name: '', venue: '', category: '', startsAt: '', price: '', seats: '' }

function valuesOf(event: Event): FormValues {
  return {
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: isoToLocalDateTime(event.startsAt),
    price: paiseToRupees(event.priceInPaise),
    seats: '',
  }
}

// The API is the only validator (D52): a missing or unreadable number is sent as NaN, which JSON
// turns into null, and the API's message for it appears under the field.
function priceOf(values: FormValues): number {
  return rupeesToPaise(values.price) ?? Number.NaN
}

function toNewEvent(values: FormValues): NewEvent {
  return {
    code: values.code,
    name: values.name,
    venue: values.venue,
    category: values.category as Category,
    startsAt: localDateTimeToIso(values.startsAt),
    priceInPaise: priceOf(values),
    seatsAvailable: values.seats.trim() === '' ? Number.NaN : Number(values.seats),
  }
}

// Only what changed is sent, so an untouched start time is never re-checked against "now" (A-4).
function toChanges(values: FormValues, initial: FormValues): EventChanges {
  const changes: EventChanges = {}
  if (values.code !== initial.code) changes.code = values.code
  if (values.name !== initial.name) changes.name = values.name
  if (values.venue !== initial.venue) changes.venue = values.venue
  if (values.category !== initial.category) changes.category = values.category as Category
  if (values.startsAt !== initial.startsAt) changes.startsAt = localDateTimeToIso(values.startsAt)
  if (values.price !== initial.price) changes.priceInPaise = priceOf(values)
  return changes
}

// The API names fields as it stores them; the form asks for rupees and a seat count.
const FIELD_FOR_API_KEY: Record<string, keyof FormValues> = { priceInPaise: 'price', seatsAvailable: 'seats' }

// EVENT_CODE_TAKEN has no details, but it is about the code field.
function fieldErrorsFor(error: unknown): Record<string, string> {
  if (error instanceof ApiError && error.code === 'EVENT_CODE_TAKEN') return { code: error.message }
  return Object.fromEntries(Object.entries(fieldErrorsOf(error)).map(([key, message]) => [FIELD_FOR_API_KEY[key] ?? key, message]))
}

interface EventFormProps {
  // Absent to create a new event.
  event?: Event
  onClose: () => void
}

export function EventForm({ event, onClose }: EventFormProps) {
  const initial = event ? valuesOf(event) : EMPTY
  const [values, setValues] = useState(initial)
  const queryClient = useQueryClient()

  const save = useMutation({
    mutationFn: (formValues: FormValues) =>
      event ? updateEvent(event.id, toChanges(formValues, initial)) : createEvent(toNewEvent(formValues)),
    onSuccess: () => {
      toast.success(event ? 'Event updated' : 'Event created')
      void queryClient.invalidateQueries({ queryKey: ['events'] })
      onClose()
    },
  })
  const errors = fieldErrorsFor(save.error)
  const formError = Object.keys(errors).length > 0 ? null : formErrorOf(save.error)

  function field(key: keyof FormValues) {
    return { value: values[key], onChange: (value: string) => setValues({ ...values, [key]: value }), error: errors[key] }
  }

  function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault()
    save.mutate(values)
  }

  return (
    <Modal title={event ? 'Edit event' : 'New event'} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormError message={formError} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Code" placeholder="e.g. ROCK24" {...field('code')} />
          <SelectField label="Category" options={CATEGORY_OPTIONS} {...field('category')} />
        </div>
        <TextField label="Name" {...field('name')} />
        <TextField label="Venue" {...field('venue')} />
        <TextField label="Starts at" type="datetime-local" {...field('startsAt')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Price (₹)" inputMode="decimal" placeholder="0 for free" {...field('price')} />
          {!event && <TextField label="Seats" inputMode="numeric" {...field('seats')} />}
        </div>
        <SubmitButton pending={save.isPending} pendingLabel={event ? 'Saving…' : 'Creating…'}>
          {event ? 'Save changes' : 'Create event'}
        </SubmitButton>
      </form>
    </Modal>
  )
}
