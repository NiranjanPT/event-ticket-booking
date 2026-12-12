import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { deleteEvent } from '../../api/events'
import type { Event } from '../../api/types'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { EmptyState, ErrorState } from '../../components/ui/empty-state'
import { SLOW_HINT } from '../../components/ui/submit-button'
import { formErrorOf } from '../../lib/form-errors'
import { useSlowHint } from '../../lib/use-slow-hint'
import { PlusIcon } from '../../components/ui/icons'
import { useEvents } from '../events/use-events'
import { EventForm } from './event-form'
import { EventsTable } from './events-table'

export function AdminPage() {
  // The same ['events', {}] query as the events page, so both stay in step.
  const events = useEvents({})
  const slow = useSlowHint(events.isPending)
  const [deleting, setDeleting] = useState<Event | null>(null)
  // null: closed; 'new': create; an event: edit it.
  const [editing, setEditing] = useState<Event | 'new' | null>(null)
  const queryClient = useQueryClient()

  const remove = useMutation({
    mutationFn: (event: Event) => deleteEvent(event.id),
    onSuccess: () => toast.success('Event deleted'),
    onError: (error) => toast.error(formErrorOf(error) ?? 'Something went wrong.'),
    onSettled: () => {
      setDeleting(null)
      void queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Admin</h1>
          <p className="mt-1 text-slate-600">Create, edit and delete upcoming events, and add seats.</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <PlusIcon />
          New event
        </button>
      </div>

      {events.isPending && (
        <div role="status" aria-label="Loading events" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
          {slow && <p className="text-center text-sm text-slate-500">{SLOW_HINT}</p>}
          {[0, 1, 2].map((index) => (
            <div key={index} className="h-12 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      )}
      {events.isError && <ErrorState message={formErrorOf(events.error) ?? 'Something went wrong.'} onRetry={() => void events.refetch()} />}
      {events.isSuccess && events.data.length === 0 && (
        <EmptyState title="No upcoming events" message="Create the first event to open bookings." />
      )}
      {events.isSuccess && events.data.length > 0 && <EventsTable events={events.data} onEdit={setEditing} onDelete={setDeleting} />}

      {editing && <EventForm event={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog
          title="Delete this event?"
          confirmLabel="Yes, delete it"
          pendingLabel="Deleting…"
          cancelLabel="Keep event"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(deleting)}
          onClose={() => setDeleting(null)}
        >
          <p>
            <strong className="text-slate-900">{deleting.name}</strong> ({deleting.code}) will be removed. Events with confirmed bookings can't be
            deleted.
          </p>
        </ConfirmDialog>
      )}
    </div>
  )
}
