import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { errorBody, stubEndpoint } from '../../test/api-handlers'
import { aSession, anEvent } from '../../test/fixtures'
import { renderApp } from '../../test/render-app'

const JAZZ = anEvent({ id: 'e1', name: 'Monsoon Jazz Night', startsAt: '2030-01-10T14:00:00.000Z' })

afterEach(() => {
  vi.unstubAllEnvs()
})

function filters() {
  return within(screen.getByRole('search', { name: 'Filter events' }))
}

function location() {
  return screen.getByTestId('location').textContent
}

describe('EventsPage filters', () => {
  it('fills the form from the URL and searches with API values', async () => {
    const calls = stubEndpoint('get', '/api/events/search', [JAZZ])

    renderApp({ route: '/?name=jazz&category=concert&minPrice=500', session: aSession() })

    expect(await screen.findByRole('article', { name: 'Monsoon Jazz Night' })).toBeInTheDocument()
    expect(filters().getByLabelText('Event name')).toHaveValue('jazz')
    expect(filters().getByLabelText('Category')).toHaveValue('concert')
    expect(filters().getByLabelText('Min price (₹)')).toHaveValue('500')
    expect(calls.map((call) => call.url.search)).toEqual(['?name=jazz&category=concert&minPrice=50000'])
  })

  it('writes the typed filters to the URL on Search, and sends dates as local days and prices in paise', async () => {
    vi.stubEnv('TZ', 'Asia/Kolkata')
    stubEndpoint('get', '/api/events', [JAZZ])
    const calls = stubEndpoint('get', '/api/events/search', [JAZZ])
    renderApp({ session: aSession() })
    await screen.findByRole('article')

    await userEvent.type(filters().getByLabelText('Event name'), 'jazz')
    await userEvent.type(filters().getByLabelText('Venue'), 'Mumbai')
    await userEvent.selectOptions(filters().getByLabelText('Category'), 'concert')
    await userEvent.type(filters().getByLabelText('From'), '2030-01-01')
    await userEvent.type(filters().getByLabelText('To'), '2030-01-31')
    await userEvent.type(filters().getByLabelText('Min price (₹)'), '0')
    await userEvent.type(filters().getByLabelText('Max price (₹)'), '1499.5')
    await userEvent.click(filters().getByRole('button', { name: 'Search' }))

    await vi.waitFor(() => expect(calls).toHaveLength(1))
    expect(location()).toBe('/?name=jazz&venue=Mumbai&category=concert&from=2030-01-01&to=2030-01-31&minPrice=0&maxPrice=1499.5')
    expect(calls[0].url.search).toBe(
      '?name=jazz&venue=Mumbai&category=concert&from=2030-01-01T00%3A00%3A00%2B05%3A30&to=2030-01-31T23%3A59%3A59%2B05%3A30&minPrice=0&maxPrice=149950',
    )
  })

  it('Clear filters empties the form and the URL, and lists every event again', async () => {
    stubEndpoint('get', '/api/events/search', [])
    const listCalls = stubEndpoint('get', '/api/events', [JAZZ])
    renderApp({ route: '/?venue=Pune', session: aSession() })

    expect(await screen.findByText('No events match your filters')).toBeInTheDocument()
    await userEvent.click(filters().getByRole('button', { name: 'Clear filters' }))

    expect(await screen.findByRole('article', { name: 'Monsoon Jazz Night' })).toBeInTheDocument()
    expect(location()).toBe('/')
    expect(filters().getByLabelText('Venue')).toHaveValue('')
    expect(listCalls).toHaveLength(1)
  })

  it("shows the API's validation messages under the filters they are about", async () => {
    stubEndpoint(
      'get',
      '/api/events/search',
      errorBody('VALIDATION_ERROR', 'Request validation failed', { minPrice: 'must not be greater than maxPrice', from: 'must not be after to' }),
      400,
    )

    renderApp({ route: '/?minPrice=900&maxPrice=100&from=2030-02-01&to=2030-01-01', session: aSession() })

    expect(await filters().findByText('must not be greater than maxPrice')).toBeInTheDocument()
    expect(filters().getByLabelText('Min price (₹)')).toHaveAccessibleDescription('must not be greater than maxPrice')
    expect(filters().getByLabelText('From')).toHaveAccessibleDescription('must not be after to')
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
  })

  it('folds venue, dates and prices behind a More filters toggle for small screens, keeping name and category in view', async () => {
    stubEndpoint('get', '/api/events', [JAZZ])
    renderApp({ session: aSession() })
    await screen.findByRole('article')

    const toggle = filters().getByRole('button', { name: 'More filters' })
    const more = document.getElementById(toggle.getAttribute('aria-controls') ?? '')

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    for (const label of ['Venue', 'From', 'To', 'Min price (₹)', 'Max price (₹)']) {
      expect(more).toContainElement(filters().getByLabelText(label))
    }
    for (const label of ['Event name', 'Category']) {
      expect(more).not.toContainElement(filters().getByLabelText(label))
    }

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })
})
