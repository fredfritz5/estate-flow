export type BillingRules = {
  billingFrequency: string
  generateDaysBeforeDue: number
  gracePeriodDays: number
  lateFeeType: 'Flat' | 'Percentage'
  lateFeeAmount: number
  acceptedPaymentMethods: string[]
  paymentInstructions: {
    paybill: string
    accountNumber: string
    bankName: string
    bankAccountNumber: string
    notes: string
  }
}

const PAYMENT_METHODS = ['Cash', 'BankTransfer', 'MobileMoney', 'Online']

export function BillingRulesSection({ value, onChange, onSave }: { value: BillingRules; onChange: (next: BillingRules) => void; onSave: () => void }) {
  function togglePaymentMethod(method: string) {
    const current = value.acceptedPaymentMethods
    onChange({
      ...value,
      acceptedPaymentMethods: current.includes(method) ? current.filter((item) => item !== method) : [...current, method],
    })
  }

  return (
    <div className="panel rc-section">
      <div className="panel-heading">
        <div>
          <h2>Billing rules</h2>
          <p>How rent gets billed, before any reminder is ever sent.</p>
        </div>
      </div>

      <div className="schema-form rc-form">
        <label>
          Billing frequency
          <select onChange={(event) => onChange({ ...value, billingFrequency: event.target.value })} value={value.billingFrequency}>
            <option value="Monthly">Monthly</option>
            <option value="Quarterly">Quarterly</option>
            <option value="Annual">Annual</option>
          </select>
        </label>
        <label>
          Generate invoices this many days before due
          <input
            min={0}
            onChange={(event) => onChange({ ...value, generateDaysBeforeDue: Number(event.target.value) || 0 })}
            type="number"
            value={value.generateDaysBeforeDue}
          />
        </label>
        <label>
          Grace period before overdue (days)
          <input
            min={0}
            onChange={(event) => onChange({ ...value, gracePeriodDays: Number(event.target.value) || 0 })}
            type="number"
            value={value.gracePeriodDays}
          />
        </label>
        <span className="wide-field field-help">
          Due dates aren't set globally - rent is due each period on the same day of the month a tenant's own lease began,
          so someone leased on the 15th is billed the 15th of every period. This keeps every tenant's due date tied to when they actually moved in.
        </span>
        <label>
          Late fee type
          <select onChange={(event) => onChange({ ...value, lateFeeType: event.target.value as 'Flat' | 'Percentage' })} value={value.lateFeeType}>
            <option value="Flat">Flat amount</option>
            <option value="Percentage">Percentage of rent</option>
          </select>
        </label>
        <label>
          {value.lateFeeType === 'Percentage' ? 'Late fee (% of rent)' : 'Late fee (KES)'}
          <input
            min={0}
            onChange={(event) => onChange({ ...value, lateFeeAmount: Number(event.target.value) || 0 })}
            type="number"
            value={value.lateFeeAmount}
          />
        </label>
      </div>

      <div className="rc-form-group">
        <span className="field-label">Accepted payment methods</span>
        <div className="rc-chip-group">
          {PAYMENT_METHODS.map((method) => (
            <button
              className={`rc-choice-chip ${value.acceptedPaymentMethods.includes(method) ? 'is-selected' : ''}`}
              key={method}
              onClick={() => togglePaymentMethod(method)}
              type="button"
            >
              {method === 'BankTransfer' ? 'Bank transfer' : method === 'MobileMoney' ? 'Mobile money' : method}
            </button>
          ))}
        </div>
      </div>

      <div className="schema-form rc-form">
        <label>
          Paybill number
          <input
            onChange={(event) => onChange({ ...value, paymentInstructions: { ...value.paymentInstructions, paybill: event.target.value } })}
            value={value.paymentInstructions.paybill}
          />
        </label>
        <label>
          Account number
          <input
            onChange={(event) => onChange({ ...value, paymentInstructions: { ...value.paymentInstructions, accountNumber: event.target.value } })}
            placeholder="e.g. UNIT-{{unit_number}}"
            value={value.paymentInstructions.accountNumber}
          />
        </label>
        <label>
          Bank name
          <input
            onChange={(event) => onChange({ ...value, paymentInstructions: { ...value.paymentInstructions, bankName: event.target.value } })}
            value={value.paymentInstructions.bankName}
          />
        </label>
        <label>
          Bank account number
          <input
            onChange={(event) => onChange({ ...value, paymentInstructions: { ...value.paymentInstructions, bankAccountNumber: event.target.value } })}
            value={value.paymentInstructions.bankAccountNumber}
          />
        </label>
        <label className="wide-field">
          Other payment notes
          <textarea
            onChange={(event) => onChange({ ...value, paymentInstructions: { ...value.paymentInstructions, notes: event.target.value } })}
            rows={2}
            value={value.paymentInstructions.notes}
          />
        </label>
      </div>

      <div className="form-actions">
        <button className="primary-button form-action-button" onClick={onSave} type="button">Save billing rules</button>
      </div>
    </div>
  )
}
