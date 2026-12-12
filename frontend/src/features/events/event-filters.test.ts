import { afterEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_FILTERS, filterValuesFrom, searchParamsFrom, toEventFilters } from './event-filters'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('filter values in the URL', () => {
  it('reads every filter from the URL, with missing ones empty', () => {
    const values = filterValuesFrom(new URLSearchParams('name=jazz&category=concert&minPrice=500'))

    expect(values).toEqual({ ...EMPTY_FILTERS, name: 'jazz', category: 'concert', minPrice: '500' })
  })

  it('writes only the filters that are set', () => {
    const params = searchParamsFrom({ ...EMPTY_FILTERS, venue: 'Pune', to: '2026-12-31', maxPrice: ' ' })

    expect(params.toString()).toBe('venue=Pune&to=2026-12-31')
  })
})

describe('toEventFilters', () => {
  it('is empty when nothing is set, so the page lists events instead of searching', () => {
    expect(toEventFilters(EMPTY_FILTERS)).toEqual({})
  })

  it('trims text, turns dates into whole local days and rupees into paise', () => {
    vi.stubEnv('TZ', 'Asia/Kolkata')

    const filters = toEventFilters({
      name: ' jazz ',
      venue: 'Mumbai',
      category: 'concert',
      from: '2026-12-20',
      to: '2026-12-31',
      minPrice: '0',
      maxPrice: '1499.5',
    })

    expect(filters).toEqual({
      name: 'jazz',
      venue: 'Mumbai',
      category: 'concert',
      from: '2026-12-20T00:00:00+05:30',
      to: '2026-12-31T23:59:59+05:30',
      minPrice: 0,
      maxPrice: 149950,
    })
  })

  it('sends an unreadable price on, for the API to reject', () => {
    expect(toEventFilters({ ...EMPTY_FILTERS, minPrice: 'cheap' }).minPrice).toBeNaN()
  })
})
