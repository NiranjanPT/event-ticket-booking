import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Booking } from '../../api/types'
import { formatDateTime } from '../../lib/date-time'
import { errorBody, stubEndpoint } from '../../test/api-handlers'
import { aBooking, aSession } from '../../test/fixtures'
import { renderApp } from '../../test/render-app'

const UPCOMING = { id: 'ev1', code: 'JAZZ-NIGHT', name: 'Monsoon Jazz Night', venue: 'Harbour Hall, Mumbai', startsAt: '2030-01-10T14:00:00.000Z' }
const CONFIRMED = aBooking({ id: 'b1', event: UPCOMING, tickets: 2, totalPriceInPaise: 299800, bookedAt: '2026-12-12T09:00:00.000Z' })
const CANCELLED = aBooking({
  id: 'b2',
  event: { ...UPCOMING, id: 'ev2', code: 'DEVCONF', name: 'DevConf Pune' },
  status: 'cancelled',
  cancelledAt: '2026-12-12T10:00:00.000Z',
})
const STARTED = aBooking({ id: 'b3', event: { ...UPCOMING, id: 'ev3', code: 'OLD-GIG', name: 'Old Gig', startsAt: '2020-01-01T10:00:00.000Z' } })
const REMOVED = aBooking({ id: 'b4', event: null, status: 'cancelled', tickets: 1, totalPriceInPaise: 149900 })

async function renderBookings(bookings: Booking[]) {
  const listCalls = stubEndpoint('get', '/api/bookings/me', bookings)
  renderApp({ route: '/bookings', session: aSession() })
  if (bookings.length > 0) await screen.findAllByRole('article')
  return { listCalls }
}

function card(name: string) {
  return within(screen.getByRole('article', { name }))
}

describe('MyBookingsPage', () => {
  describe('the list', () => {
    it('shows placeholders while loading', async () => {
      stubEndpoint('get', '/api/bookings/me', [CONFIRMED])
      renderApp({ route: '/bookings', session: aSession() })

      expect(screen.getByRole('status', { name: 'Loading bookings' })).toBeInTheDocument()
      expect(await screen.findByRole('article')).toBeInTheDocument()
    })

    it('shows each booking with its status, event, tickets, total and when it was booked', async () => {
      await renderBookings([CONFIRMED, CANCELLED])

      const confirmed = card('Monsoon Jazz Night')
      expect(confirmed.getByText('Confirmed')).toBeInTheDocument()
      expect(confirmed.getByText('JAZZ-NIGHT')).toBeInTheDocument()
      expect(confirmed.getByText(formatDateTime(UPCOMING.startsAt))).toBeInTheDocument()
      expect(confirmed.getByText('2 tickets')).toBeInTheDocument()
      expect(confirmed.getByText('₹2,998.00')).toBeInTheDocument()
      expect(confirmed.getByText(`Booked ${formatDateTime(CONFIRMED.bookedAt)}`)).toBeInTheDocument()
      expect(card('DevConf Pune').getByText('Cancelled')).toBeInTheDocument()
    })

    it('shows a booking whose event was deleted as Event removed', async () => {
      await renderBookings([REMOVED])

      expect(card('Event removed').getByText('1 ticket')).toBeInTheDocument()
    })

    it('invites people to browse events when they have no bookings', async () => {
      await renderBookings([])

      expect(await screen.findByText('No bookings yet')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/')
    })

    it('shows the error with Retry', async () => {
      stubEndpoint('get', '/api/bookings/me', errorBody('INTERNAL_ERROR', 'Something went wrong'), 500)
      renderApp({ route: '/bookings', session: aSession() })

      expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
    })
  })

  describe('the Cancel button', () => {
    it('is offered only for a confirmed booking of an upcoming event', async () => {
      await renderBookings([CONFIRMED, CANCELLED, STARTED, REMOVED])

      expect(card('Monsoon Jazz Night').getByRole('button', { name: 'Cancel booking' })).toBeEnabled()
      expect(card('DevConf Pune').queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
      expect(card('Old Gig').queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
      expect(card('Old Gig').getByText('Event started')).toBeInTheDocument()
      expect(card('Event removed').queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
    })
  })

  describe('cancelling', () => {
    async function askToCancel() {
      const result = await renderBookings([CONFIRMED])
      await userEvent.click(card('Monsoon Jazz Night').getByRole('button', { name: 'Cancel booking' }))
      return { ...result, dialog: within(screen.getByRole('dialog', { name: 'Cancel this booking?' })) }
    }

    it('asks first, naming the event, and Keep booking sends nothing', async () => {
      const cancelCalls = stubEndpoint('post', '/api/bookings/b1/cancel', CONFIRMED)
      const { dialog } = await askToCancel()

      expect(dialog.getByText(/Monsoon Jazz Night/)).toBeInTheDocument()
      expect(dialog.getByRole('button', { name: 'Keep booking' })).toHaveFocus()
      await userEvent.click(dialog.getByRole('button', { name: 'Keep booking' }))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(cancelCalls).toHaveLength(0)
    })

    it('cancels on confirm, says so and reloads the bookings', async () => {
      const cancelCalls = stubEndpoint('post', '/api/bookings/b1/cancel', { ...CONFIRMED, status: 'cancelled' })
      const { dialog, listCalls } = await askToCancel()

      await userEvent.click(dialog.getByRole('button', { name: 'Yes, cancel it' }))

      expect(await screen.findByText('Booking cancelled')).toBeInTheDocument()
      expect(cancelCalls).toHaveLength(1)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await vi.waitFor(() => expect(listCalls).toHaveLength(2))
    })

    it('shows a 409 as a toast and reloads the bookings', async () => {
      stubEndpoint('post', '/api/bookings/b1/cancel', errorBody('ALREADY_CANCELLED', 'This booking is already cancelled'), 409)
      const { dialog, listCalls } = await askToCancel()

      await userEvent.click(dialog.getByRole('button', { name: 'Yes, cancel it' }))

      expect(await screen.findByText('This booking is already cancelled')).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await vi.waitFor(() => expect(listCalls).toHaveLength(2))
    })
  })
})
