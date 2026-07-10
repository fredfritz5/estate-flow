// Codes referenced by hardcoded journal-posting logic in rental.repository.js and
// workflow.repository.js (cash/bank debits, rental/sales income credits, maintenance
// expense, management fees, vendor/owner payables). Every organization needs its own
// copy of these rows so account codes resolve within its own (organization_id, code)
// scope. Keep in sync with migrations 010/012, which seed the same set for org 1.
export const defaultChartOfAccounts = [
  { code: '1000', name: 'Cash', accountType: 'Asset' },
  { code: '1100', name: 'Bank', accountType: 'Asset' },
  { code: '2000', name: 'Owner payable', accountType: 'Liability' },
  { code: '2100', name: 'Vendor payable', accountType: 'Liability' },
  { code: '4000', name: 'Rental income', accountType: 'Income' },
  { code: '4100', name: 'Sales income', accountType: 'Income' },
  { code: '5000', name: 'Maintenance expense', accountType: 'Expense' },
  { code: '5100', name: 'Management fees', accountType: 'Income' },
]
