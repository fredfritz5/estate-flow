ALTER TABLE users
  ADD COLUMN organization_id INT NULL AFTER id,
  ADD COLUMN is_platform_admin TINYINT(1) NOT NULL DEFAULT 0 AFTER role_id;

UPDATE users SET is_platform_admin = 1, organization_id = NULL WHERE email = 'admin@estateflow.test';
UPDATE users SET organization_id = 1 WHERE organization_id IS NULL AND is_platform_admin = 0;

ALTER TABLE users
  ADD CONSTRAINT chk_users_org_or_platform
    CHECK ((is_platform_admin = 1 AND organization_id IS NULL) OR (is_platform_admin = 0 AND organization_id IS NOT NULL)),
  ADD CONSTRAINT fk_users_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_users_organization (organization_id);

ALTER TABLE owners ADD COLUMN organization_id INT NULL AFTER id;
UPDATE owners SET organization_id = 1;
ALTER TABLE owners
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_owners_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_owners_organization (organization_id);

ALTER TABLE properties ADD COLUMN organization_id INT NULL AFTER id;
UPDATE properties SET organization_id = 1;
ALTER TABLE properties
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_properties_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_properties_organization (organization_id);

ALTER TABLE units ADD COLUMN organization_id INT NULL AFTER id;
UPDATE units SET organization_id = 1;
ALTER TABLE units
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_units_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_units_organization (organization_id);

ALTER TABLE tenants ADD COLUMN organization_id INT NULL AFTER id;
UPDATE tenants SET organization_id = 1;
ALTER TABLE tenants
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_tenants_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_tenants_organization (organization_id);
