-- Unlike other tenant-owned tables, audit_logs can legitimately record a platform
-- admin action taken without picking a specific organization (organizationId = null),
-- so this column stays nullable rather than following the NOT NULL pattern used
-- elsewhere.
ALTER TABLE audit_logs MODIFY organization_id INT NULL;
