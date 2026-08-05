import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Trash2, X, type LucideIcon } from 'lucide-react'

type ConfirmModalProps = {
  itemName: string
  isOpen: boolean
  warning?: string
  title?: string
  message?: string
  icon?: LucideIcon
  confirmLabel?: string
  tone?: 'danger' | 'default'
  note?: string
  notePlaceholder?: string
  onNoteChange?: (value: string) => void
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmModal({
  itemName,
  isOpen,
  warning,
  title = 'Delete record?',
  message,
  icon: Icon = AlertTriangle,
  confirmLabel = 'Delete',
  tone = 'danger',
  note,
  notePlaceholder = 'Optional note',
  onNoteChange,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  const titleId = useId()
  const noteId = useId()
  const cancelButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return

    const previousOverflow = document.body.style.overflow
    const previouslyFocusedElement = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    cancelButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previouslyFocusedElement?.focus()
    }
  }, [isOpen, onCancel])

  if (!isOpen) return null

  return createPortal(
    <div
      className="modal-backdrop confirm-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onCancel()
      }}
    >
      <section aria-labelledby={titleId} aria-modal="true" className="confirm-modal" role="alertdialog">
        <header className="confirm-modal-header">
          <div className={`confirm-icon ${tone === 'default' ? 'confirm-icon-default' : ''}`}><Icon size={22} /></div>
          <div>
            <h2 id={titleId}>{title}</h2>
            {message ? <p>{message}</p> : <p>This permanently removes <strong>{itemName}</strong> from this table.</p>}
            {warning ? <p className="confirm-modal-warning">{warning}</p> : null}
            {onNoteChange ? (
              <label className="confirm-modal-note" htmlFor={noteId}>
                {notePlaceholder}
                <textarea
                  id={noteId}
                  onChange={(event) => onNoteChange(event.target.value)}
                  rows={2}
                  value={note || ''}
                />
              </label>
            ) : null}
          </div>
          <button aria-label="Close confirmation" className="icon-button" onClick={onCancel} title="Close" type="button">
            <X size={19} />
          </button>
        </header>
        <footer className="confirm-modal-actions">
          <button className="secondary-button confirm-cancel" onClick={onCancel} ref={cancelButtonRef} type="button">
            Cancel
          </button>
          <button className={tone === 'danger' ? 'danger-button' : 'primary-button'} onClick={onConfirm} type="button">
            {tone === 'danger' ? <Trash2 size={17} /> : <Icon size={17} />}
            {confirmLabel}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  )
}
