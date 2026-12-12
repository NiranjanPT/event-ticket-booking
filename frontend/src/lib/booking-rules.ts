import type { Event } from '../api/types'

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
