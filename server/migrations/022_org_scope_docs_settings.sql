ALTER TABLE documents ADD COLUMN organization_id INT NULL AFTER id;
UPDATE documents SET organization_id = 1;
ALTER TABLE documents
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_documents_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_documents_organization (organization_id);

ALTER TABLE notifications ADD COLUMN organization_id INT NULL AFTER id;
UPDATE notifications SET organization_id = 1;
ALTER TABLE notifications
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_notifications_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_notifications_organization (organization_id);

ALTER TABLE audit_logs ADD COLUMN organization_id INT NULL AFTER id;
UPDATE audit_logs SET organization_id = 1;
ALTER TABLE audit_logs
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_audit_logs_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_audit_logs_organization (organization_id);

ALTER TABLE report_presets ADD COLUMN organization_id INT NULL AFTER id;
UPDATE report_presets SET organization_id = 1;
ALTER TABLE report_presets
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_report_presets_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_report_presets_organization (organization_id);

ALTER TABLE owner_statements ADD COLUMN organization_id INT NULL AFTER id;
UPDATE owner_statements SET organization_id = 1;
ALTER TABLE owner_statements
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_owner_statements_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_owner_statements_organization (organization_id);

ALTER TABLE owner_payouts ADD COLUMN organization_id INT NULL AFTER id;
UPDATE owner_payouts SET organization_id = 1;
ALTER TABLE owner_payouts
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_owner_payouts_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_owner_payouts_organization (organization_id);

ALTER TABLE invoice_reminder_log ADD COLUMN organization_id INT NULL AFTER id;
UPDATE invoice_reminder_log SET organization_id = 1;
ALTER TABLE invoice_reminder_log
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_invoice_reminder_log_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_invoice_reminder_log_organization (organization_id);

ALTER TABLE roles ADD COLUMN organization_id INT NULL AFTER id;
UPDATE roles SET organization_id = 1;
ALTER TABLE roles
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_roles_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_roles_organization (organization_id);

ALTER TABLE notification_templates ADD COLUMN organization_id INT NULL AFTER id;
UPDATE notification_templates SET organization_id = 1;
ALTER TABLE notification_templates
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_notification_templates_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_notification_templates_organization (organization_id);

ALTER TABLE integration_settings ADD COLUMN organization_id INT NULL AFTER id;
UPDATE integration_settings SET organization_id = 1;
ALTER TABLE integration_settings
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_integration_settings_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_integration_settings_organization (organization_id);

-- system_settings: setting_key is currently the primary key itself; move to a composite
-- (organization_id, setting_key) primary key so each org can keep its own config namespace.
ALTER TABLE system_settings ADD COLUMN organization_id INT NULL AFTER setting_key;
UPDATE system_settings SET organization_id = 1;
ALTER TABLE system_settings
  MODIFY organization_id INT NOT NULL,
  DROP PRIMARY KEY,
  ADD PRIMARY KEY (organization_id, setting_key),
  ADD CONSTRAINT fk_system_settings_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;

-- chart_accounts: code is currently the primary key itself; every org needs its own
-- '1000'/'4000'/etc, so introduce a surrogate id and scope code uniqueness per org.
ALTER TABLE chart_accounts
  ADD COLUMN id INT NOT NULL AUTO_INCREMENT FIRST,
  ADD UNIQUE KEY uq_chart_accounts_id (id);

ALTER TABLE chart_accounts ADD COLUMN organization_id INT NULL AFTER id;
UPDATE chart_accounts SET organization_id = 1;

ALTER TABLE chart_accounts
  MODIFY organization_id INT NOT NULL,
  DROP PRIMARY KEY,
  DROP INDEX uq_chart_accounts_id,
  ADD PRIMARY KEY (id),
  ADD UNIQUE KEY uq_chart_accounts_org_code (organization_id, code),
  ADD CONSTRAINT fk_chart_accounts_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT;

-- Rescope string-keyed uniqueness that was previously global to per-organization.
ALTER TABLE users
  DROP INDEX email,
  ADD UNIQUE KEY uq_users_org_email (organization_id, email);

ALTER TABLE owners
  DROP INDEX uq_owners_email,
  ADD UNIQUE KEY uq_owners_org_email (organization_id, email);

ALTER TABLE tenants
  DROP INDEX uq_tenants_email,
  ADD UNIQUE KEY uq_tenants_org_email (organization_id, email);

ALTER TABLE invoices
  DROP INDEX uq_invoices_invoice_number,
  ADD UNIQUE KEY uq_invoices_org_invoice_number (organization_id, invoice_number);

ALTER TABLE roles
  DROP INDEX name,
  ADD UNIQUE KEY uq_roles_org_name (organization_id, name);

ALTER TABLE notification_templates
  DROP INDEX template_key,
  ADD UNIQUE KEY uq_notification_templates_org_key (organization_id, template_key);

ALTER TABLE integration_settings
  DROP INDEX provider_key,
  ADD UNIQUE KEY uq_integration_settings_org_key (organization_id, provider_key);

ALTER TABLE journal_batches
  DROP INDEX reference_number,
  ADD UNIQUE KEY uq_journal_batches_org_reference (organization_id, reference_number);
