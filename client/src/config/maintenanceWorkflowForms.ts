import type { FormConfig } from '../types'

// Relocated from WorkflowPanel.tsx's page-wide "control center" - these now render inside a
// single request's own detail view, so every field that used to force re-picking "which
// maintenance request/work order/vendor bill is this for" is dropped from the visible form
// and injected from context on submit instead (see MaintenanceRequestDetail.tsx).

export type MaintenanceWorkflowAction = 'vendor' | 'quote' | 'workOrder' | 'complete' | 'bill' | 'payment'

export const maintenanceWorkflowForms: Record<MaintenanceWorkflowAction, FormConfig> = {
  vendor: {
    title: 'Add maintenance vendor',
    description: 'Register a service provider for quotations and assignments.',
    submitLabel: 'Save vendor',
    fields: [
      { name: 'name', label: 'Vendor name', type: 'text', required: true },
      { name: 'serviceCategory', label: 'Service category', type: 'select', required: true, options: ['Plumbing', 'Electrical', 'Appliance repair', 'Structural', 'Security', 'Cleaning', 'Landscaping', 'Painting', 'Pest control', 'General maintenance'] },
      { name: 'kraPin', label: 'KRA PIN (optional)', type: 'text', placeholder: 'A123456789B' },
      { name: 'phone', label: 'Phone', type: 'tel' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'performanceRating', label: 'Rating', type: 'number', min: 0, max: 5 },
      { name: 'isActive', label: 'Status', type: 'select', required: true, options: ['Active', 'Inactive'], defaultValue: 'Active', helpText: 'A vendor with job history can’t be deleted - set them Inactive instead to retire them.' },
    ],
  },
  quote: {
    title: 'Record vendor quote',
    description: 'Capture a quotation against this maintenance request.',
    submitLabel: 'Save quote',
    fields: [
      { name: 'vendorId', label: 'Vendor', type: 'searchable-select', required: true },
      { name: 'amount', label: 'Quoted amount', type: 'number', required: true, min: 0.01 },
      { name: 'submittedAt', label: 'Submitted date', type: 'date', required: true },
      { name: 'validUntil', label: 'Valid until', type: 'date' },
      { name: 'status', label: 'Decision', type: 'select', required: true, options: ['Submitted', 'Approved', 'Rejected'] },
      { name: 'notes', label: 'Quote notes', type: 'textarea', wide: true },
      { name: 'attachment', label: 'Quotation document', type: 'file', accept: '.pdf,image/*' },
    ],
  },
  workOrder: {
    title: 'Create work order',
    description: 'Assign this job to a vendor and responsible staff member.',
    submitLabel: 'Create work order',
    fields: [
      { name: 'quoteId', label: 'Approved quote', type: 'searchable-select' },
      { name: 'vendorId', label: 'Vendor', type: 'searchable-select' },
      { name: 'assignedUserId', label: 'Assigned staff', type: 'searchable-select' },
      { name: 'scheduledFor', label: 'Scheduled for', type: 'datetime-local' },
      { name: 'approvedCost', label: 'Approved cost', type: 'number', min: 0 },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Open', 'Assigned', 'InProgress'] },
      { name: 'notes', label: 'Instructions', type: 'textarea', wide: true },
    ],
  },
  complete: {
    title: 'Complete and inspect work',
    description: 'Record actual cost and who completed (and, if relevant, inspected) it.',
    submitLabel: 'Complete work',
    fields: [
      { name: 'completedByUserId', label: 'Completed by', type: 'searchable-select' },
      { name: 'inspectedByUserId', label: 'Inspected by (optional)', type: 'searchable-select' },
      { name: 'completedAt', label: 'Completed at', type: 'datetime-local', required: true },
      { name: 'costAmount', label: 'Actual cost', type: 'number', required: true, min: 0 },
      { name: 'notes', label: 'Completion and inspection notes', type: 'textarea', wide: true },
      { name: 'photos', label: 'Completion photos', type: 'file', accept: 'image/*', multiple: true },
    ],
  },
  bill: {
    title: 'Approve vendor bill',
    description: 'Create the property expense and vendor-payable accounting entry.',
    submitLabel: 'Approve bill',
    fields: [
      { name: 'invoiceNumber', label: 'Vendor invoice number', type: 'text', required: true },
      { name: 'invoiceDate', label: 'Invoice date', type: 'date', required: true },
      { name: 'dueDate', label: 'Due date', type: 'date' },
      { name: 'amount', label: 'Approved amount', type: 'number', required: true, min: 0.01 },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Draft', 'Approved'] },
      { name: 'notes', label: 'Approval notes', type: 'textarea', wide: true },
      { name: 'invoiceFile', label: 'Vendor invoice', type: 'file', accept: '.pdf,image/*' },
    ],
  },
  payment: {
    title: 'Pay vendor',
    description: 'Settle the approved vendor bill and post the bank/cash journal.',
    submitLabel: 'Save vendor payment',
    fields: [
      { name: 'amount', label: 'Amount to pay', type: 'number', required: true, min: 0.01 },
      { name: 'channel', label: 'Channel', type: 'select', required: true, options: ['Cash', 'BankTransfer', 'MobileMoney', 'Cheque', 'Online'] },
      { name: 'paidAt', label: 'Payment date', type: 'date', required: true },
      { name: 'referenceNumber', label: 'Reference number', type: 'text' },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Completed', 'Pending'] },
      { name: 'notes', label: 'Payment notes', type: 'textarea', wide: true },
      { name: 'proof', label: 'Payment proof', type: 'file', accept: '.pdf,image/*' },
    ],
  },
}
