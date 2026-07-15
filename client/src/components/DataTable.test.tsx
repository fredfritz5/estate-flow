import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DataTable } from './DataTable'

describe('DataTable invoice payment action', () => {
  it('shows Pay only when an invoice has an outstanding balance', async () => {
    const user = userEvent.setup()
    const onPay = vi.fn()
    render(
      <DataTable
        rows={[
          {
            id: '2',
            primary: 'INV-2',
            secondary: 'Tenant B',
            status: 'PartiallyPaid',
            meta: 'KES 3,000 balance',
            date: '2026-02-01',
            formValues: { amountDue: '5000', amountPaid: '2000' },
          },
          {
            id: '1',
            primary: 'INV-1',
            secondary: 'Tenant A',
            status: 'Paid',
            meta: 'KES 5,000 paid',
            formValues: { amountDue: '5000', amountPaid: '5000' },
          },
        ]}
        onDelete={vi.fn()}
        onEdit={vi.fn()}
        onPay={onPay}
        onView={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: 'Pay INV-2' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /Payment date/i })).toBeInTheDocument()
    expect(screen.getByText('01/02/2026')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay INV-1' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pay INV-2' }))
    expect(onPay).toHaveBeenCalledWith(expect.objectContaining({ id: '2' }))
  })
})
