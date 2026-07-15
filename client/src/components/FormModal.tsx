import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { SchemaForm } from './SchemaForm'
import type { FormConfig } from '../types'
import type { FormValues } from '../types'

type FormModalProps = {
  config: FormConfig
  isOpen: boolean
  onClose: () => void
  initialValues?: Record<string, string>
  onSubmit?: (values: FormValues) => void
}

export function FormModal({ config, initialValues, isOpen, onClose, onSubmit }: FormModalProps) {
  const titleId = useId()
  const descriptionId = useId()
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return

    const previousOverflow = document.body.style.overflow
    const previouslyFocusedElement = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previouslyFocusedElement?.focus()
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose()
      }}
    >
      <section
        aria-describedby={descriptionId}
        aria-labelledby={titleId}
        aria-modal="true"
        className="form-modal"
        role="dialog"
      >
        <header className="form-modal-header">
          <div>
            <h2 id={titleId}>{config.title}</h2>
            <p id={descriptionId}>{config.description}</p>
          </div>
          <button
            aria-label="Close form"
            className="icon-button modal-close"
            onClick={onClose}
            ref={closeButtonRef}
            title="Close"
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        <div className="form-modal-body">
          <SchemaForm
            config={config}
            initialValues={initialValues}
            onCancel={onClose}
            onSubmit={(values) => {
              onSubmit?.(values)
              onClose()
            }}
          />
        </div>
      </section>
    </div>,
    document.body,
  )
}
