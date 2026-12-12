# Event Ticket Booking System: specification

This is the contract the backend and frontend are built and tested against. If it disagrees with any other
document, this file wins. A change to it is a `docs:` commit made before the code that depends on it.

## 1. Conventions

| Topic | Rule |
|---|---|
| Base path | Every endpoint lives under `/api`. |
| Format | Request and response bodies are JSON (`Content-Type: application/json`). |
| Authentication | `Authorization: Bearer <jwt>`. The token lasts **1 hour**, and its payload is `{ sub: <userId>, role: "user" \| "admin" }`. |
| Money | Integer **paise** everywhere in the API (`priceInPaise`, `unitPriceInPaise`, `totalPriceInPaise`, and `minPrice`/`maxPrice` in search). ₹1,499.00 is `149900`. Only the UI converts to and from rupees. |
| Dates | ISO-8601 strings in UTC (`2026-12-24T14:30:00.000Z`), stored as UTC. |
| Ids | Responses use `id` (a string), never `_id`. |
| "Started" | An event has started when `startsAt <= now`. An event starting exactly now counts as started. "Upcoming" means `startsAt > now`. |
| Check order | Authentication (401), then role (403), then request validation (400), then existence (404), then state rules (409). The first failing check decides the response. A body that can't be read comes before all of them (A-24). |

## 2. Roles

| Auth level | Who | Missing or invalid token | Wrong role |
|---|---|---|---|
| public | anyone | n/a | n/a |
| user | any signed-in account, **including admins** | 401 `UNAUTHORIZED` | n/a |
| admin | accounts with `role: "admin"` (created only by the seed script) | 401 `UNAUTHORIZED` | 403 `FORBIDDEN` |

A token is invalid when it is missing, uses a scheme other than `Bearer` (the scheme name is matched case-insensitively), is malformed,
has a bad signature, is signed with an algorithm other than HS256, or has expired. A token is also invalid when its claims don't have the expected shape: `sub` must be a user id (24 hex characters) and `role` must be `user` or `admin`.

## 3. Endpoints

The brief defines 11 endpoints. `GET /api/health` is added for deployment health checks, which makes 12.

| # | Method | Path | Auth | Request | Success | Errors |
|---|---|---|---|---|---|---|
| 0 | GET | `/api/health` | public | none | 200 `{ "status": "ok" }` | none |
| 1 | POST | `/api/auth/register` | public | `{ name, email, password }` | 201 `{ user: User }` | 400 `VALIDATION_ERROR`, 409 `EMAIL_TAKEN` |
| 2 | POST | `/api/auth/login` | public | `{ email, password }` | 200 `{ token, user: User }` | 400 `VALIDATION_ERROR`, 401 `INVALID_CREDENTIALS` |
| 3 | GET | `/api/events` | user | none | 200 `Event[]`, upcoming only, sorted by `startsAt` ascending, then `id` (A-28) | 401 `UNAUTHORIZED` |
| 4 | GET | `/api/events/search` | user | query: `name, venue, category, from, to, minPrice, maxPrice` (all optional) | 200 `Event[]`, upcoming only, sorted by `startsAt` ascending, then `id` (A-28) | 400 `VALIDATION_ERROR`, 401 `UNAUTHORIZED` |
| 5 | POST | `/api/events` | admin | `{ code, name, venue, category, startsAt, priceInPaise, seatsAvailable }` | 201 `Event` | 400 `VALIDATION_ERROR`, 401 `UNAUTHORIZED`, 403 `FORBIDDEN`, 409 `EVENT_CODE_TAKEN` |
| 6 | PUT | `/api/events/:id` | admin | any subset of `{ code, name, venue, category, startsAt, priceInPaise }` | 200 `Event` | 400 `VALIDATION_ERROR`, 401 `UNAUTHORIZED`, 403 `FORBIDDEN`, 404 `EVENT_NOT_FOUND`, 409 `EVENT_CODE_TAKEN` |
| 7 | DELETE | `/api/events/:id` | admin | none | 204, no body | 401 `UNAUTHORIZED`, 403 `FORBIDDEN`, 404 `EVENT_NOT_FOUND`, 409 `EVENT_HAS_BOOKINGS` |
| 8 | POST | `/api/events/:id/book` | user | `{ tickets }` | 201 `Booking` | 400 `INVALID_TICKET_COUNT`, 401 `UNAUTHORIZED`, 404 `EVENT_NOT_FOUND`, 409 `EVENT_ALREADY_STARTED`, 409 `NOT_ENOUGH_SEATS` |
| 9 | POST | `/api/events/:id/add-seats` | admin | `{ seats }` | 200 `Event` | 400 `INVALID_SEAT_COUNT`, 401 `UNAUTHORIZED`, 403 `FORBIDDEN`, 404 `EVENT_NOT_FOUND`, 409 `EVENT_ALREADY_STARTED` |
| 10 | GET | `/api/bookings/me` | user | none | 200 `Booking[]`, the caller's own bookings, newest `bookedAt` first, then `id` descending (A-29); `[]` when there are none | 401 `UNAUTHORIZED` |
| 11 | POST | `/api/bookings/:id/cancel` | user (owner only) | none | 200 `Booking` with `status: "cancelled"` | 401 `UNAUTHORIZED`, 404 `BOOKING_NOT_FOUND`, 409 `ALREADY_CANCELLED`, 409 `EVENT_ALREADY_STARTED` |

