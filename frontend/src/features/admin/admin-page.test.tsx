import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { errorBody, stubEndpoint } from '../../test/api-handlers'
import { aSession, anAdmin, anEvent } from '../../test/fixtures'
import { renderApp } from '../../test/render-app'

const JAZZ = anEvent({ id: 'e1', code: 'JAZZ-NIGHT', name: 'Monsoon Jazz Night', startsAt: '2030-01-10T14:00:00.000Z', seatsAvailable: 120 })
const DEVCONF = anEvent({ id: 'e2', code: 'DEVCONF', name: 'DevConf Pune', category: 'conference', priceInPaise: 0, startsAt: '2030-02-01T04:00:00.000Z' })

async function renderAdmin() {
  const listCalls = stubEndpoint('get', '/api/events', [JAZZ, DEVCONF])
  renderApp({ route: '/admin', session: aSession({ user: anAdmin() }) })
  await screen.findByRole('table', { name: 'Upcoming events' })
  return { listCalls }
}

function row(name: string) {
  return within(screen.getByRole('row', { name: new RegExp(name) }))
}

describe('AdminPage', () => {
  it('lists the upcoming events in a table with their code, price and seats', async () => {
    await renderAdmin()

    expect(screen.getAllByRole('row')).toHaveLength(3)
    expect(row('Monsoon Jazz Night').getByText('JAZZ-NIGHT')).toBeInTheDocument()
    expect(row('Monsoon Jazz Night').getByText('₹1,499.00')).toBeInTheDocument()
    expect(row('Monsoon Jazz Night').getByText('120')).toBeInTheDocument()
    expect(row('DevConf Pune').getByText('Free')).toBeInTheDocument()
  })

  describe('delete', () => {
    async function askToDelete() {
      const result = await renderAdmin()
      await userEvent.click(row('Monsoon Jazz Night').getByRole('button', { name: 'Delete Monsoon Jazz Night' }))
      return { ...result, dialog: within(screen.getByRole('dialog', { name: 'Delete this event?' })) }
    }

    it('asks first, and Keep event sends nothing', async () => {
      const deleteCalls = stubEndpoint('delete', '/api/events/e1', null, 204)
      const { dialog } = await askToDelete()

      await userEvent.click(dialog.getByRole('button', { name: 'Keep event' }))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(deleteCalls).toHaveLength(0)
    })

    it('deletes on confirm, says so and reloads the table', async () => {
      const deleteCalls = stubEndpoint('delete', '/api/events/e1', null, 204)
      const { dialog, listCalls } = await askToDelete()

      await userEvent.click(dialog.getByRole('button', { name: 'Yes, delete it' }))

      expect(await screen.findByText('Event deleted')).toBeInTheDocument()
      expect(deleteCalls).toHaveLength(1)
      await vi.waitFor(() => expect(listCalls).toHaveLength(2))
    })

    it('shows EVENT_HAS_BOOKINGS as a toast', async () => {
      stubEndpoint('delete', '/api/events/e1', errorBody('EVENT_HAS_BOOKINGS', 'This event has confirmed bookings and cannot be deleted'), 409)
      const { dialog } = await askToDelete()

      await userEvent.click(dialog.getByRole('button', { name: 'Yes, delete it' }))

      expect(await screen.findByText('This event has confirmed bookings and cannot be deleted')).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  describe('add seats', () => {
    async function openAddSeats() {
      const result = await renderAdmin()
      await userEvent.click(row('Monsoon Jazz Night').getByRole('button', { name: 'Add seats to Monsoon Jazz Night' }))
      return result
    }

    it('adds the typed number of seats, says so and reloads the table', async () => {
      const addCalls = stubEndpoint('post', '/api/events/e1/add-seats', { ...JAZZ, seatsAvailable: 170 })
      const { listCalls } = await openAddSeats()

      await userEvent.type(row('Monsoon Jazz Night').getByLabelText('Seats to add'), '50')
      await userEvent.click(row('Monsoon Jazz Night').getByRole('button', { name: 'Add' }))

      expect(await screen.findByText('Added 50 seats to Monsoon Jazz Night')).toBeInTheDocument()
      expect(addCalls.map((call) => call.body)).toEqual([{ seats: 50 }])
      expect(row('Monsoon Jazz Night').queryByLabelText('Seats to add')).not.toBeInTheDocument()
      await vi.waitFor(() => expect(listCalls).toHaveLength(2))
    })

    it("shows the API's seat-count message under the field", async () => {
      stubEndpoint(
        'post',
        '/api/events/e1/add-seats',
        errorBody('INVALID_SEAT_COUNT', 'Seat count must be between 1 and 10000', { seats: 'must be at most 10000' }),
        400,
      )
      await openAddSeats()

      await userEvent.type(row('Monsoon Jazz Night').getByLabelText('Seats to add'), '20000')
      await userEvent.click(row('Monsoon Jazz Night').getByRole('button', { name: 'Add' }))

      expect(await row('Monsoon Jazz Night').findByText('must be at most 10000')).toBeInTheDocument()
      expect(row('Monsoon Jazz Night').getByLabelText('Seats to add')).toHaveAccessibleDescription('must be at most 10000')
    })

    it('shows a 409 as a toast', async () => {
      stubEndpoint('post', '/api/events/e1/add-seats', errorBody('EVENT_ALREADY_STARTED', 'This event has already started'), 409)
      await openAddSeats()

      await userEvent.type(row('Monsoon Jazz Night').getByLabelText('Seats to add'), '5')
      await userEvent.click(row('Monsoon Jazz Night').getByRole('button', { name: 'Add' }))

      expect(await screen.findByText('This event has already started')).toBeInTheDocument()
    })
  })
})
