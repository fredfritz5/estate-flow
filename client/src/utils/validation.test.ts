import { describe, expect, it } from 'vitest'
import { validateForm } from './validation'
import type { FormConfig } from '../types'

const config: FormConfig = {
  title: 'Lease',
  description: 'Test form',
  submitLabel: 'Save',
  fields: [
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'rentAmount', label: 'Rent amount', type: 'number', required: true },
    { name: 'startDate', label: 'Start date', type: 'date', required: true },
    { name: 'endDate', label: 'End date', type: 'date', required: true },
  ],
}

describe('validateForm', () => {
  it('returns field and date-range errors', () => {
    const errors = validateForm(config, {
      email: 'not-an-email',
      rentAmount: '-5',
      startDate: '2026-07-10',
      endDate: '2026-07-01',
    })

    expect(errors.email).toMatch(/valid email/i)
    expect(errors.rentAmount).toMatch(/cannot be negative/i)
    expect(errors.endDate).toMatch(/after the start date/i)
  })

  it('accepts valid values', () => {
    expect(validateForm(config, {
      email: 'tenant@example.com',
      rentAmount: '45000',
      startDate: '2026-07-01',
      endDate: '2027-06-30',
    })).toEqual({})
  })
})
