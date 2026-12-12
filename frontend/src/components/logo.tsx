import { Link } from 'react-router'

export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={className}>
      <defs>
        <linearGradient id="eventify-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#eventify-mark)" />
      <path
        d="M8 11a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.5a2.5 2.5 0 0 0 0 5V21a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2v-2.5a2.5 2.5 0 0 0 0-5Z"
        fill="#fff"
      />
      <path d="M19 9v14" stroke="#4f46e5" strokeWidth="1.5" strokeDasharray="2 2" />
    </svg>
  )
}

// The brand, linking home. The accessible name is the app's name.
export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 rounded-lg">
      <LogoMark />
      <span className="font-display text-xl font-bold tracking-tight text-slate-900">Eventify</span>
    </Link>
  )
}
