import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { SearchableSelect } from '../../components/SearchableSelect'
import { bulkCreateUnits, lookupsApi } from '../../api'
import type { LookupCatalog } from '../../api/lookups'
import { UNIT_CATEGORIES, UNIT_SUBTYPES_BY_CATEGORY } from '../../config/unitTaxonomy'

type Row = { unitNumber: string; unitSubtype: string }

const emptyRow = (): Row => ({ unitNumber: '', unitSubtype: '' })

export function BulkCreateUnitsModal({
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
  const [propertyId, setPropertyId] = useState('')
  const [listingType, setListingType] = useState('ForRent')
  const [unitCategory, setUnitCategory] = useState('Residential')
  const [blockWing, setBlockWing] = useState('')
  const [bedrooms, setBedrooms] = useState('')
  const [bathrooms, setBathrooms] = useState('')
  const [kitchens, setKitchens] = useState('')
  const [rentAmount, setRentAmount] = useState('')
  const [securityDeposit, setSecurityDeposit] = useState('')
  const [serviceCharge, setServiceCharge] = useState('')
  const [billingFrequency, setBillingFrequency] = useState('Monthly')
  const [salePrice, setSalePrice] = useState('')
  const [currency, setCurrency] = useState('KES')
  const [availabilityStatus, setAvailabilityStatus] = useState('Vacant')
  const [waterMeterNumber, setWaterMeterNumber] = useState('')
  const [rows, setRows] = useState<Row[]>([emptyRow(), emptyRow()])
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    lookupsApi.list().then(({ data }) => setLookups(data)).catch(() => toast.warning('Property list could not be loaded.'))
    closeButtonRef.current?.focus()
  }, [isOpen])

  if (!isOpen) return null

  const subtypeOptions = UNIT_SUBTYPES_BY_CATEGORY[unitCategory] || []

  function updateRow(index: number, patch: Partial<Row>) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row))
  }

  function resetAndClose() {
    setPropertyId('')
    setRows([emptyRow(), emptyRow()])
    onClose()
  }

  function handleSubmit() {
    if (!propertyId) {
      toast.error('Choose a property first.')
      return
    }
    const validRows = rows.filter((row) => row.unitNumber.trim())
    if (!validRows.length) {
      toast.error('Add at least one unit number.')
      return
    }
    if (validRows.some((row) => !row.unitSubtype)) {
      toast.error('Every row needs a unit type.')
      return
    }
    setIsSubmitting(true)
    bulkCreateUnits(
      {
        propertyId,
        listingType,
        unitCategory,
        blockWing,
        bedrooms,
        bathrooms,
        kitchens,
        rentAmount,
        securityDeposit,
        serviceCharge,
        billingFrequency,
        salePrice,
        currency,
        availabilityStatus,
        waterMeterNumber,
      },
      validRows,
    )
      .then(({ data }) => {
        toast.success(`${data.created} unit${data.created === 1 ? '' : 's'} created.`)
        onCreated()
        resetAndClose()
      })
      .catch((error) => {
        toast.error(error?.response?.data?.message || 'Bulk create failed. No units were created.')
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
      <section aria-labelledby={titleId} aria-modal="true" className="form-modal bulk-units-modal" role="dialog">
        <header className="form-modal-header">
          <div>
            <h2 id={titleId}>Bulk create units</h2>
            <p>Set the shared details once, then add as many units as you need - only the unit number and type vary per row.</p>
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
            <div className="form-field">
              <span className="field-label">Parent property</span>
              <SearchableSelect
                label="Parent property"
                name="propertyId"
                options={lookups?.properties.map((property) => property.option) || []}
                onChange={setPropertyId}
                required
                value={propertyId}
              />
            </div>
            <label>
              Listing type
              <select onChange={(event) => setListingType(event.target.value)} value={listingType}>
                <option value="ForRent">ForRent</option>
                <option value="ForSale">ForSale</option>
                <option value="Both">Both</option>
              </select>
            </label>
            <label>
              Unit category
              <select onChange={(event) => setUnitCategory(event.target.value)} value={unitCategory}>
                {UNIT_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label>
              Block / wing
              <input onChange={(event) => setBlockWing(event.target.value)} value={blockWing} />
            </label>
            <label>
              Bedrooms
              <input min={0} onChange={(event) => setBedrooms(event.target.value)} type="number" value={bedrooms} />
            </label>
            <label>
              Bathrooms
              <input min={0} onChange={(event) => setBathrooms(event.target.value)} type="number" value={bathrooms} />
            </label>
            <label>
              Kitchens
              <input min={0} onChange={(event) => setKitchens(event.target.value)} type="number" value={kitchens} />
            </label>
            {listingType !== 'ForSale' ? (
              <>
                <label>
                  Monthly rent
                  <input min={0} onChange={(event) => setRentAmount(event.target.value)} type="number" value={rentAmount} />
                </label>
                <label>
                  Security deposit
                  <input min={0} onChange={(event) => setSecurityDeposit(event.target.value)} type="number" value={securityDeposit} />
                </label>
                <label>
                  Service charge
                  <input min={0} onChange={(event) => setServiceCharge(event.target.value)} type="number" value={serviceCharge} />
                </label>
                <label>
                  Billing frequency
                  <select onChange={(event) => setBillingFrequency(event.target.value)} value={billingFrequency}>
                    <option value="Monthly">Monthly</option>
                    <option value="Quarterly">Quarterly</option>
                    <option value="Annual">Annual</option>
                  </select>
                </label>
              </>
            ) : null}
            {listingType !== 'ForRent' ? (
              <label>
                Sale price
                <input min={0} onChange={(event) => setSalePrice(event.target.value)} type="number" value={salePrice} />
              </label>
            ) : null}
            <label>
              Currency
              <select onChange={(event) => setCurrency(event.target.value)} value={currency}>
                <option value="KES">KES</option>
                <option value="USD">USD</option>
              </select>
            </label>
            <label>
              Availability
              <select onChange={(event) => setAvailabilityStatus(event.target.value)} value={availabilityStatus}>
                {['Vacant', 'Occupied', 'Reserved', 'UnderNotice', 'UnderMaintenance', 'OffMarket', 'Archived'].map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </label>
            <label>
              Water meter number
              <input onChange={(event) => setWaterMeterNumber(event.target.value)} value={waterMeterNumber} />
            </label>
          </div>

          <div className="bulk-units-rows">
            <div className="bulk-units-rows-heading">
              <h3>Units</h3>
              <button className="text-button" onClick={() => setRows((current) => [...current, emptyRow()])} type="button">
                <Plus size={16} /> Add row
              </button>
            </div>
            {rows.map((row, index) => (
              <div className="bulk-units-row" key={index}>
                <input
                  onChange={(event) => updateRow(index, { unitNumber: event.target.value })}
                  placeholder="Unit number (e.g. RH-A14)"
                  value={row.unitNumber}
                />
                <select
                  onChange={(event) => updateRow(index, { unitSubtype: event.target.value })}
                  value={row.unitSubtype}
                >
                  <option value="">Choose unit type</option>
                  {subtypeOptions.map((subtype) => <option key={subtype} value={subtype}>{subtype}</option>)}
                </select>
                <button
                  aria-label={`Remove row ${index + 1}`}
                  className="icon-button"
                  disabled={rows.length <= 1}
                  onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                  title="Remove row"
                  type="button"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>

          <div className="form-actions">
            <button className="secondary-button form-action-button" onClick={resetAndClose} type="button">
              Cancel
            </button>
            <button className="primary-button form-action-button" disabled={isSubmitting} onClick={handleSubmit} type="button">
              {isSubmitting ? 'Creating...' : 'Create units'}
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  )
}