`/api/events/search` is registered before `/api/events/:id`, so `search` is never read as an id.

### 3.1 Request validation

| Endpoint | Field | Rule |
|---|---|---|
| register | `name` | string, trimmed, not empty |
| register | `email` | valid email, trimmed and lowercased before it is stored or compared |
| register | `password` | string, at least 8 characters and at most 72 bytes in UTF-8. bcrypt ignores every byte after the 72nd, so a longer password would be silently cut short. |
| register | `role` | ignored if sent; every new account is `user` |
| login | `email`, `password` | both required strings. A wrong password and an unknown email return the **same** 401 message, after the same bcrypt work (A-31). |
| create event | `code` | string, trimmed, not empty, stored uppercased |
| create event | `name`, `venue` | string, trimmed, not empty |
| create event | `category` | one of `concert`, `conference`, `sports`, `theatre` |
| create event | `startsAt` | valid ISO-8601 date-time, strictly in the future |
| create event | `priceInPaise` | JSON integer, at least 0 |
| create event | `seatsAvailable` | JSON integer, at least 0 |
| update event | any field above except `seatsAvailable` | same rules as create. The body must contain at least one of these fields, otherwise `details.body: "must include at least one field to update"` (a body with only unknown keys counts as empty). A `seatsAvailable` key is rejected with 400 `VALIDATION_ERROR` and `details.seatsAvailable: "cannot be changed here; use add-seats"`. |
| search | `name`, `venue` | string, trimmed, at most 100 characters; case-insensitive partial match, with regex metacharacters escaped. A blank term counts as absent. |
| search | `category` | one of the four categories, exact match |
| search | `from`, `to` | ISO-8601 date-time, inclusive bounds on `startsAt`; `from` must not be after `to` (`details.from`). A `+` in an offset must be sent URL-encoded as `%2B`, because a raw `+` in a query string means a space. |
| search | `minPrice`, `maxPrice` | digits only (`"1e3"`, `"1.5"`, `"-1"`, `" 5"` are rejected), and the value must be a safe integer (`Number.isSafeInteger`); integer paise, inclusive bounds on `priceInPaise`; `minPrice` must not exceed `maxPrice` (`details.minPrice`) |
| search | any parameter | An empty value (`?category=`, as HTML forms send) counts as absent. A parameter given twice (`?name=a&name=b`) returns 400 with `details.<param>: "must be given at most once"`. Unknown parameters are ignored. |
| book | `tickets` | JSON integer, at least 1. `"2"`, `2.5`, `0`, `-1`, `null` or a missing key give 400 `INVALID_TICKET_COUNT`. |
| add-seats | `seats` | JSON integer, at least 1 and at most 10 000 per request. Anything else gives 400 `INVALID_SEAT_COUNT`, with `details.seats: "must be an integer of at least 1"`, or `"must be at most 10000"` above the cap. |

Unknown body fields are dropped silently. The only exception is `seatsAvailable` in a PUT body, which is rejected (D11).

### 3.2 Response shapes

