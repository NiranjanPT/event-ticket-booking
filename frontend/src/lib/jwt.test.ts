import { describe, expect, it } from 'vitest'
import { aToken, aTokenWithPayload } from '../test/fixtures'
import { isTokenExpired } from './jwt'

const NOW = new Date('2026-12-20T12:00:00.000Z')
const NOW_SECONDS = NOW.getTime() / 1000

describe('isTokenExpired', () => {
  it.each([
    { label: 'expires in an hour', token: aToken({ expiresAt: new Date(NOW.getTime() + 3_600_000) }), expected: false },
    { label: 'expired a second ago', token: aToken({ expiresAt: new Date(NOW.getTime() - 1_000) }), expected: true },
    { label: 'expires exactly now', token: aToken({ expiresAt: NOW }), expected: true },
    { label: 'has no exp claim', token: aTokenWithPayload({ sub: 'x', role: 'user' }), expected: true },
    { label: 'has a non-numeric exp', token: aTokenWithPayload({ exp: String(NOW_SECONDS + 3600) }), expected: true },
    { label: 'does not have three parts', token: 'not-a-jwt', expected: true },
    { label: 'has a payload that is not JSON', token: 'aGVhZGVy.bm90IGpzb24.sig', expected: true },
    { label: 'has a payload that is not base64url', token: 'header.%%%.sig', expected: true },
  ])('a token that $label → expired: $expected', ({ token, expected }) => {
    expect(isTokenExpired(token, NOW)).toBe(expected)
  })
})
