import { useQuery } from '@tanstack/react-query'
import { listEvents, searchEvents } from '../../api/events'
import type { EventFilters } from '../../api/types'

// Every events query starts with 'events', so one invalidateQueries(['events']) refreshes the
// list, every search and the admin table after a booking or an edit.
export function eventsQueryKey(filters: EventFilters) {
  return ['events', filters] as const
}

export function useEvents(filters: EventFilters) {
  return useQuery({
    queryKey: eventsQueryKey(filters),
    queryFn: () => (Object.keys(filters).length === 0 ? listEvents() : searchEvents(filters)),
  })
}
