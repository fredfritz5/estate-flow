-- Owners can now choose to send a reminder stage via SMS, Email, or Both. The idempotency
-- claim in invoice_reminder_log stays one row per (invoice_id, stage) regardless of channel
-- count - 'Both' just documents that both were attempted for that single firing.
ALTER TABLE notification_templates
  MODIFY COLUMN channel ENUM('SMS', 'Email', 'Push', 'Both') NOT NULL;

ALTER TABLE invoice_reminder_log
  MODIFY COLUMN channel ENUM('SMS', 'Email', 'Push', 'Both') NOT NULL DEFAULT 'SMS';
