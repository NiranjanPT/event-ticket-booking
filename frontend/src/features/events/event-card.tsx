import { useId } from 'react'
import type { Event } from '../../api/types'
import { CategoryBadge } from '../../components/ui/category-badge'
import { DateBlock } from '../../components/ui/date-block'
import { ClockIcon, PinIcon } from '../../components/ui/icons'
import { canBook } from '../../lib/booking-rules'
import { formatDateTime } from '../../lib/date-time'
import { formatMoney } from '../../lib/money'

// Fewer than this many seats is worth a warning.
const FEW_SEATS = 10

function SeatsLine({ seats }: { seats: number }) {
  if (seats === 0) {
    return (
      <p data-testid="seats" className="text-sm font-medium text-red-700">
        Sold out
      </p>
    )
  }
  if (seats < FEW_SEATS) {
    return (
      <p data-testid="seats" className="text-sm font-medium text-amber-700">
        Only {seats} left
      </p>
    )
  }
  return (
    <p data-testid="seats" className="text-sm text-slate-600">
      {seats} seats left
    </p>
  )
}

function Price({ paise }: { paise: number }) {
  if (paise === 0) {
    return <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 ring-inset">Free</span>
  }
  return <span className="font-display text-lg font-bold text-slate-900">{formatMoney(paise)}</span>
}

interface EventCardProps {
  event: Event
  now: Date
  onBook: (event: Event) => void
}

export function EventCard({ event, now, onBook }: EventCardProps) {
  const titleId = useId()
  const verdict = canBook(event, now)

  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="flex items-start gap-4">
        <DateBlock iso={event.startsAt} />
        <div className="min-w-0 flex-1">
          <CategoryBadge category={event.category} />
          <h3 id={titleId} className="mt-1.5 text-lg leading-snug font-semibold text-slate-900">
            {event.name}
          </h3>
        </div>
      </div>
      <dl className="mt-4 space-y-1.5 text-sm text-slate-600">
        <div className="flex items-center gap-2">
          <dt className="sr-only">Venue</dt>
          <PinIcon className="h-4 w-4 shrink-0 text-slate-400" />
          <dd className="truncate">{event.venue}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="sr-only">Starts</dt>
          <ClockIcon className="h-4 w-4 shrink-0 text-slate-400" />
          <dd>{formatDateTime(event.startsAt)}</dd>
        </div>
      </dl>
      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        <div className="space-y-1">
          <Price paise={event.priceInPaise} />
          <SeatsLine seats={event.seatsAvailable} />
        </div>
        <button
          type="button"
          disabled={!verdict.ok}
          onClick={() => onBook(event)}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
        >
          {verdict.ok ? 'Book' : verdict.reason}
        </button>
      </div>
    </article>
  )
}
