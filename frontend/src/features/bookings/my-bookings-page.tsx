import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { listMyBookings } from '../../api/bookings'
import { EmptyState, ErrorState } from '../../components/ui/empty-state'
import { CardGridSkeleton } from '../../components/ui/skeleton'
import { formErrorOf } from '../../lib/form-errors'
import { useSlowHint } from '../../lib/use-slow-hint'
import { BookingCard } from './booking-card'

export function MyBookingsPage() {
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: listMyBookings })
  const slow = useSlowHint(bookings.isPending)
  const now = new Date()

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
            <BookingCard key={booking.id} booking={booking} now={now} onCancel={() => {}} />
          ))}
        </div>
      )}
    </div>
  )
}
