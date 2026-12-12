const PART_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
}

// "Thu, 24 Dec 2026, 8:00 pm" in the given time zone, or the browser's own zone when none is given.
// The string is assembled from parts because ICU versions punctuate en-IN dates differently
// (some write "24 Dec, 2026"), and the result should be the same on every machine.
export function formatDateTime(iso: string, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat('en-IN', { ...PART_OPTIONS, timeZone }).formatToParts(new Date(iso))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  const dayPeriod = part('dayPeriod').toLowerCase()
  return `${part('weekday')}, ${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')} ${dayPeriod}`
}
