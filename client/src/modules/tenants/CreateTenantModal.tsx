import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { SearchableSelect } from '../../components/SearchableSelect'
import { createTenantWithLease, lookupsApi } from '../../api'
import type { LookupCatalog } from '../../api/lookups'

const today = new Date().toISOString().slice(0, 10)
const oneYearFromToday = new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10)

export function CreateTenantModal({
  isOpen,
  onClose,
  onCreated,
}: {
  isOpen: boolean
  onClose: () => void
  onCreated: () => void
}) {
  const titleId = useId()
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const [lookups, setLookups] = useState<LookupCatalog | null>(null)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [nationalIdNumber, setNationalIdNumber] = useState('')
  const [kraPin, setKraPin] = useState('')
  const [emergencyContactName, setEmergencyContactName] = useState('')
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('')
  const [unitId, setUnitId] = useState('')
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(oneYearFromToday)
  const [rentAmount, setRentAmount] = useState('')
  const [billingFrequency, setBillingFrequency] = useState('Monthly')
  const [securityDeposit, setSecurityDeposit] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    lookupsApi.list().then(({ data }) => setLookups(data)).catch(() => toast.warning('Vacant units could not be loaded.'))
    closeButtonRef.current?.focus()
  }, [isOpen])

  if (!isOpen) return null

  function resetAndClose() {
    setFullName(''); setEmail(''); setPhone(''); setNationalIdNumber(''); setKraPin('')
    setEmergencyContactName(''); setEmergencyContactPhone('')
    setUnitId(''); setStartDate(today); setEndDate(oneYearFromToday)
    setRentAmount(''); setBillingFrequency('Monthly'); setSecurityDeposit('')
    onClose()
  }

  function handleUnitChange(value: string) {
    setUnitId(value)
    const selected = lookups?.vacantUnits.find((unit) => unit.option === value)
    if (selected) {
      setRentAmount(selected.rentAmount != null ? String(selected.rentAmount) : '')
      setBillingFrequency(selected.billingFrequency || 'Monthly')
      setSecurityDeposit(selected.securityDeposit != null ? String(selected.securityDeposit) : '')
    }
  }

  function handleSubmit() {
    if (!fullName.trim() || !phone.trim() || !nationalIdNumber.trim()) {
      toast.error('Full name, phone, and national ID are required.')
      return
    }
    if (!unitId) {
      toast.error('Choose the unit this tenant is moving into.')
      return
    }
    if (!startDate || !endDate || !rentAmount) {
      toast.error('Lease start date, end date, and rent amount are required.')
      return
    }
    setIsSubmitting(true)
    createTenantWithLease({
      fullName, email, phone, nationalIdNumber, kraPin, emergencyContactName, emergencyContactPhone,
      unitId, startDate, endDate, rentAmount, billingFrequency, securityDeposit,
    })
      .then(() => {
        toast.success(`${fullName} added and leased to their unit.`)
        onCreated()
        resetAndClose()
      })
      .catch((error) => {
        toast.error(error?.response?.data?.message || 'Tenant could not be created.')
      })
      .finally(() => setIsSubmitting(false))
  }

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) resetAndClose()
      }}
    >
      <section aria-labelledby={titleId} aria-modal="true" className="form-modal" role="dialog">
        <header className="form-modal-header">
          <div>
            <h2 id={titleId}>Add tenant</h2>
            <p>Every tenant needs a unit - pick one and their lease is created in the same step, with rent and terms pulled from that unit.</p>
          </div>
          <button
            aria-label="Close form"
            className="icon-button modal-close"
            onClick={resetAndClose}
            ref={closeButtonRef}
            title="Close"
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        <div className="form-modal-body">
          <div className="schema-form">
            <label>
              Full name
              <input onChange={(event) => setFullName(event.target.value)} required value={fullName} />
            </label>
            <label>
              Email
              <input onChange={(event) => setEmail(event.target.value)} type="email" value={email} />
            </label>
            <label>
              Phone
              <input onChange={(event) => setPhone(event.target.value)} required type="tel" value={phone} />
            </label>
            <label>
              National ID / passport
              <input onChange={(event) => setNationalIdNumber(event.target.value)} required value={nationalIdNumber} />
            </label>
            <label>
              KRA PIN (optional)
              <input onChange={(event) => setKraPin(event.target.value)} placeholder="A123456789B" value={kraPin} />
            </label>
            <label>
              Emergency contact name
              <input onChange={(event) => setEmergencyContactName(event.target.value)} value={emergencyContactName} />
            </label>
            <label>
              Emergency contact phone
              <input onChange={(event) => setEmergencyContactPhone(event.target.value)} type="tel" value={emergencyContactPhone} />
            </label>

            <div className="form-field wide-field">
              <span className="field-label">Unit</span>
              <SearchableSelect
                label="Unit"
                name="unitId"
                options={lookups?.vacantUnits.map((unit) => unit.option) || []}
                onChange={handleUnitChange}
                placeholder="Search vacant units"
                required
                value={unitId}
              />
              <small className="field-help">Only vacant units are offered. Rent, deposit, and billing frequency fill in from the unit and stay editable.</small>
            </div>

            <label>
              Lease start date
              <input onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} />
            </label>
            <label>
              Lease end date
              <input onChange={(event) => setEndDate(event.target.value)} type="date" value={endDate} />
            </label>
            <label>
              Monthly rent
              <input min={0} onChange={(event) => setRentAmount(event.target.value)} type="number" value={rentAmount} />
            </label>
            <label>
              Billing frequency
              <select onChange={(event) => setBillingFrequency(event.target.value)} value={billingFrequency}>
                <option value="Monthly">Monthly</option>
                <option value="Quarterly">Quarterly</option>
                <option value="Annual">Annual</option>
              </select>
            </label>
            <label>
              Security deposit
              <input min={0} onChange={(event) => setSecurityDeposit(event.target.value)} type="number" value={securityDeposit} />
            </label>
          </div>

          <div className="form-actions">
            <button className="secondary-button form-action-button" onClick={resetAndClose} type="button">
              Cancel
            </button>
            <button className="primary-button form-action-button" disabled={isSubmitting} onClick={handleSubmit} type="button">
              {isSubmitting ? 'Saving...' : 'Add tenant & create lease'}
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  )
}
