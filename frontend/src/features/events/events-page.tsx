import { CardGridSkeleton } from '../../components/ui/skeleton'
import { EmptyState, ErrorState } from '../../components/ui/empty-state'
import { formErrorOf } from '../../lib/form-errors'
import { useSlowHint } from '../../lib/use-slow-hint'
import { EventCard } from './event-card'
import { useEvents } from './use-events'

export function EventsPage() {
  const events = useEvents({})
  const slow = useSlowHint(events.isPending)
  const now = new Date()

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-500 px-6 py-10 text-white shadow-lg sm:px-10">
        <h1 className="text-3xl font-bold sm:text-4xl">Upcoming events</h1>
        <p className="mt-2 max-w-xl text-indigo-100">Concerts, conferences, sports and theatre near you. Find one and grab your seats.</p>
      </section>

      {events.isPending && <CardGridSkeleton label="Loading events" slow={slow} />}
      {events.isError && <ErrorState message={formErrorOf(events.error) ?? 'Something went wrong.'} onRetry={() => void events.refetch()} />}
      {events.isSuccess && events.data.length === 0 && (
        <EmptyState title="No upcoming events yet" message="New events are added all the time. Check back soon." />
      )}
      {events.isSuccess && events.data.length > 0 && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.data.map((event) => (
            <EventCard key={event.id} event={event} now={now} onBook={() => {}} />
          ))}
        </div>
      )}
    </div>
  )
}
