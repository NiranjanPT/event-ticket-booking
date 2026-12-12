import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Event } from '../../api/types'
import { stubEndpoint } from '../../test/api-handlers'
import { aSession, anEvent } from '../../test/fixtures'
import { renderApp } from '../../test/render-app'

const JAZZ = anEvent({ id: 'e1', name: 'Monsoon Jazz Night', startsAt: '2030-01-10T14:00:00.000Z', seatsAvailable: 3, priceInPaise: 149900 })

async function openDialog(event: Event = JAZZ) {
  stubEndpoint('get', '/api/events', [event])
  renderApp({ session: aSession() })
  const card = await screen.findByRole('article', { name: event.name })
  const bookButton = within(card).getByRole('button', { name: 'Book' })
  await userEvent.click(bookButton)
  return { dialog: screen.getByRole('dialog', { name: `Book ${event.name}` }), bookButton }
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
})
