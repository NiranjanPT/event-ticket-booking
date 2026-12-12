import { SLOW_HINT } from './submit-button'

function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-md bg-slate-200 ${className}`} />
}

export function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex gap-4">
        <Bar className="h-14 w-14 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Bar className="h-4 w-20 rounded-full" />
          <Bar className="h-5 w-3/4" />
        </div>
      </div>
      <div className="mt-5 space-y-2">
        <Bar className="h-4 w-2/3" />
        <Bar className="h-4 w-1/2" />
      </div>
      <div className="mt-6 flex items-end justify-between">
        <Bar className="h-6 w-24" />
        <Bar className="h-9 w-20 rounded-lg" />
      </div>
    </div>
  )
}

// A grid of card placeholders, announced once as a status. After 5 s it explains the wait.
export function CardGridSkeleton({ label, slow, count = 6 }: { label: string; slow: boolean; count?: number }) {
  return (
    <div role="status" aria-label={label}>
      {slow && <p className="mb-4 text-center text-sm text-slate-500">{SLOW_HINT}</p>}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }, (_, index) => (
          <CardSkeleton key={index} />
        ))}
      </div>
    </div>
  )
}
