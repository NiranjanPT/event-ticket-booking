import { describe, expect, it } from 'vitest'
import { formatMoney } from './money'

describe('formatMoney', () => {
  it.each([
    { paise: 0, expected: 'Free' },
    { paise: 99, expected: '₹0.99' },
    { paise: 100, expected: '₹1.00' },
    { paise: 149900, expected: '₹1,499.00' },
    { paise: 1234567800, expected: '₹1,23,45,678.00' },
  ])('formats $paise paise as $expected', ({ paise, expected }) => {
    expect(formatMoney(paise)).toBe(expected)
  })
})
