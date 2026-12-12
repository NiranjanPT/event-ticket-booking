import type { Booking, Event } from '../api/types'

// The reason is shown on the disabled button, so it is a label, not a code.
export type Verdict<Reason extends string> = { ok: true } | { ok: false; reason: Reason }

// "Started" means startsAt <= now (SPEC section 1). The checks run in the API's order (A-23),
// so the button names the same problem the API would answer with.
function hasStarted(startsAt: string, now: Date): boolean {
  return new Date(startsAt).getTime() <= now.getTime()
}

export function canBook(event: Event, now: Date): Verdict<'Started' | 'Sold out'> {
  if (hasStarted(event.startsAt, now)) return { ok: false, reason: 'Started' }
  if (event.seatsAvailable === 0) return { ok: false, reason: 'Sold out' }
  return { ok: true }
}

// A-23's cancel order: already cancelled, then the event, then time. A confirmed booking's event
// can't be deleted (D40), so a null event normally comes with a cancelled booking; the check
// still guards the button if that ever changes.
export function canCancel(booking: Booking, now: Date): Verdict<'Cancelled' | 'Event removed' | 'Event started'> {
  if (booking.status === 'cancelled') return { ok: false, reason: 'Cancelled' }
  if (booking.event === null) return { ok: false, reason: 'Event removed' }
  if (hasStarted(booking.event.startsAt, now)) return { ok: false, reason: 'Event started' }
  return { ok: true }
}