```ts
type Role = 'user' | 'admin';
type Category = 'concert' | 'conference' | 'sports' | 'theatre';

interface User {
  id: string;
  name: string;
  email: string;
  role: Role;            // never includes passwordHash
}

interface Event {
  id: string;
  code: string;          // uppercase
  name: string;
  venue: string;
  category: Category;
  startsAt: string;      // ISO-8601 UTC
  priceInPaise: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

interface Booking {
  id: string;
  event: {               // null when the event was deleted (D10)
    id: string;
    code: string;
    name: string;
    venue: string;
    startsAt: string;
  } | null;
  tickets: number;
  unitPriceInPaise: number;   // the event price at the time of booking
  totalPriceInPaise: number;  // unitPriceInPaise * tickets
  status: 'confirmed' | 'cancelled';
  bookedAt: string;
  cancelledAt: string | null;
}
```

## 4. Data model (MongoDB)

### users
| Field | Type | Constraints |
|---|---|---|
| `_id` | ObjectId | exposed as `id` |
| `name` | string | required, trimmed |
| `email` | string | required, trimmed, lowercased, **unique index** |
| `passwordHash` | string | required, bcrypt hash, never returned |
| `role` | string | `user` (default) or `admin` |
| `createdAt`, `updatedAt` | Date | timestamps |

### events
| Field | Type | Constraints |
|---|---|---|
| `_id` | ObjectId | exposed as `id` |
| `code` | string | required, trimmed, uppercased, **unique index** |
| `name` | string | required, trimmed |
| `venue` | string | required, trimmed |
| `category` | string | enum `concert`, `conference`, `sports`, `theatre` |
| `startsAt` | Date | required, stored in UTC |
| `priceInPaise` | number | required, integer, at least 0 |
| `seatsAvailable` | number | required, integer, at least 0; changed only by add-seats, booking and cancellation |
| `createdAt`, `updatedAt` | Date | timestamps |

### bookings
| Field | Type | Constraints |
|---|---|---|
| `_id` | ObjectId | exposed as `id` |
| `user` | ObjectId → users | required, **indexed** |
| `event` | ObjectId → events | required (the event document may later be deleted, see D10) |
| `tickets` | number | required, integer, at least 1 |
| `unitPriceInPaise` | number | required, integer, copied from the event at booking time |
| `totalPriceInPaise` | number | required, `unitPriceInPaise * tickets` |
| `status` | string | `confirmed` or `cancelled` |
| `bookedAt` | Date | required, from the injected clock |
| `cancelledAt` | Date \| null | set when the booking is cancelled |

## 5. Business rules

| Id | Rule (from the brief) | Enforcement | Error |
|---|---|---|---|
| BR-1 | **Unique event code.** No two events may share a code, on create or update. | Codes are trimmed and uppercased, then protected by a unique index. A duplicate-key error becomes a conflict. Updating an event with its own code (in any case) is allowed. | 409 `EVENT_CODE_TAKEN` |
| BR-2 | **Ticket count.** Tickets must be a whole number of at least 1 and no more than the seats available. Seats must not change on a rejected request. | Shape check first, then an atomic conditional decrement (`seatsAvailable >= tickets`). | 400 `INVALID_TICKET_COUNT`, 409 `NOT_ENOUGH_SEATS` |
| BR-3 | **No past events.** An event that has started cannot be booked. | The same atomic update also requires `startsAt > now`. | 409 `EVENT_ALREADY_STARTED` |
| BR-4 | **Booking record.** Each successful booking stores the user, event, tickets, total price (the price at booking time times tickets), booking time and status. | The seat decrement and the booking insert run in **one transaction** (D2). The unit price is taken from the event document that the decrement returned. | none of its own (a failed transaction returns 500 `INTERNAL_ERROR` and changes nothing) |
| BR-5 | **Cancellation.** Only the owner can cancel, only before the event starts, and only once. Cancelling marks the booking `cancelled` and returns its tickets to the event's seats. | A conditional update `confirmed → cancelled` matching the owner, plus `$inc` of the seats, in one transaction (D3). | 404 `BOOKING_NOT_FOUND`, 409 `ALREADY_CANCELLED`, 409 `EVENT_ALREADY_STARTED` |

## 6. Decisions on ambiguities

