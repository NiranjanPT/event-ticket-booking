import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { errorBody, stubEndpoint } from '../../test/api-handlers'
import { aSession, anEvent } from '../../test/fixtures'
import { renderApp } from '../../test/render-app'

const JAZZ = anEvent({ id: 'e1', name: 'Monsoon Jazz Night', startsAt: '2030-01-10T14:00:00.000Z' })
const DEVCONF = anEvent({ id: 'e2', code: 'DEVCONF', name: 'DevConf Pune', category: 'conference', startsAt: '2030-02-01T04:00:00.000Z' })

describe('EventsPage', () => {
  it('shows card-shaped placeholders while the events load', async () => {
    stubEndpoint('get', '/api/events', [JAZZ])

    renderApp({ session: aSession() })

    expect(screen.getByRole('status', { name: 'Loading events' })).toBeInTheDocument()
    // Let the request finish, so it can't land in the next test's handler.
    expect(await screen.findByRole('article')).toBeInTheDocument()
  })

  it('lists the upcoming events as cards, in the order the API sends them', async () => {
    const calls = stubEndpoint('get', '/api/events', [JAZZ, DEVCONF])

    renderApp({ session: aSession() })

    const cards = await screen.findAllByRole('article')
    expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual(['Monsoon Jazz Night', 'DevConf Pune'])
    expect(calls).toHaveLength(1)
    expect(screen.queryByRole('status', { name: 'Loading events' })).not.toBeInTheDocument()
  })

  it('says so when there are no upcoming events', async () => {
    stubEndpoint('get', '/api/events', [])

    renderApp({ session: aSession() })

    expect(await screen.findByText('No upcoming events yet')).toBeInTheDocument()
  })

  it('shows the error with a Retry button that loads the events again', async () => {
    stubEndpoint('get', '/api/events', errorBody('INTERNAL_ERROR', 'Something went wrong'), 500)
    renderApp({ session: aSession() })

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')

    stubEndpoint('get', '/api/events', [JAZZ])
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByRole('article', { name: 'Monsoon Jazz Night' })).toBeInTheDocument()
  })
})
