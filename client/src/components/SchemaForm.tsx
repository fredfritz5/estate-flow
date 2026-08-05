import { useState } from 'react'
import type { FormConfig, FormFieldConfig, FormValues } from '../types'
import { validateForm } from '../utils/validation'
import { ImageUploader } from './ImageUploader'
import { SearchableSelect } from './SearchableSelect'
import { CheckboxGroupField } from './CheckboxGroupField'

function isFieldVisible(field: FormFieldConfig, values: Record<string, string>) {
  if (!field.visibleWhen) return true
  const currentValue = values[field.visibleWhen.field] || ''
  if ('includes' in field.visibleWhen) {
    return currentValue.split(',').includes(field.visibleWhen.includes)
  }
  return field.visibleWhen.in.includes(currentValue)
}

function fieldOptions(field: FormFieldConfig, values: Record<string, string>) {
  if (field.dependsOn) return field.optionsByDependency?.[values[field.dependsOn]] || []
  return field.options || []
}

export function SchemaForm({
  config,
  initialValues = {},
  onCancel,
  onSubmit,
}: {
  config: FormConfig
  initialValues?: Record<string, string>
  onCancel?: () => void
  onSubmit?: (values: FormValues) => void
}) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(
    config.fields.map((field) => [
      field.name,
      initialValues[field.name] ?? (field.defaultValue === 'today'
        ? new Date().toISOString().slice(0, 10)
        : field.defaultValue || ''),
    ]),
  ))

  function handleFieldChange(field: FormFieldConfig, value: string) {
    setErrors((current) => current[field.name] ? { ...current, [field.name]: '' } : current)
    setValues((current) => {
      const next = {
        ...current,
        [field.name]: value,
        ...(field.prefillTarget && field.prefillValues?.[value] !== undefined
          ? { [field.prefillTarget]: field.prefillValues[value] }
          : {}),
      }
      // A field's option set just changed underneath it (e.g. unit category changed, so the
      // subtype list changed) — its previous selection may no longer be valid, so clear it.
      config.fields.forEach((dependent) => {
        if (dependent.dependsOn === field.name) next[dependent.name] = ''
      })
      return next
    })
  }

  const visibleFields = config.fields.filter((field) => isFieldVisible(field, values))

  return (
    <form
      className="schema-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const formData = new FormData(event.currentTarget)
        const submittedValues: FormValues = {}
        visibleFields.forEach((field) => {
          submittedValues[field.name] = field.type === 'file'
            ? formData.getAll(field.name).filter((value): value is File => value instanceof File && value.size > 0)
            : field.type === 'checkbox-group'
              ? formData.getAll(field.name).join(',')
              : String(formData.get(field.name) || '')
        })
        const nextErrors = validateForm({ ...config, fields: visibleFields }, submittedValues)

        setErrors(nextErrors)
        if (Object.keys(nextErrors).length) return
        onSubmit?.(submittedValues)
      }}
    >
      {visibleFields.map((field) => (
        <FormControl
          field={{ ...field, options: fieldOptions(field, values) }}
          error={errors[field.name]}
          onChange={(value) => handleFieldChange(field, value)}
          value={values[field.name] || ''}
          key={field.name}
        />
      ))}
      <div className="form-actions">
        {onCancel ? (
          <button className="secondary-button form-action-button" onClick={onCancel} type="button">
            Cancel
          </button>
        ) : null}
        <button className="primary-button form-action-button" type="submit">
          {config.submitLabel}
        </button>
      </div>
    </form>
  )
}

function FormControl({
  error,
  field,
  onChange,
  value,
}: {
  error?: string
  field: FormFieldConfig
  onChange: (value: string) => void
  value: string
}) {
  const fieldClassName = field.wide ? 'wide-field' : undefined

  if (field.type === 'searchable-select' || field.type === 'select') {
    return (
      <div className={`form-field ${fieldClassName || ''}`}>
        <span className="field-label">{field.label}</span>
        <SearchableSelect
          label={field.label}
          name={field.name}
          options={field.options || []}
          placeholder={field.placeholder}
          required={field.required}
          invalid={Boolean(error)}
          onChange={onChange}
          readOnly={field.readOnly}
          value={value}
        />
        {error ? <small className="field-error">{error}</small> : null}
        {field.helpText ? <small className="field-help">{field.helpText}</small> : null}
      </div>
    )
  }

  if (field.type === 'checkbox-group') {
    return (
      <div className={`form-field wide-field ${fieldClassName || ''}`}>
        <span className="field-label">{field.label}</span>
        <CheckboxGroupField
          name={field.name}
          onChange={onChange}
          options={field.options || []}
          selected={value}
        />
        {error ? <small className="field-error">{error}</small> : null}
        {field.helpText ? <small className="field-help">{field.helpText}</small> : null}
      </div>
    )
  }

  if (field.type === 'file') {
    return (
      <div className="form-field wide-field">
        <span className="field-label">{field.label}</span>
        <ImageUploader
          accept={field.accept}
          multiple={field.multiple}
          name={field.name}
          required={field.required}
        />
        {error ? <small className="field-error">{error}</small> : null}
        {field.helpText ? <small className="field-help">{field.helpText}</small> : null}
      </div>
    )
  }

  if (field.type === 'textarea') {
    return (
      <label className="wide-field">
        {field.label}
        <textarea
          name={field.name}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder}
          required={field.required}
          rows={4}
          value={value}
        />
        {error ? <small className="field-error">{error}</small> : null}
      </label>
    )
  }

  return (
    <label className={fieldClassName}>
      {field.label}
      <input
        max={field.max}
        min={field.min}
        name={field.name}
        onChange={(event) => onChange(event.target.value)}
        placeholder={field.placeholder}
        readOnly={field.readOnly}
        required={field.required}
        type={field.type}
        value={value}
      />
      {error ? <small className="field-error">{error}</small> : null}
      {field.helpText ? <small className="field-help">{field.helpText}</small> : null}
    </label>
  )
}
