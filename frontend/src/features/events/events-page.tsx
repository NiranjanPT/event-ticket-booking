import { useState } from 'react'
import { useSearchParams } from 'react-router'
import type { Event } from '../../api/types'
import { CardGridSkeleton } from '../../components/ui/skeleton'
import { EmptyState, ErrorState } from '../../components/ui/empty-state'
import { fieldErrorsOf, formErrorOf } from '../../lib/form-errors'
import { useSlowHint } from '../../lib/use-slow-hint'
import { BookDialog } from './book-dialog'
import { EventCard } from './event-card'
import { filterValuesFrom, searchParamsFrom, toEventFilters } from './event-filters'
import { FilterBar } from './filter-bar'
import { useEvents } from './use-events'

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const values = filterValuesFrom(searchParams)
  const filters = toEventFilters(values)
  const filtering = Object.keys(filters).length > 0
  const events = useEvents(filters)
  const slow = useSlowHint(events.isPending)
  const fieldErrors = fieldErrorsOf(events.error)
  const hasFieldErrors = Object.keys(fieldErrors).length > 0
  const now = new Date()
  const [booking, setBooking] = useState<Event | null>(null)

  function clearFilters() {
    setSearchParams(new URLSearchParams())
  }

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-500 px-5 py-8 text-white shadow-lg sm:px-10 sm:py-10">
        <h1 className="text-3xl font-bold sm:text-4xl">Upcoming events</h1>
        <p className="mt-2 max-w-xl text-indigo-100">Concerts, conferences, sports and theatre near you. Find one and grab your seats.</p>
        {/* Keyed on the URL, so Clear (or Back) resets the draft to what the URL says. */}
        <FilterBar
          key={searchParams.toString()}
          initial={values}
          errors={fieldErrors}
          onSearch={(next) => setSearchParams(searchParamsFrom(next))}
          onClear={clearFilters}
        />
      </section>

      {events.isPending && <CardGridSkeleton label="Loading events" slow={slow} />}
      {events.isError && !hasFieldErrors && (
        <ErrorState message={formErrorOf(events.error) ?? 'Something went wrong.'} onRetry={() => void events.refetch()} />
      )}
      {events.isSuccess && events.data.length === 0 && (
        <EmptyState
          title={filtering ? 'No events match your filters' : 'No upcoming events yet'}
          message={filtering ? 'Try a wider date range or price, or clear the filters.' : 'New events are added all the time. Check back soon.'}
        />
      )}
      {events.isSuccess && events.data.length > 0 && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.data.map((event) => (
            <EventCard key={event.id} event={event} now={now} onBook={setBooking} />
          ))}
        </div>
      )}
      {booking && <BookDialog event={booking} onClose={() => setBooking(null)} />}
    </div>
  )
}
