import { useId } from 'react'
import type { Booking } from '../../api/types'
import { DateBlock } from '../../components/ui/date-block'
import { ClockIcon, PinIcon, TicketIcon } from '../../components/ui/icons'
import { canCancel } from '../../lib/booking-rules'
import { formatDateTime } from '../../lib/date-time'
import { formatMoney } from '../../lib/money'

function StatusPill({ status }: { status: Booking['status'] }) {
  return status === 'confirmed' ? (
    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 ring-inset">Confirmed</span>
  ) : (
    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 ring-inset">Cancelled</span>
  )
}

interface BookingCardProps {
  booking: Booking
  now: Date
  onCancel: (booking: Booking) => void
}

export function BookingCard({ booking, now, onCancel }: BookingCardProps) {
  const titleId = useId()
  const { event } = booking
  const verdict = canCancel(booking, now)

  return (
    <article
      aria-labelledby={titleId}
      className={`flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${booking.status === 'cancelled' ? 'opacity-80' : ''}`}
    >
      <div className="flex items-start gap-4">
        {event ? (
          <DateBlock iso={event.startsAt} />
        ) : (
          <div aria-hidden="true" className="h-14 w-14 shrink-0 rounded-xl bg-slate-100" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={booking.status} />
            {event && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">{event.code}</span>}
          </div>
          <h2 id={titleId} className={`mt-1.5 text-lg leading-snug font-semibold ${event ? 'text-slate-900' : 'text-slate-500 italic'}`}>
            {event ? event.name : 'Event removed'}
          </h2>
        </div>
      </div>
      {event && (
        <div className="mt-4 space-y-1.5 text-sm text-slate-600">
          <p className="flex items-center gap-2">
            <ClockIcon className="h-4 w-4 shrink-0 text-slate-400" />
            <span>{formatDateTime(event.startsAt)}</span>
          </p>
          <p className="flex items-center gap-2">
            <PinIcon className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="truncate">{event.venue}</span>
          </p>
        </div>
      )}
      <div className="mt-auto pt-5">
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <p className="flex items-center gap-2 text-sm text-slate-700">
            <TicketIcon className="h-4 w-4 text-slate-400" />
            <span>{booking.tickets === 1 ? '1 ticket' : `${booking.tickets} tickets`}</span>
          </p>
          <p className="font-display text-lg font-bold text-slate-900">{formatMoney(booking.totalPriceInPaise)}</p>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">Booked {formatDateTime(booking.bookedAt)}</p>
          {verdict.ok ? (
            <button
              type="button"
              onClick={() => onCancel(booking)}
              className="shrink-0 rounded-lg border border-red-200 px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-red-700 hover:bg-red-50"
            >
              Cancel booking
            </button>
          ) : (
            booking.status === 'confirmed' && <p className="shrink-0 text-sm text-slate-500">{verdict.reason}</p>
          )}
        </div>
      </div>
    </article>
  )
}
