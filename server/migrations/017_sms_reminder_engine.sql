CREATE TABLE invoice_reminder_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT NOT NULL,
  stage VARCHAR(60) NOT NULL,
  channel ENUM('SMS', 'Email', 'Push') NOT NULL DEFAULT 'SMS',
  status ENUM('Sent', 'Failed') NOT NULL DEFAULT 'Sent',
  provider_reference VARCHAR(120) NULL,
  notification_id INT NULL,
  sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_invoice_reminder_stage (invoice_id, stage),
  INDEX idx_invoice_reminder_sent_at (sent_at),
  CONSTRAINT fk_invoice_reminder_invoice
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  CONSTRAINT fk_invoice_reminder_notification
    FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO notification_templates (template_key, channel, subject, body, is_active, updated_by_user_id)
VALUES
  ('rent_reminder_upcoming', 'SMS', NULL, 'Hi {{tenantName}}, a reminder that your {{chargeType}} of {{currency}} {{amount}} for {{unitLabel}} is due on {{dueDate}}.', 1, NULL),
  ('rent_reminder_due_soon', 'SMS', NULL, 'Hi {{tenantName}}, your {{chargeType}} of {{currency}} {{amount}} for {{unitLabel}} is due in a few days ({{dueDate}}). Please make payment to avoid delays.', 1, NULL),
  ('rent_reminder_due_today', 'SMS', NULL, 'Hi {{tenantName}}, your {{chargeType}} of {{currency}} {{amount}} for {{unitLabel}} is due today. Kindly make payment.', 1, NULL),
  ('rent_reminder_overdue', 'SMS', NULL, 'Hi {{tenantName}}, your {{chargeType}} of {{currency}} {{amount}} for {{unitLabel}} was due on {{dueDate}} and is now overdue. Please settle it as soon as possible.', 1, NULL),
  ('rent_reminder_final_warning', 'SMS', NULL, 'Hi {{tenantName}}, your {{chargeType}} of {{currency}} {{amount}} for {{unitLabel}} is seriously overdue since {{dueDate}}. Failure to pay may result in suspension of services such as water. Please contact us urgently.', 1, NULL);

INSERT INTO integration_settings (provider_key, provider_name, category, status, config_values, is_enabled, updated_by_user_id)
VALUES
  ('africastalking', 'Africa''s Talking SMS', 'SMS', 'Pending', JSON_OBJECT('username', '', 'apiKey', '', 'senderId', ''), 0, NULL);

INSERT INTO system_settings (setting_key, setting_group, setting_value, value_type, updated_by_user_id)
VALUES
  ('sms_reminders.config', 'sms_reminders', JSON_OBJECT(
    'enabled', false,
    'cronExpression', '0 8 * * *',
    'beforeDueDays', JSON_ARRAY(5, 3),
    'overdueOffsets', JSON_ARRAY(3, 7),
    'finalWarningOffset', 14
  ), 'json', NULL);
