// A calendar-style block (DEC / 24) in the browser's time zone. The full date is written next to
// it as text, so this is decorative for screen readers.
export function DateBlock({ iso }: { iso: string }) {
  const date = new Date(iso)
  const month = date.toLocaleString('en-IN', { month: 'short' }).toUpperCase()
  return (
    <div
      aria-hidden="true"
      className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-100"
    >
      <span className="text-[0.65rem] font-semibold tracking-wider">{month}</span>
      <span className="font-display text-xl leading-none font-bold">{date.getDate()}</span>
    </div>
  )
}
