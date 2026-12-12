import { describe, expect, it, vi } from 'vitest'
import { aSession, aToken, aUser } from '../../test/fixtures'
import { createSessionStore, SESSION_KEY } from './session-store'

const NOW = new Date('2026-12-20T12:00:00.000Z')
const clock = () => NOW
const validToken = aToken({ expiresAt: new Date(NOW.getTime() + 3_600_000) })
const session = aSession({ token: validToken })

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial))
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  }
}

function brokenStorage() {
  const fail = () => {
    throw new Error('storage is disabled')
  }
  return { getItem: fail, setItem: fail, removeItem: fail }
}

describe('session store', () => {
  describe('with working storage', () => {
    it('starts logged out when nothing is stored', () => {
      expect(createSessionStore(memoryStorage(), clock).get()).toBeNull()
    })

    it('returns the saved session and persists it as JSON', () => {
      const storage = memoryStorage()
      const store = createSessionStore(storage, clock)

      store.save(session)

      expect(store.get()).toEqual(session)
      expect(JSON.parse(storage.items.get(SESSION_KEY) ?? '')).toEqual(session)
    })

    it('reads a saved session back in a new store (a page reload)', () => {
      const storage = memoryStorage()
      createSessionStore(storage, clock).save(session)

      expect(createSessionStore(storage, clock).get()).toEqual(session)
    })

    it('returns the same object until the session changes', () => {
      const store = createSessionStore(memoryStorage({ [SESSION_KEY]: JSON.stringify(session) }), clock)

      expect(store.get()).toBe(store.get())
    })

    it('clear() logs out and removes the stored entry', () => {
      const storage = memoryStorage()
      const store = createSessionStore(storage, clock)
      store.save(session)

      store.clear()

      expect(store.get()).toBeNull()
      expect(storage.items.has(SESSION_KEY)).toBe(false)
    })

    it('notifies subscribers on save and clear, until they unsubscribe', () => {
      const store = createSessionStore(memoryStorage(), clock)
      const listener = vi.fn()
      const unsubscribe = store.subscribe(listener)

      store.save(session)
      store.clear()
      unsubscribe()
      store.save(session)

      expect(listener).toHaveBeenCalledTimes(2)
    })
  })

  describe('with an unusable stored entry', () => {
    it.each([
      { label: 'malformed JSON', stored: '{not json' },
      { label: 'JSON null', stored: 'null' },
      { label: 'no token', stored: JSON.stringify({ user: aUser() }) },
      { label: 'no user', stored: JSON.stringify({ token: validToken }) },
      { label: 'an unknown role', stored: JSON.stringify({ token: validToken, user: { ...aUser(), role: 'root' } }) },
      { label: 'a user without an email', stored: JSON.stringify({ token: validToken, user: { id: 'a', name: 'b', role: 'user' } }) },
      {
        label: 'an expired token',
        stored: JSON.stringify(aSession({ token: aToken({ expiresAt: new Date(NOW.getTime() - 1_000) }) })),
      },
    ])('treats $label as logged out and removes the entry', ({ stored }) => {
      const storage = memoryStorage({ [SESSION_KEY]: stored })

      expect(createSessionStore(storage, clock).get()).toBeNull()
      expect(storage.items.has(SESSION_KEY)).toBe(false)
    })
  })

  describe('with storage that throws (private mode, quota, disabled)', () => {
    it('starts logged out without throwing', () => {
      expect(createSessionStore(brokenStorage(), clock).get()).toBeNull()
    })

    it('keeps a saved session in memory for this tab', () => {
      const store = createSessionStore(brokenStorage(), clock)

      store.save(session)

      expect(store.get()).toEqual(session)
    })

    it('still logs out on clear()', () => {
      const store = createSessionStore(brokenStorage(), clock)
      store.save(session)

      store.clear()

      expect(store.get()).toBeNull()
    })
  })

  describe('with no storage at all', () => {
    it('works in memory', () => {
      const store = createSessionStore(undefined, clock)

      store.save(session)

      expect(store.get()).toEqual(session)
    })
  })
})
