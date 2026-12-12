import { useState } from 'react'
import type { Event } from '../../api/types'
import { CategoryBadge } from '../../components/ui/category-badge'
import { formatDateTime } from '../../lib/date-time'
import { formatMoney } from '../../lib/money'
import { AddSeatsForm } from './add-seats-form'

interface EventsTableProps {
  events: Event[]
  onEdit: (event: Event) => void
  onDelete: (event: Event) => void
}

const actionClass = 'rounded-lg px-2.5 py-1.5 text-sm font-medium'

export function EventsTable({ events, onEdit, onDelete }: EventsTableProps) {
  const [addingTo, setAddingTo] = useState<string | null>(null)

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full min-w-[48rem] text-left text-sm">
        <caption className="sr-only">Upcoming events</caption>
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          <tr>
            <th scope="col" className="px-4 py-3">Event</th>
            <th scope="col" className="px-4 py-3">Starts</th>
            <th scope="col" className="px-4 py-3 text-right">Price</th>
            <th scope="col" className="px-4 py-3 text-right">Seats</th>
            <th scope="col" className="px-4 py-3 text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {events.map((event) => (
            <tr key={event.id} className="align-top hover:bg-slate-50/60">
              <th scope="row" className="px-4 py-3 font-normal">
                <div className="font-semibold text-slate-900">{event.name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">{event.code}</span>
                  <CategoryBadge category={event.category} />
                </div>
                <div className="mt-1 text-xs text-slate-500">{event.venue}</div>
              </th>
              <td className="px-4 py-3 whitespace-nowrap text-slate-700">{formatDateTime(event.startsAt)}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap text-slate-900">{formatMoney(event.priceInPaise)}</td>
              <td className="px-4 py-3 text-right font-medium text-slate-900 tabular-nums">{event.seatsAvailable}</td>
              <td className="px-4 py-3 text-right">
                {addingTo === event.id ? (
                  <AddSeatsForm event={event} onDone={() => setAddingTo(null)} />
                ) : (
                  <div className="flex justify-end gap-1">
                    <button type="button" onClick={() => onEdit(event)} aria-label={`Edit ${event.name}`} className={`${actionClass} text-slate-700 hover:bg-slate-100`}>
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingTo(event.id)}
                      aria-label={`Add seats to ${event.name}`}
                      className={`${actionClass} text-indigo-700 hover:bg-indigo-50`}
                    >
                      Add seats
                    </button>
                    <button type="button" onClick={() => onDelete(event)} aria-label={`Delete ${event.name}`} className={`${actionClass} text-red-700 hover:bg-red-50`}>
                      Delete
                    </button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
