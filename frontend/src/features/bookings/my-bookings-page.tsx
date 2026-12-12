import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { cancelBooking, listMyBookings } from '../../api/bookings'
import type { Booking } from '../../api/types'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { EmptyState, ErrorState } from '../../components/ui/empty-state'
import { CardGridSkeleton } from '../../components/ui/skeleton'
import { formErrorOf } from '../../lib/form-errors'
import { useSlowHint } from '../../lib/use-slow-hint'
import { BookingCard } from './booking-card'

export function MyBookingsPage() {
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: listMyBookings })
  const slow = useSlowHint(bookings.isPending)
  const now = new Date()
  const [cancelling, setCancelling] = useState<Booking | null>(null)
  const queryClient = useQueryClient()

  const cancel = useMutation({
    mutationFn: (booking: Booking) => cancelBooking(booking.id),
    onSuccess: () => toast.success('Booking cancelled'),
    onError: (error) => toast.error(formErrorOf(error) ?? 'Something went wrong.'),
    // Either way the list may be stale (a 409 means it changed elsewhere), and seats came back.
    onSettled: () => {
      setCancelling(null)
      void queryClient.invalidateQueries({ queryKey: ['bookings'] })
      void queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">My bookings</h1>
        <p className="mt-1 text-slate-600">Your tickets, newest first. You can cancel any confirmed booking until the event starts.</p>
      </div>

      {bookings.isPending && <CardGridSkeleton label="Loading bookings" slow={slow} count={3} />}
      {bookings.isError && (
        <ErrorState message={formErrorOf(bookings.error) ?? 'Something went wrong.'} onRetry={() => void bookings.refetch()} />
      )}
      {bookings.isSuccess && bookings.data.length === 0 && (
        <EmptyState
          title="No bookings yet"
          message="When you book tickets, they show up here."
          action={
            <Link to="/" className="inline-flex rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
              Browse events
            </Link>
          }
        />
      )}
      {bookings.isSuccess && bookings.data.length > 0 && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {bookings.data.map((booking) => (
            <BookingCard key={booking.id} booking={booking} now={now} onCancel={setCancelling} />
          ))}
        </div>
      )}
      {cancelling && (
        <ConfirmDialog
          title="Cancel this booking?"
          confirmLabel="Yes, cancel it"
          pendingLabel="Cancelling…"
          cancelLabel="Keep booking"
          pending={cancel.isPending}
          onConfirm={() => cancel.mutate(cancelling)}
          onClose={() => setCancelling(null)}
        >
          <p>
            Your {cancelling.tickets === 1 ? 'ticket' : `${cancelling.tickets} tickets`} for{' '}
            <strong className="text-slate-900">{cancelling.event?.name}</strong> will be released for others to book.
          </p>
        </ConfirmDialog>
      )}
    </div>
  )
}
