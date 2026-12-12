import { useEffect, useState } from 'react'

export const SLOW_HINT_DELAY_MS = 5000

// True once an action has been pending for `delayMs`. The API sleeps on Render's free tier, and the
// first request after a nap can take up to a minute, so people need to know the wait is expected.
export function useSlowHint(pending: boolean, delayMs = SLOW_HINT_DELAY_MS): boolean {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (!pending) return
    const timer = setTimeout(() => setSlow(true), delayMs)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [pending, delayMs])

  return pending && slow
}
