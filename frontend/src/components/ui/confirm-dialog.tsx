import type { FormEvent, ReactNode } from 'react'
import { Modal } from './modal'
import { SubmitButton } from './submit-button'

interface ConfirmDialogProps {
  title: string
  children: ReactNode
  confirmLabel: string
  pendingLabel: string
  cancelLabel: string
  pending: boolean
  onConfirm: () => void
  onClose: () => void
}

// For destructive actions: focus starts on the safe choice, and the confirm button is red.
export function ConfirmDialog({ title, children, confirmLabel, pendingLabel, cancelLabel, pending, onConfirm, onClose }: ConfirmDialogProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onConfirm()
  }

  return (
    <Modal title={title} onClose={onClose}>
      <div className="text-slate-600">{children}</div>
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          className="rounded-lg border border-slate-300 px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-50"
        >
          {cancelLabel}
        </button>
        <SubmitButton pending={pending} pendingLabel={pendingLabel} className="bg-red-600 hover:bg-red-700 focus-visible:outline-red-600">
          {confirmLabel}
        </SubmitButton>
      </form>
    </Modal>
  )
}
