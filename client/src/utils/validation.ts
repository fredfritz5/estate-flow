import type { FormConfig, FormValues } from '../types'

export function isRequired(value: unknown) {
  return value !== null && value !== undefined && String(value).trim().length > 0
}

export function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

export function isPositiveAmount(value: number) {
  return Number.isFinite(value) && value > 0
}

export function isValidDateRange(start: string, end: string) {
  return Boolean(start && end && new Date(start) <= new Date(end))
}

export function validateForm(config: FormConfig, values: FormValues) {
  const errors: Record<string, string> = {}

  config.fields.forEach((field) => {
    const value = values[field.name]
    const textValue = typeof value === 'string' ? value.trim() : ''
    const files = Array.isArray(value) ? value : []

    if (field.required && !textValue && !files.length) {
      errors[field.name] = `${field.label} is required.`
      return
    }

    if (field.type === 'email' && textValue && !isValidEmail(textValue)) {
      errors[field.name] = 'Enter a valid email address.'
    }

    if (field.type === 'number' && textValue) {
      const numberValue = Number(textValue)
      if (!Number.isFinite(numberValue)) errors[field.name] = 'Enter a valid number.'
      else if (/amount|price|income|deposit|size|bedrooms|bathrooms|spaces|level/i.test(field.name) && numberValue < 0) {
        errors[field.name] = 'Value cannot be negative.'
      }
      else if (field.min !== undefined && numberValue < field.min) {
        errors[field.name] = `Value must be at least ${field.min}.`
      } else if (field.max !== undefined && numberValue > field.max) {
        errors[field.name] = `Value must not exceed ${field.max}.`
      }
    }

    if (files.length) {
      const maximumSizeMb = field.maxFileSizeMb || 10
      const maximumBytes = maximumSizeMb * 1024 * 1024
      if (files.some((file) => file.size > maximumBytes)) {
        errors[field.name] = `Each file must be under ${maximumSizeMb} MB.`
      }
    }
  })

  const datePairs = [
    ['startDate', 'endDate'],
    ['periodStart', 'periodEnd'],
  ]
  datePairs.forEach(([startName, endName]) => {
    const start = values[startName]
    const end = values[endName]
    if (typeof start === 'string' && typeof end === 'string' && start && end && !isValidDateRange(start, end)) {
      errors[endName] = 'End date must be after the start date.'
    }
  })

  if ('invoiceId' in values && 'saleId' in values) {
    const invoiceId = values.invoiceId
    const saleId = values.saleId
    const hasInvoice = typeof invoiceId === 'string' && invoiceId.trim().length > 0
    const hasSale = typeof saleId === 'string' && saleId.trim().length > 0
    if (!hasInvoice && !hasSale) {
      errors.invoiceId = 'Select an invoice or sale to allocate this payment.'
    }
  }

  return errors
}
