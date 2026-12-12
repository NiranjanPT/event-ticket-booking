import { afterEach, describe, expect, it, vi } from 'vitest'
import { isoToLocalDateTime, localDateTimeToIso, localDateToIso, paiseToRupees, rupeesToPaise } from './form-values'

// Node reads TZ again whenever it changes, so each test can pick its zone.
afterEach(() => {
  vi.unstubAllEnvs()
})

describe('rupeesToPaise', () => {
  it.each([
    ['0', 0],
    ['499', 49900],
    ['499.5', 49950],
    ['4999.99', 499999],
    [' 25 ', 2500],
  ])('%j rupees is %d paise', (text, paise) => {
    expect(rupeesToPaise(text)).toBe(paise)
  })

  it('treats an empty field as no value', () => {
    expect(rupeesToPaise('  ')).toBeUndefined()
  })

  // NaN reaches the API as "NaN" (query) or null (JSON), so the API's own message is shown (D52).
  it.each(['abc', '-5', '1.234', '1e3'])('turns %j into NaN for the API to reject', (text) => {
    expect(rupeesToPaise(text)).toBeNaN()
  })
})

describe('paiseToRupees', () => {
  it.each([
    [0, '0'],
    [149900, '1499'],
    [49950, '499.5'],
    [1, '0.01'],
  ])('%d paise is %j rupees', (paise, text) => {
    expect(paiseToRupees(paise)).toBe(text)
  })
})

describe('localDateToIso', () => {
  it('gives the start of the local day with the local offset', () => {
    vi.stubEnv('TZ', 'Asia/Kolkata')
    expect(localDateToIso('2026-12-24', 'start')).toBe('2026-12-24T00:00:00+05:30')
  })

  it('gives the last second of the local day as the end', () => {
    vi.stubEnv('TZ', 'Asia/Kolkata')
    expect(localDateToIso('2026-12-24', 'end')).toBe('2026-12-24T23:59:59+05:30')
  })

  it('writes a zone west of UTC with a minus sign', () => {
    vi.stubEnv('TZ', 'America/New_York')
    expect(localDateToIso('2026-12-24', 'start')).toBe('2026-12-24T00:00:00-05:00')
  })

  it('passes text that is not a date through, for the API to reject', () => {
    expect(localDateToIso('soon', 'start')).toBe('soon')
  })
})

describe('datetime-local values', () => {
  it('turns a local date-time into a UTC ISO instant', () => {
    vi.stubEnv('TZ', 'Asia/Kolkata')
    expect(localDateTimeToIso('2026-12-24T20:00')).toBe('2026-12-24T14:30:00.000Z')
  })

  it('keeps an empty or unreadable value as typed, for the API to reject', () => {
    expect(localDateTimeToIso('')).toBe('')
    expect(localDateTimeToIso('tomorrow')).toBe('tomorrow')
  })

  it('turns an ISO instant into the local value a datetime-local input expects', () => {
    vi.stubEnv('TZ', 'Asia/Kolkata')
    expect(isoToLocalDateTime('2026-12-24T14:30:00.000Z')).toBe('2026-12-24T20:00')
  })
})
