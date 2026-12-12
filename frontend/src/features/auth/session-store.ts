import type { User } from '../../api/types'
import { isTokenExpired } from '../../lib/jwt'

export interface Session {
  token: string
  user: User
}

export interface SessionStore {
  get(): Session | null
  save(session: Session): void
  clear(): void
  subscribe(listener: () => void): () => void
}

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const SESSION_KEY = 'event-booking.session'

function isUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) return false
  const user = value as Record<string, unknown>
  return (
    typeof user.id === 'string' &&
    typeof user.name === 'string' &&
    typeof user.email === 'string' &&
    (user.role === 'user' || user.role === 'admin')
  )
}

function isSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false
  const session = value as Record<string, unknown>
  return typeof session.token === 'string' && isUser(session.user)
}

function parse(raw: string | null): unknown {
  if (raw === null) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

// The one source of truth for who is signed in. It lives outside React so that the HTTP client can
// end the session on a 401, and React reads it through useSyncExternalStore.
// Storage can be missing or throw (private browsing, a full quota, storage disabled), so every call
// is guarded; the session then still lives in memory for this tab.
export function createSessionStore(storage: KeyValueStorage | undefined, now: () => Date = () => new Date()): SessionStore {
  const listeners = new Set<() => void>()

  function read(): string | null {
    try {
      return storage?.getItem(SESSION_KEY) ?? null
    } catch {
      return null
    }
  }

  function write(value: string): void {
    try {
      storage?.setItem(SESSION_KEY, value)
    } catch {
      // Kept in memory only.
    }
  }

  function remove(): void {
    try {
      storage?.removeItem(SESSION_KEY)
    } catch {
      // Nothing more can be done; the in-memory session is cleared anyway.
    }
  }

  function load(): Session | null {
    const raw = read()
    const stored = parse(raw)
    if (isSession(stored) && !isTokenExpired(stored.token, now())) return stored
    if (raw !== null) remove()
    return null
  }

  let current = load()

  function set(next: Session | null): void {
    current = next
    listeners.forEach((listener) => listener())
  }

  return {
    get: () => current,
    save(session) {
      write(JSON.stringify(session))
      set(session)
    },
    clear() {
      remove()
      set(null)
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

function browserStorage(): KeyValueStorage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

export const sessionStore = createSessionStore(browserStorage())
