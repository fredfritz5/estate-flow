import type { LucideIcon } from 'lucide-react'

export type User = {
  id: string
  name: string
  email: string
  role: string
  status: string
  organizationId: number | null
  organizationName: string | null
  isPlatformAdmin: boolean
  permissions: string[]
}

export type AuthResponse = {
  accessToken: string
  user: User
}

export type PropertyRecord = {
  id: string
  title: string
  category: string
  location: string
  owner: string
  price: string
  status: string
  beds: number
  baths: number
  units: number
  documents: number
  image: string
  notes: string
  internetReady?: boolean
  sewerType?: string | null
  amenities?: { id: number; name: string }[]
  amenityIds?: number[]
  utilityChargeTypes?: string[]
  utilityPrices?: Record<string, number>
  waterPricingMode?: 'Flat' | 'Metered'
  isActive?: boolean
}

export type NavItem = {
  label: string
  path: string
  icon: LucideIcon
  permission: string
  description?: string
  group?: 'Portfolio' | 'People' | 'Finance' | 'Operations' | 'Insights' | 'Administration'
}

export type ModulePageConfig = {
  path: string
  permission: string
  eyebrow: string
  title: string
  summary: string
  icon: LucideIcon
  form: FormConfig
}

export type DataTableRow = {
  id?: string
  primary: string
  secondary: string
  status: string
  meta: string
  date?: string
  formValues?: Record<string, string>
  ownerStatement?: OwnerStatement
}

export type OwnerStatement = {
  propertyCount: number
  unitCount: number
  occupiedUnits: number
  vacantUnits: number
  expectedMonthlyRent: number
  billedAmount: number
  collectedAmount: number
  outstandingAmount: number
  openMaintenance: number
  portfolio: {
    id: string
    title: string
    status?: string
    location?: string
    unitCount: number
    occupiedUnits: number
    expectedMonthlyRent: number
    billedAmount: number
    collectedAmount: number
    outstandingAmount: number
    openMaintenance: number
  }[]
}

export type FormValue = string | File[]
export type FormValues = Record<string, FormValue>

export type FormFieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'password'
  | 'number'
  | 'date'
  | 'datetime-local'
  | 'select'
  | 'searchable-select'
  | 'checkbox-group'
  | 'textarea'
  | 'file'

export type FormFieldConfig = {
  name: string
  label: string
  type: FormFieldType
  required?: boolean
  placeholder?: string
  options?: string[]
  accept?: string
  multiple?: boolean
  helpText?: string
  wide?: boolean
  min?: number
  max?: number
  maxFileSizeMb?: number
  prefillTarget?: string
  prefillValues?: Record<string, string>
  defaultValue?: string
  readOnly?: boolean
  /** Only render/require this field when another field's current value is in this list, or
   * (for a checkbox-group's comma-joined value) contains this one token. */
  visibleWhen?: { field: string; in: string[] } | { field: string; includes: string }
  /** Name of another field whose value selects this field's option set from `optionsByDependency`. */
  dependsOn?: string
  optionsByDependency?: Record<string, string[]>
}

export type FormConfig = {
  title: string
  description: string
  submitLabel: string
  fields: FormFieldConfig[]
}
