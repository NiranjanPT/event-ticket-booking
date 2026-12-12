// Every failed API call rejects with this. `code` is the SPEC's stable error code (section 7);
// `message` is written for people; `details` maps a field to its first validation message.
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: Record<string, string>

  constructor(status: number, code: string, message: string, details?: Record<string, string>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

// Codes the client makes up when the API itself didn't answer with its error envelope.
export const NETWORK_ERROR = 'NETWORK_ERROR'
export const UNEXPECTED_RESPONSE = 'UNEXPECTED_RESPONSE'
export const TIMEOUT = 'TIMEOUT'
