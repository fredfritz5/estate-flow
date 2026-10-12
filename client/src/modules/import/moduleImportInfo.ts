import type { ImportModuleKey } from './import.api'

export type ColumnInfo = {
  name: string
  description: string
  required: boolean
  example: string
  allowedValues?: string[]
}

export type ModuleImportInfo = {
  title: string
  intro: string
  steps: string[]
  exampleColumns: string[]
  exampleRows: string[][]
  columns: ColumnInfo[]
}

// Mirrors server/src/services/bulkImport.service.js's SHEETS contract - kept in sync by hand
// since the two codebases don't share types. If the backend contract changes, this needs a
// matching update, or the glossary/example table will describe columns that no longer match.
export const MODULE_IMPORT_INFO: Record<ImportModuleKey, ModuleImportInfo> = {
  owners: {
    title: 'Import Owners',
    intro: 'Add multiple property owners at once using an Excel file.',
    steps: [
      'Download the empty Owners template below.',
      'Open it in Excel or any compatible spreadsheet program.',
      "Enter each owner's information in its own row, starting immediately below the column headings (row 2).",
      'Complete the fields marked as required.',
      'Save the file as .xlsx.',
      'Upload it here to preview your records before anything is saved.',
      'Review the results, fix anything flagged, and confirm.',
    ],
    exampleColumns: ['Owner Ref *', 'Owner Name *', 'Phone', 'Email', 'Management Fee Type', 'Management Fee Value'],
    exampleRows: [
      ['OWN001', 'Mwangaza Rental Holdings', '0712000000', 'owner@example.com', 'Percentage', '10'],
      ['OWN002', 'Baraka Residential Properties', '0722000000', 'manager@example.com', 'Flat', '5000'],
    ],
    columns: [
      { name: 'Owner Ref', description: "A short code you choose to identify this owner, such as OWN001. It's permanent - reuse it later when importing Properties to link them to this owner.", required: true, example: 'OWN001' },
      { name: 'Owner Name', description: 'The name of the person or company that owns the property.', required: true, example: 'Mwangaza Rental Holdings' },
      { name: 'Phone', description: "The owner's phone number.", required: false, example: '0712000000' },
      { name: 'Email', description: "The owner's email address.", required: false, example: 'owner@example.com' },
      { name: 'Management Fee Type', description: 'How your management fee for this owner is calculated.', required: false, example: 'Percentage', allowedValues: ['Flat', 'Percentage', 'Tiered'] },
      { name: 'Management Fee Value', description: 'The fee amount or percentage. Leave blank to set this later in the app.', required: false, example: '10' },
    ],
  },
  properties: {
    title: 'Import Properties',
    intro: 'Add multiple properties at once, each linked to an owner you already have in RazzoProperty.',
    steps: [
      'Make sure the owner for each property has already been imported (or added by hand) first.',
      'Download the empty Properties template below.',
      'Enter each property in its own row, starting immediately below the column headings (row 2).',
      'In the Owner Ref column, use the same reference code you gave that owner when you imported them.',
      'Complete the fields marked as required.',
      'Save as .xlsx and upload it here to preview before anything is saved.',
    ],
    exampleColumns: ['Property Ref *', 'Property Name *', 'Owner Ref *', 'Town / Area', 'Status'],
    exampleRows: [
      ['PROP001', 'Greenview Apartments', 'OWN001', 'Chuka', 'Active'],
      ['PROP002', 'Nairobi Gardens', 'OWN001', 'Nairobi', 'Active'],
    ],
    columns: [
      { name: 'Property Ref', description: 'A short code you choose, such as PROP001. Reuse it later when importing Units.', required: true, example: 'PROP001' },
      { name: 'Property Name', description: 'The name of the building or property.', required: true, example: 'Greenview Apartments' },
      { name: 'Owner Ref', description: 'Must exactly match the reference you gave this property\'s owner when you imported them.', required: true, example: 'OWN001' },
      { name: 'Property Type', description: 'A free-text description, e.g. "Apartment Block".', required: false, example: 'Apartment Block' },
      { name: 'Category', description: 'The broad category RazzoProperty uses for this property.', required: false, example: 'Residential', allowedValues: ['Residential', 'Commercial', 'Land'] },
      { name: 'County', description: 'The county the property is in.', required: false, example: 'Tharaka Nithi' },
      { name: 'Town / Area', description: 'The town or area.', required: false, example: 'Chuka' },
      { name: 'Street / Landmark', description: 'A street name or nearby landmark.', required: false, example: 'Near University Gate' },
      { name: 'Price Label', description: 'A short display price range, e.g. "KES 7,500-14,500/mo".', required: false, example: 'KES 7,500-14,500/mo' },
      { name: 'Status', description: "The property's current operating status.", required: false, example: 'Active', allowedValues: ['Draft', 'Active', 'UnderRenovation', 'FullyOccupied', 'Available', 'Sold', 'Decommissioned'] },
      { name: 'Internet Ready', description: 'Whether the property has internet connectivity set up.', required: false, example: 'Yes', allowedValues: ['Yes', 'No'] },
      { name: 'Sewer Type', description: 'The sewer/sanitation connection type.', required: false, example: 'Mains', allowedValues: ['Mains', 'Septic', 'None'] },
      { name: 'Billable Utilities', description: 'Which utilities you bill tenants for here, separated by commas.', required: false, example: 'Water,Garbage' },
      { name: 'Notes', description: 'Any free-text notes about the property.', required: false, example: '' },
    ],
  },
  units: {
    title: 'Import Units',
    intro: 'Add multiple individual units at once, each linked to a property you already have in RazzoProperty.',
    steps: [
      'Make sure the property each unit belongs to has already been imported (or added by hand) first.',
      'Download the empty Units template below.',
      "If you're importing from inside a specific property's page, you can leave Property Ref blank - RazzoProperty already knows which property you mean.",
      'Otherwise, fill in Property Ref on every row to say which property each unit belongs to.',
      'Enter each unit in its own row, starting immediately below the column headings (row 2).',
      'Save as .xlsx and upload it here to preview before anything is saved.',
    ],
    exampleColumns: ['Unit Ref *', 'Property Ref', 'Unit Number / Name *', 'Monthly Rent (KES) *', 'Occupancy *'],
    exampleRows: [
      ['UNIT001', 'PROP001', 'A-01', '8500', 'Vacant'],
      ['UNIT002', 'PROP001', 'A-02', '15000', 'Occupied'],
    ],
    columns: [
      { name: 'Unit Ref', description: 'A short code you choose, such as UNIT001. Reuse it later when importing Tenants & Leases.', required: true, example: 'UNIT001' },
      { name: 'Property Ref', description: "Must match the reference you gave this unit's property. Can be left blank when importing from inside a specific property's page.", required: false, example: 'PROP001' },
      { name: 'Unit Number / Name', description: 'The unit\'s own number or name, e.g. "A-01".', required: true, example: 'A-01' },
      { name: 'Unit Type', description: 'A free-text description, e.g. "Bedsitter" or "Two Bedroom Apartment".', required: false, example: 'Bedsitter' },
      { name: 'Monthly Rent (KES)', description: 'The listed monthly rent for this unit.', required: true, example: '8500' },
      { name: 'Deposit Required (KES)', description: 'The security deposit required.', required: false, example: '8500' },
      { name: 'Service Charge (KES)', description: 'Any separate service charge.', required: false, example: '0' },
      { name: 'Occupancy', description: "The unit's current availability.", required: true, example: 'Vacant', allowedValues: ['Vacant', 'Occupied', 'Reserved', 'UnderNotice', 'UnderMaintenance', 'OffMarket', 'Archived'] },
      { name: 'Furnished', description: 'Whether the unit is furnished.', required: false, example: 'No', allowedValues: ['Yes', 'No'] },
    ],
  },
  'tenants-leases': {
    title: 'Import Tenants & Leases',
    intro: 'Add tenants and their leases at once, each linked to a unit you already have in RazzoProperty. Only include units that are actually occupied.',
    steps: [
      'Make sure the unit each tenant occupies has already been imported (or added by hand) first.',
      'Download the empty Tenants & Leases template below.',
      'Leave vacant units out entirely - add tenants to them later, from inside the app, once they actually move in.',
      'Enter each tenant in its own row, starting immediately below the column headings (row 2).',
      'In the Unit Ref column, use the same reference code you gave that unit when you imported it.',
      'Save as .xlsx and upload it here to preview before anything is saved.',
    ],
    exampleColumns: ['Tenant Ref *', 'Tenant Full Name *', 'Unit Ref *', 'Lease Start Date *', 'Rent Agreed (KES) *'],
    exampleRows: [
      ['TEN001', 'Peter Mwangi', 'UNIT002', '2026-01-01', '15000'],
      ['TEN002', 'Amina Wekesa', 'UNIT005', '2026-02-01', '12000'],
    ],
    columns: [
      { name: 'Tenant Ref', description: 'A short code you choose, not reused anywhere else.', required: true, example: 'TEN001' },
      { name: 'Tenant Full Name', description: "The tenant's full name.", required: true, example: 'Peter Mwangi' },
      { name: 'Tenant Phone', description: "The tenant's phone number.", required: false, example: '0700111222' },
      { name: 'Tenant Email', description: "The tenant's email address.", required: false, example: 'tenant@example.com' },
      { name: 'Unit Ref', description: 'Must match the reference you gave this tenant\'s unit when you imported it.', required: true, example: 'UNIT001' },
      { name: 'Lease Start Date', description: 'The date the lease began.', required: true, example: '2026-01-01' },
      { name: 'Lease End Date', description: 'The date the lease ends. Leave blank to default to one year after the start date.', required: false, example: '2026-12-31' },
      { name: 'Rent Agreed (KES)', description: 'What this specific tenant actually pays - may differ from the unit\'s listed rent.', required: true, example: '15000' },
      { name: 'Deposit Agreed (KES)', description: 'The deposit this tenant paid.', required: false, example: '15000' },
      { name: 'Tenancy Status', description: 'Whether this lease is current or has ended.', required: false, example: 'Active', allowedValues: ['Active', 'Former'] },
    ],
  },
  vendors: {
    title: 'Import Vendors',
    intro: 'Add multiple service providers or contractors at once using an Excel file.',
    steps: [
      'Download the empty Vendors template below.',
      'Enter each vendor in its own row, starting immediately below the column headings (row 2).',
      'Complete the fields marked as required.',
      'Save as .xlsx and upload it here to preview before anything is saved.',
    ],
    exampleColumns: ['Vendor Ref *', 'Vendor / Company Name *', 'Service Category *', 'Phone', 'Email'],
    exampleRows: [
      ['VEN001', 'Reliable Plumbing', 'Plumbing', '0722000000', 'contact@reliableplumbing.test'],
      ['VEN002', 'Bright Spark Electricians', 'Electrical', '0733000000', ''],
    ],
    columns: [
      { name: 'Vendor Ref', description: 'A short code you choose, not reused anywhere else.', required: true, example: 'VEN001' },
      { name: 'Vendor / Company Name', description: 'The name of the service provider or contractor.', required: true, example: 'Reliable Plumbing' },
      { name: 'Service Category', description: 'What kind of service this vendor provides.', required: true, example: 'Plumbing' },
      { name: 'Phone', description: "The vendor's phone number.", required: false, example: '0722000000' },
      { name: 'Email', description: "The vendor's email address.", required: false, example: '' },
    ],
  },
}
