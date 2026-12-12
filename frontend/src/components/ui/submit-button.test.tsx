import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SubmitButton } from './submit-button'

const HINT = 'Server is waking up, this can take up to a minute…'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('SubmitButton', () => {
  it('is an enabled submit button with its label while idle', () => {
    render(<SubmitButton pending={false} pendingLabel="Booking…">Confirm booking</SubmitButton>)

    const button = screen.getByRole('button', { name: 'Confirm booking' })
    expect(button).toHaveAttribute('type', 'submit')
    expect(button).toBeEnabled()
  })

  it('is disabled with its pending label while pending, and hints at a cold start after 5 seconds', () => {
    render(<SubmitButton pending pendingLabel="Booking…">Confirm booking</SubmitButton>)

    expect(screen.getByRole('button', { name: 'Booking…' })).toBeDisabled()
    expect(screen.queryByText(HINT)).not.toBeInTheDocument()

    act(() => vi.advanceTimersByTime(5000))

    expect(screen.getByRole('status')).toHaveTextContent(HINT)
  })
})
