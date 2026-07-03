export const propertySeed = [
  {
    id: 'prop-riverside-heights', title: 'Riverside Heights', category: 'Apartment block',
    location: 'Westlands, Nairobi', owner: 'Savannah Holdings Ltd', price: 'KES 21.5M',
    status: 'For sale', beds: 4, baths: 3, units: 18, documents: 7,
    image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=80',
    notes: 'Premium duplex inventory with two staged units and active buyer tours.',
  },
  {
    id: 'prop-amani-courtyard', title: 'Amani Courtyard', category: 'Townhouses',
    location: 'Kileleshwa, Nairobi', owner: 'Nia Property Group', price: 'KES 165K/mo',
    status: 'Leasing', beds: 3, baths: 2, units: 12, documents: 5,
    image: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=900&q=80',
    notes: 'Three vacant homes are ready for tenant screening this week.',
  },
  {
    id: 'prop-mombasa-road-studios', title: 'Mombasa Road Studios', category: 'Serviced studios',
    location: 'Syokimau, Machakos', owner: 'Coastline Estates', price: 'KES 58K/mo',
    status: 'Managed', beds: 1, baths: 1, units: 42, documents: 11,
    image: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=900&q=80',
    notes: 'Short-stay conversion under review after maintenance inspection.',
  },
]

const row = (primary, secondary, status, meta) => ({
  id: crypto.randomUUID(), primary, secondary, status, meta, formValues: {},
})

export const workspaceSeed = {
  units: [row('RH-A14', 'Riverside Heights', 'Vacant', 'KES 145K/mo'), row('AC-T03', 'Amani Courtyard', 'Reserved', 'KES 165K/mo'), row('MS-S22', 'Mombasa Road Studios', 'Occupied', 'KES 58K/mo')],
  tenants: [row('Amina Wekesa', 'Amani Courtyard T03', 'Screening', 'Updated today'), row('Brian Otieno', 'Riverside Heights A14', 'Tour booked', 'Today, 14:00'), row('Maya Shah', 'Mombasa Road Studios S22', 'Active', 'Lease renews Jul 18')],
  owners: [row('Savannah Holdings Ltd', '18 units', 'Statement ready', 'KES 4.8M'), row('Nia Property Group', '12 units', 'Payout pending', 'KES 2.1M'), row('Coastline Estates', '42 units', 'Inspection review', 'KES 5.9M')],
  leases: [row('Amani Courtyard T03', 'Starts Jul 1', 'Draft sent', 'KES 165K/mo'), row('Riverside Heights A14', 'Deposit pending', 'Negotiation', 'KES 145K/mo'), row('Mombasa Road Studios S22', 'Expires Jul 18', 'Renewal due', 'KES 58K/mo')],
  sales: [row('Riverside Heights PH2', 'KES 28M', 'Offer pending', 'Agent: Wairimu'), row('Karen Ridge Villas', 'KES 54M', 'Reservation', 'Deposit due Jun 26'), row('Garden Estate Villa', 'KES 42M', 'Contract review', 'Legal assigned')],
  invoices: [row('Maya Shah', 'KES 58K', 'Paid', 'Receipt #RF-1092'), row('Amina Wekesa', 'KES 330K', 'Deposit due', 'Due Jun 27'), row('Joseph Kariuki', 'KES 92K', 'Overdue', 'Reminder sent')],
  payments: [row('M-Pesa batch 7421', 'KES 1.8M', 'Partially matched', '14 entries'), row('Bank transfer', 'KES 450K', 'Matched', 'Savannah Holdings'), row('Card payment', 'KES 72K', 'Refund review', 'Tenant move-out')],
  accounting: [row('Rental income', 'Credit - KES 38.6M', 'Posted', 'June ledger'), row('Maintenance expense', 'Debit - KES 2.4M', 'Under review', 'Vendor costs'), row('Owner payable', 'Credit - KES 12.8M', 'Pending payout', 'Payout cycle')],
  maintenance: [row('AC-T03 plumbing', 'Due today', 'Vendor assigned', 'KES 18K estimate'), row('RH lobby lights', 'Due Jun 24', 'Quote requested', 'Facilities team'), row('MS-S22 AC service', 'Closed today', 'Completed', 'Photos attached')],
  documents: [row('Lease pack AC-T03', 'Amina Wekesa', 'Signature pending', '5 files'), row('Title deed RH', 'Savannah Holdings', 'Verified', '2 files'), row('Inspection photos MS', 'Maintenance', 'Uploaded', '18 files')],
  reports: [row('Owner statement pack', 'Monthly', 'Ready', '31 statements'), row('Collections report', 'Weekly', 'Scheduled', 'Next run Friday'), row('Maintenance SLA', 'Operational', 'Draft', '4 risk items')],
  settings: [row('Super Admin', 'Full access', 'Active', '31 permissions'), row('Property Manager', 'Operations', 'Active', '22 permissions'), row('Accountant', 'Financial', 'Active', '13 permissions')],
}

export const store = {
  properties: structuredClone(propertySeed),
  workspaces: structuredClone(workspaceSeed),
}

export function resetStore() {
  store.properties = structuredClone(propertySeed)
  store.workspaces = structuredClone(workspaceSeed)
}
