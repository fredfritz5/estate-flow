ALTER TABLE documents
  MODIFY entity_type ENUM(
    'Lease',
    'Property',
    'Tenant',
    'Owner',
    'Unit',
    'Sale',
    'Invoice',
    'Payment',
    'Maintenance',
    'MaintenanceRequest',
    'WorkOrder',
    'Vendor',
    'Expense'
  ) NOT NULL;
