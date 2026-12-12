import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SLOW_HINT_DELAY_MS, useSlowHint } from './use-slow-hint'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useSlowHint', () => {
  it('waits 5 seconds by default', () => {
    expect(SLOW_HINT_DELAY_MS).toBe(5000)
  })

  it('is false while idle, however long it waits', () => {
    const { result } = renderHook(() => useSlowHint(false))

    act(() => vi.advanceTimersByTime(60_000))

    expect(result.current).toBe(false)
  })

  it('turns true only after the action has been pending for the delay', () => {
    const { result } = renderHook(() => useSlowHint(true))

    act(() => vi.advanceTimersByTime(4999))
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe(true)
  })

  it('turns false again when the action ends, and restarts the wait next time', () => {
    const { result, rerender } = renderHook(({ pending }) => useSlowHint(pending), { initialProps: { pending: true } })
    act(() => vi.advanceTimersByTime(5000))

    rerender({ pending: false })
    expect(result.current).toBe(false)

    rerender({ pending: true })
    act(() => vi.advanceTimersByTime(4999))
    expect(result.current).toBe(false)
  })
})
