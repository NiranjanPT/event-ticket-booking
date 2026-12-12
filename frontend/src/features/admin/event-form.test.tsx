import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { errorBody, stubEndpoint } from '../../test/api-handlers'
import { aSession, anAdmin, anEvent } from '../../test/fixtures'
import { renderApp } from '../../test/render-app'

const JAZZ = anEvent({ id: 'e1', code: 'JAZZ-NIGHT', name: 'Monsoon Jazz Night', startsAt: '2030-01-10T14:00:00.000Z', priceInPaise: 149900 })

beforeEach(() => {
  vi.stubEnv('TZ', 'Asia/Kolkata')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

async function renderAdmin() {
  const listCalls = stubEndpoint('get', '/api/events', [JAZZ])
  renderApp({ route: '/admin', session: aSession({ user: anAdmin() }) })
  await screen.findByRole('table')
  return { listCalls }
}

async function openCreate() {
  const result = await renderAdmin()
  await userEvent.click(screen.getByRole('button', { name: 'New event' }))
  return { ...result, form: within(screen.getByRole('dialog', { name: 'New event' })) }
}

type Form = Awaited<ReturnType<typeof openCreate>>['form']

async function fillNewEvent(form: Form) {
  await userEvent.type(form.getByLabelText('Code'), 'rock24')
  await userEvent.type(form.getByLabelText('Name'), 'Rock Fest')
  await userEvent.type(form.getByLabelText('Venue'), 'Palace Grounds, Bengaluru')
  await userEvent.selectOptions(form.getByLabelText('Category'), 'concert')
  fireEvent.change(form.getByLabelText('Starts at'), { target: { value: '2030-03-01T20:00' } })
  await userEvent.type(form.getByLabelText('Price (₹)'), '499.5')
  await userEvent.type(form.getByLabelText('Seats'), '200')
}

describe('EventForm', () => {
  describe('create', () => {
    it('sends the event with the start as a UTC instant and the price in paise, then closes and reloads', async () => {
      const createCalls = stubEndpoint('post', '/api/events', { ...JAZZ, id: 'e9', code: 'ROCK24', name: 'Rock Fest' }, 201)
      const { form, listCalls } = await openCreate()

      expect(form.getByLabelText('Code')).toHaveFocus()
      await fillNewEvent(form)
      await userEvent.click(form.getByRole('button', { name: 'Create event' }))

      expect(await screen.findByText('Event created')).toBeInTheDocument()
      expect(createCalls.map((call) => call.body)).toEqual([
        {
          code: 'rock24',
          name: 'Rock Fest',
          venue: 'Palace Grounds, Bengaluru',
          category: 'concert',
          startsAt: '2030-03-01T14:30:00.000Z',
          priceInPaise: 49950,
          seatsAvailable: 200,
        },
      ])
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await vi.waitFor(() => expect(listCalls).toHaveLength(2))
    })

    it("shows the API's messages under the fields they are about", async () => {
      stubEndpoint(
        'post',
        '/api/events',
        errorBody('VALIDATION_ERROR', 'Request validation failed', { name: 'is required', startsAt: 'must be in the future' }),
        400,
      )
      const { form } = await openCreate()

      await userEvent.click(form.getByRole('button', { name: 'Create event' }))

      expect(await form.findByText('is required')).toBeInTheDocument()
      expect(form.getByLabelText('Name')).toHaveAccessibleDescription('is required')
      expect(form.getByLabelText('Starts at')).toHaveAccessibleDescription('must be in the future')
    })

    it('shows price and seat errors, which the API names priceInPaise and seatsAvailable, under Price and Seats', async () => {
      stubEndpoint(
        'post',
        '/api/events',
        errorBody('VALIDATION_ERROR', 'Request validation failed', {
          priceInPaise: 'must be an integer of at least 0',
          seatsAvailable: 'must be an integer of at least 0',
        }),
        400,
      )
      const { form } = await openCreate()

      await userEvent.click(form.getByRole('button', { name: 'Create event' }))

      expect(await form.findAllByText('must be an integer of at least 0')).toHaveLength(2)
      expect(form.getByLabelText('Price (₹)')).toHaveAccessibleDescription('must be an integer of at least 0')
      expect(form.getByLabelText('Seats')).toHaveAccessibleDescription('must be an integer of at least 0')
    })

    it('shows EVENT_CODE_TAKEN under Code', async () => {
      stubEndpoint('post', '/api/events', errorBody('EVENT_CODE_TAKEN', 'An event with this code already exists'), 409)
      const { form } = await openCreate()
      await fillNewEvent(form)

      await userEvent.click(form.getByRole('button', { name: 'Create event' }))

      expect(await form.findByText('An event with this code already exists')).toBeInTheDocument()
      expect(form.getByLabelText('Code')).toHaveAccessibleDescription('An event with this code already exists')
      expect(form.queryByRole('alert')).not.toBeInTheDocument()
    })
  })

  describe('edit', () => {
    async function openEdit() {
      const result = await renderAdmin()
      await userEvent.click(screen.getByRole('button', { name: 'Edit Monsoon Jazz Night' }))
      return { ...result, form: within(screen.getByRole('dialog', { name: 'Edit event' })) }
    }

    it('starts from the event, in local time and rupees, with no seats field (seats change only through Add seats)', async () => {
      const { form } = await openEdit()

      expect(form.getByLabelText('Code')).toHaveValue('JAZZ-NIGHT')
      expect(form.getByLabelText('Name')).toHaveValue('Monsoon Jazz Night')
      expect(form.getByLabelText('Category')).toHaveValue('concert')
      expect(form.getByLabelText('Starts at')).toHaveValue('2030-01-10T19:30')
      expect(form.getByLabelText('Price (₹)')).toHaveValue('1499')
      expect(form.queryByLabelText('Seats')).not.toBeInTheDocument()
    })

    it('sends only the fields that changed, then closes and reloads', async () => {
      const updateCalls = stubEndpoint('put', '/api/events/e1', { ...JAZZ, name: 'Monsoon Jazz Gala', priceInPaise: 179900 })
      const { form, listCalls } = await openEdit()

      await userEvent.clear(form.getByLabelText('Name'))
      await userEvent.type(form.getByLabelText('Name'), 'Monsoon Jazz Gala')
      await userEvent.clear(form.getByLabelText('Price (₹)'))
      await userEvent.type(form.getByLabelText('Price (₹)'), '1799')
      await userEvent.click(form.getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Event updated')).toBeInTheDocument()
      expect(updateCalls.map((call) => call.body)).toEqual([{ name: 'Monsoon Jazz Gala', priceInPaise: 179900 }])
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await vi.waitFor(() => expect(listCalls).toHaveLength(2))
    })
  })
})
