import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Event } from '../../api/types'
import { errorBody, stubEndpoint } from '../../test/api-handlers'
import { aBooking, aSession, anEvent } from '../../test/fixtures'
import { renderApp } from '../../test/render-app'

const JAZZ = anEvent({ id: 'e1', name: 'Monsoon Jazz Night', startsAt: '2030-01-10T14:00:00.000Z', seatsAvailable: 3, priceInPaise: 149900 })

async function openDialog(event: Event = JAZZ) {
  const listCalls = stubEndpoint('get', '/api/events', [event])
  renderApp({ session: aSession() })
  const card = await screen.findByRole('article', { name: event.name })
  const bookButton = within(card).getByRole('button', { name: 'Book' })
  await userEvent.click(bookButton)
  return { dialog: screen.getByRole('dialog', { name: `Book ${event.name}` }), bookButton, listCalls }
}

describe('BookDialog', () => {
  describe('as a dialog', () => {
    it('opens from Book, labelled with the event, and moves focus to the ticket count', async () => {
      const { dialog } = await openDialog()

      expect(dialog).toHaveAttribute('aria-modal', 'true')
      expect(within(dialog).getByLabelText('Tickets')).toHaveFocus()
    })

    it('closes on Escape and gives focus back to the Book button', async () => {
      const { bookButton } = await openDialog()

      await userEvent.keyboard('{Escape}')

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(bookButton).toHaveFocus()
    })

    it('closes with its Close button', async () => {
      const { dialog } = await openDialog()

      await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  describe('the ticket stepper', () => {
    it('starts at 1 ticket, with no way below it', async () => {
      const { dialog } = await openDialog()

      expect(within(dialog).getByLabelText('Tickets')).toHaveValue(1)
      expect(within(dialog).getByRole('button', { name: 'Fewer tickets' })).toBeDisabled()
    })

    it('stops at the seats left', async () => {
      const { dialog } = await openDialog()
      const more = within(dialog).getByRole('button', { name: 'More tickets' })

      await userEvent.click(more)
      await userEvent.click(more)

      expect(within(dialog).getByLabelText('Tickets')).toHaveValue(3)
      expect(more).toBeDisabled()
    })

    it('clamps a typed count to 1..seats left', async () => {
      const { dialog } = await openDialog()
      const input = within(dialog).getByLabelText('Tickets')

      await userEvent.clear(input)
      await userEvent.type(input, '10')
      await userEvent.tab()
      expect(input).toHaveValue(3)

      await userEvent.clear(input)
      await userEvent.type(input, '0')
      await userEvent.tab()
      expect(input).toHaveValue(1)
    })

    it('shows the total live as the count changes', async () => {
      const { dialog } = await openDialog()

      expect(within(dialog).getByTestId('total')).toHaveTextContent('₹1,499.00')
      await userEvent.click(within(dialog).getByRole('button', { name: 'More tickets' }))
      expect(within(dialog).getByTestId('total')).toHaveTextContent('₹2,998.00')
    })
  })

  describe('confirming', () => {
    it('books the chosen count, closes, says so and reloads the events', async () => {
      const bookCalls = stubEndpoint('post', '/api/events/e1/book', aBooking({ tickets: 2 }), 201)
      const { dialog, listCalls } = await openDialog()

      await userEvent.click(within(dialog).getByRole('button', { name: 'More tickets' }))
      await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))

      expect(await screen.findByText('Booked 2 tickets for Monsoon Jazz Night')).toBeInTheDocument()
      expect(bookCalls.map((call) => call.body)).toEqual([{ tickets: 2 }])
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await vi.waitFor(() => expect(listCalls).toHaveLength(2))
    })

    it.each([
      ['NOT_ENOUGH_SEATS', 'Not enough seats available'],
      ['EVENT_ALREADY_STARTED', 'This event has already started'],
    ])('shows a 409 %s in the dialog and reloads the events', async (code, message) => {
      stubEndpoint('post', '/api/events/e1/book', errorBody(code, message), 409)
      const { dialog, listCalls } = await openDialog()

      await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(message)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      await vi.waitFor(() => expect(listCalls).toHaveLength(2))
    })

    it('shows a ticket-count error under the stepper', async () => {
      stubEndpoint(
        'post',
        '/api/events/e1/book',
        errorBody('INVALID_TICKET_COUNT', 'Ticket count must be a positive integer', { tickets: 'must be an integer of at least 1' }),
        400,
      )
      const { dialog } = await openDialog()

      await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))

      expect(await within(dialog).findByText('must be an integer of at least 1')).toBeInTheDocument()
      expect(within(dialog).getByLabelText('Tickets')).toHaveAccessibleDescription('must be an integer of at least 1')
    })
  })
})