| Id | Decision | Reason |
|---|---|---|
| A-1 | `GET /api/events` and `GET /api/events/search` need a signed-in user. | The brief lists them under "Events (Protected)". |
| A-2 | Codes are trimmed and uppercased. A duplicate in any case (`rock24` vs `ROCK24`) returns 409 `EVENT_CODE_TAKEN`. | Codes that differ only in case would confuse people. |
| A-3 | An event can't be created with, or moved to, a `startsAt` that is not in the future: 400 `VALIDATION_ERROR` with `details.startsAt`. | An event that has already started could never be booked. |
| A-4 | PUT on an event that has already started is allowed. Only a new `startsAt`, if sent, must be in the future. | Admins can still fix a typo. Nothing about the booking state changes. |
| A-5 | PUT can't change `seatsAvailable`: 400 `VALIDATION_ERROR` with `details.seatsAvailable` (D11). | Seats change only through add-seats, booking and cancellation, so the count stays consistent with bookings. |
| A-6 | Changing an event's price doesn't change existing bookings. | The brief defines the total as "price at the time of booking". Each booking stores its own `unitPriceInPaise`. |
| A-7 | `tickets` must be a JSON integer of at least 1. `"2"`, `2.5`, `0`, `-1`, `null` or a missing key give 400 `INVALID_TICKET_COUNT`, and the seats don't change. | The brief requires a whole number of at least 1. Coercing strings would hide client bugs. |
| A-8 | More tickets than the seats available returns 409 `NOT_ENOUGH_SEATS`. | The request is well-formed but clashes with the current state, so it is a conflict, not a validation error. |
| A-9 | When `startsAt <= now`, book, cancel and add-seats return 409 `EVENT_ALREADY_STARTED`. | The brief forbids booking and cancelling after the start. Seats added to a started event would be useless. |
| A-10 | Cancelling another user's booking returns 404 `BOOKING_NOT_FOUND` (D10). | This still enforces "only the user who made it" without revealing that the id exists. |
| A-11 | A second cancel returns 409 `ALREADY_CANCELLED`. | The brief says a booking can't be cancelled twice. The conditional update matches nothing the second time. |
| A-12 | `seats` for add-seats must be a JSON integer from 1 to 10 000; anything else returns 400 `INVALID_SEAT_COUNT`. | Adding zero or negative seats is meaningless, and removing seats is not a feature. The cap keeps `seatsAvailable` far from the largest safe integer: the database applies `$inc` without running the model's integer check, so an absurd value could otherwise lose precision. |
| A-13 | DELETE of an event with confirmed bookings returns 409 `EVENT_HAS_BOOKINGS`. With only cancelled bookings it is allowed (204), and those bookings then show `event: null` (D10). | Confirmed ticket holders must not lose their event without warning. Cancelled bookings keep their own history. |
| A-14 | Search combines all filters with AND. `name` and `venue` are case-insensitive partial matches with regex metacharacters escaped. `category` is an exact match. `from`/`to` are inclusive on `startsAt`, and `minPrice`/`maxPrice` (paise) are inclusive on `priceInPaise`. Results are upcoming only and sorted by `startsAt`. `from > to` or `minPrice > maxPrice` returns 400 `VALIDATION_ERROR`. | This is the behaviour users expect from a filter form. Escaping stops input like `C++ (live)` from breaking or abusing the regex. |
| A-15 | A `from`/`to` range that reaches into the past is allowed, but results are still upcoming only. | The listing never shows events that can't be booked. |
| A-16 | Search with no filters returns the same result as `GET /api/events`. | It is a filter over the same list. |
| A-17 | Sold-out events (`seatsAvailable: 0`) still appear in the list and in search. | The UI must show them with a disabled "Sold out" button. |
| A-18 | Admins can also book and cancel their own bookings. | Booking endpoints only need authentication, and an admin is also a user. |
| A-19 | The JWT lasts 1 hour, and there is no refresh token. | This keeps the scope small. The UI sends the user back to the login page on 401. |
| A-20 | Registration ignores any `role` field, so every new account is `user`. Admins come only from the seed script (D9). | This blocks privilege escalation through the public endpoint. |
| A-21 | Register returns `{ user }` without a token. The client logs in afterwards. | This keeps one place (login) that issues tokens. |
| A-22 | A malformed id in a path (not an ObjectId) returns 404 `EVENT_NOT_FOUND` or `BOOKING_NOT_FOUND`, not 400. | To the client, an id that can't exist and an id that doesn't exist mean the same thing. |
| A-23 | When book fails for several reasons at once, the order is: 400 invalid count, then 404 unknown event, then 409 started, then 409 not enough seats. For cancel, the order is 404, then 409 `ALREADY_CANCELLED`, then 409 `EVENT_ALREADY_STARTED`. | This makes responses deterministic and testable, and follows the check order in section 1. |
| A-24 | A request body that isn't valid JSON returns 400 `VALIDATION_ERROR`. A body over 100 kB returns 413 `PAYLOAD_TOO_LARGE`. Any other body the server can't read (an unsupported charset or content encoding, an aborted upload) returns 400 `VALIDATION_ERROR` with the message "Request body could not be read". The body is read before any route runs, so these answers come before every other check, including 401. | They are client errors and must not surface as a 500. |
| A-25 | Only the brief's 11 endpoints plus health. There is no `GET /api/events/:id`. | The admin edit form reuses the event already loaded in the list. No behaviour is added without a requirement. |
| A-26 | A register password longer than 72 bytes in UTF-8 returns 400 `VALIDATION_ERROR` with `details.password`. | bcrypt uses only the first 72 bytes. Without the cap, two long passwords sharing those bytes would both log in. |
| A-27 | Tokens are verified without a database lookup. A role change or a deleted account takes effect when the current token expires (at most 1 hour). | Roles change only through the seed script, so one lookup per request would buy little. The 1-hour lifetime bounds the delay. |
| A-28 | Event lists (`GET /api/events` and search) are sorted by `startsAt` ascending, and events with the same `startsAt` by `id` ascending. | Without a tiebreak, MongoDB may return events that start at the same time in any order, so the list could change between requests and tests could not pin it. |
| A-29 | `GET /api/bookings/me` is sorted by `bookedAt` descending, and bookings with the same `bookedAt` by `id` descending. | The same reason as A-28: without a tiebreak, bookings made at the same instant could come back in any order. |
| A-30 | A booking's `event` summary shows the event's **current** `code`, `name`, `venue` and `startsAt`. Only the price is frozen at booking time (A-6). | The summary helps the user find the event, so it should match what the event page shows now. The price is part of what the user agreed to pay. |
| A-31 | Login with an unknown email still runs one bcrypt comparison, against a dummy hash computed once with the same cost, before returning the same 401 `INVALID_CREDENTIALS`. | Without it, an unknown email answers measurably faster than a wrong password, so response times would reveal which emails have accounts. |

