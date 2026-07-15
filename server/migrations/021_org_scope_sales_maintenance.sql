ALTER TABLE sales_leads ADD COLUMN organization_id INT NULL AFTER id;
UPDATE sales_leads SET organization_id = 1;
ALTER TABLE sales_leads
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_sales_leads_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_sales_leads_organization (organization_id);

ALTER TABLE sales_reservations ADD COLUMN organization_id INT NULL AFTER id;
UPDATE sales_reservations SET organization_id = 1;
ALTER TABLE sales_reservations
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_sales_reservations_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_sales_reservations_organization (organization_id);

ALTER TABLE sales ADD COLUMN organization_id INT NULL AFTER id;
UPDATE sales SET organization_id = 1;
ALTER TABLE sales
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_sales_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_sales_organization (organization_id);

ALTER TABLE vendors ADD COLUMN organization_id INT NULL AFTER id;
UPDATE vendors SET organization_id = 1;
ALTER TABLE vendors
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_vendors_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_vendors_organization (organization_id);

ALTER TABLE expenses ADD COLUMN organization_id INT NULL AFTER id;
UPDATE expenses SET organization_id = 1;
ALTER TABLE expenses
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_expenses_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_expenses_organization (organization_id);

ALTER TABLE maintenance_requests ADD COLUMN organization_id INT NULL AFTER id;
UPDATE maintenance_requests SET organization_id = 1;
ALTER TABLE maintenance_requests
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_maintenance_requests_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_maintenance_requests_organization (organization_id);

ALTER TABLE work_orders ADD COLUMN organization_id INT NULL AFTER id;
UPDATE work_orders SET organization_id = 1;
ALTER TABLE work_orders
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_work_orders_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_work_orders_organization (organization_id);

ALTER TABLE work_order_quotes ADD COLUMN organization_id INT NULL AFTER id;
UPDATE work_order_quotes SET organization_id = 1;
ALTER TABLE work_order_quotes
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_work_order_quotes_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_work_order_quotes_organization (organization_id);

ALTER TABLE vendor_bills ADD COLUMN organization_id INT NULL AFTER id;
UPDATE vendor_bills SET organization_id = 1;
ALTER TABLE vendor_bills
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_vendor_bills_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_vendor_bills_organization (organization_id);

ALTER TABLE vendor_payments ADD COLUMN organization_id INT NULL AFTER id;
UPDATE vendor_payments SET organization_id = 1;
ALTER TABLE vendor_payments
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_vendor_payments_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_vendor_payments_organization (organization_id);
