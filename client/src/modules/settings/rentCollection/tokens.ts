export const PLACEHOLDER_TOKENS = [
  { token: 'tenant_name', hint: "Tenant's full name" },
  { token: 'tenant_phone', hint: "Tenant's phone number" },
  { token: 'unit_number', hint: 'Unit number' },
  { token: 'property_name', hint: 'Property name' },
  { token: 'amount', hint: 'Total amount due, formatted with currency - combines rent and any utility charges owed at the same time' },
  { token: 'breakdown', hint: 'Itemized charges, e.g. "Rent: KES 25,000, Water: KES 750"' },
  { token: 'invoice_number', hint: 'Invoice number(s) - comma-separated if more than one charge is due' },
  { token: 'due_date', hint: 'Due date' },
  { token: 'days_overdue', hint: 'Days overdue (0 if not overdue)' },
  { token: 'payment_link', hint: 'Online payment link (not yet available)' },
  { token: 'paybill', hint: 'Your configured paybill number' },
  { token: 'account_number', hint: 'Your configured account number' },
  { token: 'owner_name', hint: "Property owner's name" },
] as const

// Inserts a token at the current cursor position in a text input/textarea rather than always
// appending to the end - a landlord composing a message expects clicking a token chip to drop
// it in wherever they were typing.
export function insertTokenAtCursor(
  element: HTMLTextAreaElement | HTMLInputElement | null,
  currentValue: string,
  token: string,
): { value: string; cursor: number } {
  const placeholder = `{{${token}}}`
  if (!element) return { value: currentValue + placeholder, cursor: currentValue.length + placeholder.length }
  const start = element.selectionStart ?? currentValue.length
  const end = element.selectionEnd ?? currentValue.length
  const value = currentValue.slice(0, start) + placeholder + currentValue.slice(end)
  return { value, cursor: start + placeholder.length }
}

export function offsetLabel(offsetDays: number): string {
  if (offsetDays === 0) return 'Due date'
  if (offsetDays < 0) return `${Math.abs(offsetDays)} day${offsetDays === -1 ? '' : 's'} before due`
  return `${offsetDays} day${offsetDays === 1 ? '' : 's'} overdue`
}
