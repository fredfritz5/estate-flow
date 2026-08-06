import { useState } from 'react'
import { toast } from 'sonner'
import { allocatePayment, apiErrorMessage } from '../../api'

const CHANNELS = ['Cash', 'BankTransfer', 'MobileMoney', 'Online']

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

// Always rendered with key={tenantId} by the caller, so a new tenant selection mounts a
// fresh instance - initial state below just works without any reset-on-open effect.
export function AllocatePaymentModal({
  onAllocated,
  onClose,
  tenantId,
  tenantName,
  totalBalance,
}: {
  onAllocated: () => void
  onClose: () => void
  tenantId: number
  tenantName: string
  totalBalance: number
}) {
  const [amount, setAmount] = useState(String(totalBalance))
  const [channel, setChannel] = useState('MobileMoney')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  function handleSubmit() {
    const numericAmount = Number(amount)
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error('Enter a payment amount greater than zero.')
      return
    }
    setIsSubmitting(true)
    allocatePayment({ tenantId, amount: numericAmount, channel, referenceNumber: referenceNumber.trim() || undefined })
      .then(({ data }) => {
        const covered = data.invoicesCovered.map((invoice) => invoice.chargeType).join(', ')
        toast.success(`${money(data.allocated)} allocated${covered ? ` across ${covered}` : ''}.`)
        onAllocated()
        onClose()
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Payment could not be allocated.')))
      .finally(() => setIsSubmitting(false))
  }

  return (
    <div className="modal-overlay" onClick={onClose} role="presentation">
      <div className="form-modal" onClick={(event) => event.stopPropagation()} role="dialog">
        <div className="form-modal-header">
          <div>
            <h2>Record payment - {tenantName}</h2>
            <p>Enter what was actually paid; it's applied oldest-charge-first across everything they owe.</p>
          </div>
        </div>

        <div className="schema-form">
          <label>
            Amount received
            <input
              min={0}
              onChange={(event) => setAmount(event.target.value)}
              step="0.01"
              type="number"
              value={amount}
            />
            <small className="field-help">Total owed: {money(totalBalance)}</small>
          </label>
          <label>
            Channel
            <select onChange={(event) => setChannel(event.target.value)} value={channel}>
              {CHANNELS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <label className="wide-field">
            Reference number (optional)
            <input onChange={(event) => setReferenceNumber(event.target.value)} value={referenceNumber} />
          </label>
        </div>

        <div className="form-actions">
          <button className="text-button" onClick={onClose} type="button">Cancel</button>
          <button className="primary-button form-action-button" disabled={isSubmitting} onClick={handleSubmit} type="button">
            {isSubmitting ? 'Recording...' : 'Record payment'}
          </button>
        </div>
      </div>
    </div>
  )
}
