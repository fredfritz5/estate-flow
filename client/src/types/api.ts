export type ApiQuery = Record<string, string | number | boolean | undefined>

export type PropertyDto = {
  id: number
  name: string
  category: 'Residential' | 'Commercial' | 'Land'
  addressLine: string
  region: string
  city: string
  neighborhood?: string
  ownerId: number
  status: string
  sizeSqm?: number
}

export type UnitDto = {
  id: number
  propertyId: number
  unitType: 'Apartment' | 'Office' | 'Shop'
  unitNumber: string
  rentAmount?: number
  salePrice?: number
  availabilityStatus: string
}

export type TenantDto = { id: number; fullName: string; email?: string; phone: string; nationalIdNumber?: string; status: string }
export type OwnerDto = { id: number; fullName: string; email?: string; phone?: string; managementFeeType: string; managementFeeValue: number }
export type LeaseDto = { id: number; tenantId: number; unitId: number; startDate: string; endDate: string; rentAmount: number; status: string }
export type LeadDto = { id: number; fullName: string; email?: string; phone: string; unitId?: number; stage: string; assignedAgentId: number }
export type ReservationDto = { id: number; leadId: number; unitId: number; expiresAt: string; status: string }
export type SaleDto = { id: number; reservationId?: number; unitId: number; amount: number; status: string }
export type InvoiceDto = { id: number; leaseId: number; periodStart: string; periodEnd: string; amountDue: number; amountPaid: number; dueDate: string; status: string }
export type PaymentDto = { id: number; invoiceId?: number; saleId?: number; amount: number; channel: string; referenceNumber?: string; status: string }
export type TransactionDto = { id: number; entryDate: string; accountCode: string; debitAmount: number; creditAmount: number; sourceType: string; sourceId: number; memo: string }
export type MaintenanceRequestDto = { id: number; unitId: number; category: string; priority: string; description: string; status: string }
export type WorkOrderDto = { id: number; maintenanceRequestId: number; vendorId?: number; assignedUserId?: number; status: string; actualCost?: number }
export type VendorDto = { id: number; name: string; serviceCategory: string; phone?: string; email?: string; performanceRating?: number }
export type DocumentDto = { id: number; entityType: string; entityId: number; fileName: string; storagePath: string; versionNumber: number }
export type NotificationDto = { id: number; recipientType: string; recipientId: number; channel: string; status: string; sentAt?: string }
export type UserDto = { id: number; fullName: string; email: string; phone?: string; roleId: number; isActive: boolean }
export type RoleDto = { id: number; name: string; permissions: string[] }
export type NotificationTemplateDto = { id: number; templateKey: string; channel: string; subject?: string; body: string }
