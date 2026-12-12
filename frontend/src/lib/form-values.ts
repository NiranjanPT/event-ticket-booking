// Conversions between what people type in forms and what the API expects (D6, D7).
// Unreadable input is never "fixed" here: it goes to the API as is, and the API's message is
// shown under the field (D52).

const RUPEES = /^\d+(\.\d{1,2})?$/

// '' → undefined (no value); '499.5' → 49950; anything else → NaN, which the API rejects.
export function rupeesToPaise(text: string): number | undefined {
  const trimmed = text.trim()
  if (trimmed === '') return undefined
  if (!RUPEES.test(trimmed)) return Number.NaN
  return Math.round(Number(trimmed) * 100)
}

export function paiseToRupees(paise: number): string {
  return String(paise / 100)
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function localDateTimeParts(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function localOffset(date: Date): string {
  const minutesEast = -date.getTimezoneOffset()
  const sign = minutesEast >= 0 ? '+' : '-'
  const absolute = Math.abs(minutesEast)
  return `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/

// A date filter means the whole local day: from its first second to its last, both inclusive (SPEC 3.1).
export function localDateToIso(date: string, edge: 'start' | 'end'): string {
  const match = DATE.exec(date)
  if (!match) return date
  const [, year, month, day] = match.map(Number)
  const local = edge === 'start' ? new Date(year, month - 1, day, 0, 0, 0) : new Date(year, month - 1, day, 23, 59, 59)
  const seconds = edge === 'start' ? '00' : '59'
  return `${localDateTimeParts(local)}:${seconds}${localOffset(local)}`
}

// datetime-local gives local wall time with no zone; the API stores UTC instants.
export function localDateTimeToIso(value: string): string {
  const instant = new Date(value)
  return value === '' || Number.isNaN(instant.getTime()) ? value : instant.toISOString()
}

export function isoToLocalDateTime(iso: string): string {
  return localDateTimeParts(new Date(iso))
}
