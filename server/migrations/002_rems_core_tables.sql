CREATE TABLE roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE permissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(120) NOT NULL UNIQUE,
  description VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE role_permissions (
  role_id INT NOT NULL,
  permission_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_role_permissions_role
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_role_permissions_permission
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE users
  ADD COLUMN phone VARCHAR(40) NULL AFTER email,
  ADD COLUMN role_id INT NULL AFTER role_name,
  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER status,
  ADD COLUMN last_login_at DATETIME NULL AFTER is_active,
  ADD INDEX idx_users_role_id (role_id),
  ADD CONSTRAINT fk_users_role_id
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL;

CREATE TABLE owners (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NULL,
  phone VARCHAR(40) NULL,
  bank_account_number VARCHAR(80) NULL,
  management_fee_type ENUM('Flat', 'Percentage') NOT NULL DEFAULT 'Percentage',
  management_fee_value DECIMAL(12,2) NOT NULL DEFAULT 0,
  user_id VARCHAR(40) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_owners_email (email),
  INDEX idx_owners_active (is_active),
  CONSTRAINT fk_owners_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE properties
  ADD COLUMN name VARCHAR(180) NULL AFTER id,
  ADD COLUMN address_line VARCHAR(255) NULL AFTER category,
  ADD COLUMN region VARCHAR(120) NULL AFTER address_line,
  ADD COLUMN city VARCHAR(120) NULL AFTER region,
  ADD COLUMN owner_id INT NULL AFTER owner_name,
  ADD COLUMN size_sqm DECIMAL(12,2) NULL AFTER status,
  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER notes,
  ADD INDEX idx_properties_owner_id (owner_id),
  ADD INDEX idx_properties_city_status (city, status),
  ADD CONSTRAINT fk_properties_owner_id
    FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE SET NULL;

CREATE TABLE units (
  id INT AUTO_INCREMENT PRIMARY KEY,
  property_id VARCHAR(80) NOT NULL,
  unit_type ENUM('Apartment', 'Office', 'Shop', 'House', 'Land') NOT NULL,
  unit_number VARCHAR(80) NOT NULL,
  bedrooms INT NOT NULL DEFAULT 0,
  bathrooms INT NOT NULL DEFAULT 0,
  rent_amount DECIMAL(12,2) NULL,
  sale_price DECIMAL(14,2) NULL,
  availability_status ENUM('Vacant', 'Reserved', 'Occupied', 'UnderMaintenance') NOT NULL DEFAULT 'Vacant',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_units_property_number (property_id, unit_number),
  INDEX idx_units_availability (availability_status),
  CONSTRAINT fk_units_property
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tenants (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NULL,
  phone VARCHAR(40) NULL,
  national_id_number VARCHAR(80) NULL,
  emergency_contact_name VARCHAR(160) NULL,
  emergency_contact_phone VARCHAR(40) NULL,
  user_id VARCHAR(40) NULL,
  status ENUM('Prospective', 'Active', 'Former') NOT NULL DEFAULT 'Prospective',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tenants_email (email),
  INDEX idx_tenants_status (status),
  CONSTRAINT fk_tenants_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE leases (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  unit_id INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  rent_amount DECIMAL(12,2) NOT NULL,
  billing_frequency ENUM('Monthly', 'Quarterly', 'Annual') NOT NULL DEFAULT 'Monthly',
  security_deposit DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('Active', 'Renewed', 'Terminated', 'Expired') NOT NULL DEFAULT 'Active',
  termination_reason TEXT NULL,
  move_out_date DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_leases_status_dates (status, start_date, end_date),
  CONSTRAINT fk_leases_tenant
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT,
  CONSTRAINT fk_leases_unit
    FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE invoices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lease_id INT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  amount_due DECIMAL(12,2) NOT NULL,
  amount_paid DECIMAL(12,2) NOT NULL DEFAULT 0,
  due_date DATE NOT NULL,
  status ENUM('Unpaid', 'PartiallyPaid', 'Paid', 'Overdue') NOT NULL DEFAULT 'Unpaid',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_invoices_status_due (status, due_date),
  CONSTRAINT fk_invoices_lease
    FOREIGN KEY (lease_id) REFERENCES leases(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sales_leads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NULL,
  phone VARCHAR(40) NULL,
  source VARCHAR(120) NULL,
  preferred_unit_id INT NULL,
  budget_amount DECIMAL(14,2) NULL,
  stage ENUM('New', 'Qualified', 'Viewing', 'Negotiation', 'Reserved', 'Lost', 'Won') NOT NULL DEFAULT 'New',
  assigned_user_id VARCHAR(40) NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sales_leads_stage (stage),
  CONSTRAINT fk_sales_leads_unit
    FOREIGN KEY (preferred_unit_id) REFERENCES units(id) ON DELETE SET NULL,
  CONSTRAINT fk_sales_leads_assigned_user
    FOREIGN KEY (assigned_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sales_reservations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NULL,
  unit_id INT NOT NULL,
  reservation_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  reserved_until DATE NOT NULL,
  status ENUM('Active', 'Expired', 'Cancelled', 'Converted') NOT NULL DEFAULT 'Active',
  created_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sales_reservations_status (status),
  CONSTRAINT fk_sales_reservations_lead
    FOREIGN KEY (lead_id) REFERENCES sales_leads(id) ON DELETE SET NULL,
  CONSTRAINT fk_sales_reservations_unit
    FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sales_reservations_user
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sales (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reservation_id INT NULL,
  unit_id INT NOT NULL,
  buyer_name VARCHAR(160) NOT NULL,
  buyer_email VARCHAR(255) NULL,
  buyer_phone VARCHAR(40) NULL,
  sale_amount DECIMAL(14,2) NOT NULL,
  commission_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  agent_user_id VARCHAR(40) NULL,
  status ENUM('Draft', 'PendingPayment', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Draft',
  closed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sales_status (status),
  CONSTRAINT fk_sales_reservation
    FOREIGN KEY (reservation_id) REFERENCES sales_reservations(id) ON DELETE SET NULL,
  CONSTRAINT fk_sales_unit
    FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sales_agent_user
    FOREIGN KEY (agent_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT NULL,
  sale_id INT NULL,
  amount DECIMAL(12,2) NOT NULL,
  channel ENUM('Cash', 'BankTransfer', 'MobileMoney', 'Online') NOT NULL,
  reference_number VARCHAR(120) NULL,
  status ENUM('Completed', 'Reversed', 'Pending') NOT NULL DEFAULT 'Pending',
  recorded_by_user_id VARCHAR(40) NULL,
  paid_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_payments_status_paid_at (status, paid_at),
  CONSTRAINT fk_payments_invoice
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL,
  CONSTRAINT fk_payments_sale
    FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE SET NULL,
  CONSTRAINT fk_payments_recorded_by
    FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vendors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  service_category VARCHAR(120) NOT NULL,
  phone VARCHAR(40) NULL,
  email VARCHAR(255) NULL,
  performance_rating DECIMAL(3,2) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_vendors_category (service_category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE expenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  property_id VARCHAR(80) NOT NULL,
  category VARCHAR(120) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  vendor_id INT NULL,
  expense_date DATE NOT NULL,
  description TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_expenses_property_date (property_id, expense_date),
  CONSTRAINT fk_expenses_property
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
  CONSTRAINT fk_expenses_vendor
    FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ledger_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  entry_date DATE NOT NULL,
  account_code VARCHAR(40) NOT NULL,
  debit_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  credit_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  property_id VARCHAR(80) NULL,
  source_type ENUM('Payment', 'JournalEntry', 'Expense', 'Refund') NOT NULL,
  source_id VARCHAR(80) NULL,
  memo TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ledger_entry_account (entry_date, account_code),
  CONSTRAINT fk_ledger_property
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE maintenance_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  unit_id INT NOT NULL,
  raised_by_user_id VARCHAR(40) NULL,
  category VARCHAR(120) NOT NULL,
  priority ENUM('Low', 'Normal', 'Urgent') NOT NULL DEFAULT 'Normal',
  description TEXT NOT NULL,
  status ENUM('New', 'Reviewed', 'InProgress', 'Closed', 'Rejected') NOT NULL DEFAULT 'New',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_maintenance_status_priority (status, priority),
  CONSTRAINT fk_maintenance_unit
    FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE,
  CONSTRAINT fk_maintenance_raised_by
    FOREIGN KEY (raised_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE work_orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  maintenance_request_id INT NOT NULL,
  vendor_id INT NULL,
  assigned_user_id VARCHAR(40) NULL,
  scheduled_for DATETIME NULL,
  completed_at DATETIME NULL,
  cost_amount DECIMAL(12,2) NULL,
  status ENUM('Open', 'Assigned', 'InProgress', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Open',
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_work_orders_status (status),
  CONSTRAINT fk_work_orders_request
    FOREIGN KEY (maintenance_request_id) REFERENCES maintenance_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_work_orders_vendor
    FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL,
  CONSTRAINT fk_work_orders_user
    FOREIGN KEY (assigned_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  entity_type ENUM('Lease', 'Property', 'Tenant', 'Owner', 'Unit', 'Sale', 'Invoice') NOT NULL,
  entity_id VARCHAR(80) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  storage_path TEXT NOT NULL,
  version_number INT NOT NULL DEFAULT 1,
  uploaded_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_documents_entity (entity_type, entity_id),
  CONSTRAINT fk_documents_uploaded_by
    FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  recipient_type ENUM('Tenant', 'Owner', 'User') NOT NULL,
  recipient_id VARCHAR(80) NOT NULL,
  channel ENUM('SMS', 'Email', 'Push') NOT NULL,
  template_key VARCHAR(120) NOT NULL,
  status ENUM('Sent', 'Failed', 'Pending') NOT NULL DEFAULT 'Pending',
  sent_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_notifications_recipient (recipient_type, recipient_id),
  INDEX idx_notifications_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(40) NULL,
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(80) NULL,
  details JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_logs_entity (entity_type, entity_id),
  INDEX idx_audit_logs_user_created (user_id, created_at),
  CONSTRAINT fk_audit_logs_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