## 7. Errors

Every error response has this shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": { "startsAt": "must be in the future" }
  }
}
```

`code` is stable and meant for programs. `message` is meant for people. `details` is optional: for validation errors it maps
each failing field (dot path) to its first message. Unknown errors return 500 `INTERNAL_ERROR` with a generic message and
never a stack trace.

| Code | HTTP | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | The body or query fails validation (including invalid JSON or an unreadable body, a past `startsAt`, `seatsAvailable` in PUT, `from > to`, `minPrice > maxPrice`) |
| `INVALID_TICKET_COUNT` | 400 | `tickets` is not a JSON integer of at least 1 |
| `INVALID_SEAT_COUNT` | 400 | `seats` is not a JSON integer from 1 to 10 000 |
| `UNAUTHORIZED` | 401 | A token is missing, malformed, badly signed or expired |
| `INVALID_CREDENTIALS` | 401 | Login with an unknown email or a wrong password (same message for both) |
| `FORBIDDEN` | 403 | A `user` calls an admin-only endpoint |
| `NOT_FOUND` | 404 | No route matches the method and path |
| `EVENT_NOT_FOUND` | 404 | The event id is unknown or malformed |
| `BOOKING_NOT_FOUND` | 404 | The booking id is unknown or malformed, or the booking belongs to another user |
| `EMAIL_TAKEN` | 409 | Registration with an email that already exists (in any case) |
| `EVENT_CODE_TAKEN` | 409 | Create or update with a code another event already uses (in any case) |
| `NOT_ENOUGH_SEATS` | 409 | `tickets` is more than `seatsAvailable` |
| `EVENT_ALREADY_STARTED` | 409 | Book, cancel or add-seats when `startsAt <= now` |
| `ALREADY_CANCELLED` | 409 | Cancelling a booking that is already cancelled |
| `EVENT_HAS_BOOKINGS` | 409 | Deleting an event that has at least one confirmed booking |
| `PAYLOAD_TOO_LARGE` | 413 | The request body is larger than 100 kB |
| `INTERNAL_ERROR` | 500 | Any unexpected error |
