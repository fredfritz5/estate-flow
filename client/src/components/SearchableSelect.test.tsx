import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SearchableSelect } from './SearchableSelect'

describe('SearchableSelect', () => {
  it('filters and selects an option', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <SearchableSelect
        label="Property"
        name="propertyId"
        onChange={onChange}
        options={['Amani Courtyard', 'Riverside Heights', 'Mombasa Road Studios']}
      />,
    )

    const input = screen.getByRole('combobox', { name: 'Property' })
    await user.type(input, 'river')
    expect(screen.queryByText('Amani Courtyard')).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Riverside Heights' }))

    expect(input).toHaveValue('Riverside Heights')
    expect(onChange).toHaveBeenCalledWith('Riverside Heights')

    await user.click(input)
    expect(screen.getByRole('option', { name: 'Amani Courtyard' })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Amani Courtyard' }))
    expect(input).toHaveValue('Amani Courtyard')
  })

})
