-- Two small, real fields the maintenance-request form already implied but never actually
-- captured: when the tenant/unit is accessible for a visit, and a short note on what was
-- actually done when a request gets resolved (especially for the simple "no work order"
-- resolve path added alongside this migration).
ALTER TABLE maintenance_requests
  ADD COLUMN preferred_access_date DATE NULL AFTER priority,
  ADD COLUMN resolution_notes TEXT NULL AFTER status;
