import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '../../lib/date-time'
import { anEvent } from '../../test/fixtures'
import { EventCard } from './event-card'

const NOW = new Date('2026-12-12T10:00:00.000Z')

function renderCard(overrides: Parameters<typeof anEvent>[0] = {}, onBook = vi.fn()) {
  const event = anEvent(overrides)
  render(<EventCard event={event} now={NOW} onBook={onBook} />)
  return { event, onBook }
}

describe('EventCard', () => {
  it('shows the name, venue, category, date and price', () => {
    const { event } = renderCard()

    const card = screen.getByRole('article', { name: 'Monsoon Jazz Night' })
    expect(card).toHaveTextContent('Harbour Hall, Mumbai')
    expect(card).toHaveTextContent('Concert')
    expect(card).toHaveTextContent(formatDateTime(event.startsAt))
    expect(card).toHaveTextContent('₹1,499.00')
  })

  it('shows a free event as Free', () => {
    renderCard({ priceInPaise: 0 })

    expect(screen.getByRole('article')).toHaveTextContent('Free')
  })

  it.each([
    [120, '120 seats left'],
    [10, '10 seats left'],
    [9, 'Only 9 left'],
    [1, 'Only 1 left'],
    [0, 'Sold out'],
  ])('with %d seats, says %j', (seatsAvailable, text) => {
    renderCard({ seatsAvailable })

    expect(screen.getByTestId('seats')).toHaveTextContent(text)
  })

  it('offers Book for an upcoming event with seats, and hands the event over', async () => {
    const { event, onBook } = renderCard()

    await userEvent.click(screen.getByRole('button', { name: 'Book' }))

    expect(onBook).toHaveBeenCalledWith(event)
  })

  it.each([
    [{ seatsAvailable: 0 }, 'Sold out'],
    [{ startsAt: '2026-12-12T09:00:00.000Z' }, 'Started'],
    [{ startsAt: '2026-12-12T09:00:00.000Z', seatsAvailable: 0 }, 'Started'],
  ])('disables the button with the reason when %j', (overrides, reason) => {
    renderCard(overrides)

    expect(screen.getByRole('button', { name: reason })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Book' })).not.toBeInTheDocument()
  })
})
