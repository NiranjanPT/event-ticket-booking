import { type FormEvent, useId, useState } from 'react'
import type { Event } from '../../api/types'
import { MinusIcon, PlusIcon } from '../../components/ui/icons'
import { Modal } from '../../components/ui/modal'
import { SubmitButton } from '../../components/ui/submit-button'
import { formatDateTime } from '../../lib/date-time'
import { formatMoney } from '../../lib/money'

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

interface BookDialogProps {
  event: Event
  onClose: () => void
}

export function BookDialog({ event, onClose }: BookDialogProps) {
  const ticketsId = useId()
  const max = Math.max(event.seatsAvailable, 1)
  // The field keeps what is typed; the count used everywhere is that text clamped to 1..seats left.
  const [text, setText] = useState('1')
  const tickets = clamp(Number.parseInt(text, 10) || 1, 1, max)

  function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault()
  }

  const stepClass =
    'flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <Modal title={`Book ${event.name}`} onClose={onClose}>
      <p className="text-sm text-slate-600">
        {formatDateTime(event.startsAt)} · {event.venue}
      </p>
      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
        <div>
          <label htmlFor={ticketsId} className="block text-sm font-medium text-slate-700">
            Tickets
          </label>
          <div className="mt-2 flex items-center gap-3">
            <button type="button" aria-label="Fewer tickets" disabled={tickets <= 1} onClick={() => setText(String(tickets - 1))} className={stepClass}>
              <MinusIcon />
            </button>
            <input
              id={ticketsId}
              type="number"
              inputMode="numeric"
              min={1}
              max={max}
              value={text}
              onChange={(changeEvent) => setText(changeEvent.target.value)}
              onBlur={() => setText(String(tickets))}
              className="h-11 w-20 rounded-lg border border-slate-300 text-center text-lg font-semibold"
            />
            <button type="button" aria-label="More tickets" disabled={tickets >= max} onClick={() => setText(String(tickets + 1))} className={stepClass}>
              <PlusIcon />
            </button>
            <span className="text-sm text-slate-500">of {event.seatsAvailable} left</span>
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
          <span className="text-sm text-slate-600">
            {tickets} × {formatMoney(event.priceInPaise)}
          </span>
          <span data-testid="total" className="font-display text-xl font-bold text-slate-900">
            {formatMoney(tickets * event.priceInPaise)}
          </span>
        </div>
        <SubmitButton pending={false} pendingLabel="Booking…">
          Confirm booking
        </SubmitButton>
      </form>
    </Modal>
  )
}
