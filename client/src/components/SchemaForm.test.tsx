import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { FormConfig } from '../types'
import { SchemaForm } from './SchemaForm'

describe('SchemaForm dependent values', () => {
  it('prefills an editable payment amount from the selected invoice balance', async () => {
    const user = userEvent.setup()
    const invoiceOption = '403 - INV-2026-0003 - Maya Shah (PartiallyPaid; balance KES 33,000)'
    const config: FormConfig = {
      title: 'Payment',
      description: 'Record payment',
      submitLabel: 'Save',
      fields: [
        {
          name: 'invoiceId',
          label: 'Invoice',
          type: 'searchable-select',
          options: [invoiceOption],
          prefillTarget: 'amount',
          prefillValues: { [invoiceOption]: '33000' },
        },
        { name: 'amount', label: 'Amount to pay', type: 'number', required: true },
      ],
    }

    render(<SchemaForm config={config} />)
    await user.click(screen.getByRole('combobox', { name: 'Invoice' }))
    await user.click(screen.getByRole('option'))

    const amount = screen.getByRole('spinbutton', { name: 'Amount to pay' })
    expect(amount).toHaveValue(33000)
    await user.clear(amount)
    await user.type(amount, '12000')
    expect(amount).toHaveValue(12000)
  })
})
