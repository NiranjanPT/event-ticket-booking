function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  return atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='))
}

function expiryInSeconds(token: string): number | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const payload: unknown = JSON.parse(decodeBase64Url(parts[1]))
    if (typeof payload !== 'object' || payload === null || !('exp' in payload)) return null
    return typeof payload.exp === 'number' ? payload.exp : null
  } catch {
    return null
  }
}

// Reads `exp` only, without checking the signature: the client uses this to decide whether to show
// the app at all, and the API still verifies every request. A token that can't be read counts as
// expired, so a corrupted session is a logged-out session.
export function isTokenExpired(token: string, now: Date): boolean {
  const exp = expiryInSeconds(token)
  return exp === null || exp * 1000 <= now.getTime()
}
