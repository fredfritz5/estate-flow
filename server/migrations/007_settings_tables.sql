CREATE TABLE system_settings (
  setting_key VARCHAR(120) PRIMARY KEY,
  setting_group VARCHAR(80) NOT NULL,
  setting_value JSON NOT NULL,
  value_type ENUM('string', 'number', 'boolean', 'json') NOT NULL DEFAULT 'json',
  is_sensitive TINYINT(1) NOT NULL DEFAULT 0,
  updated_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_system_settings_group (setting_group),
  CONSTRAINT fk_system_settings_updated_by
    FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notification_templates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  template_key VARCHAR(120) NOT NULL UNIQUE,
  channel ENUM('SMS', 'Email', 'Push') NOT NULL,
  subject VARCHAR(180) NULL,
  body TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_notification_templates_channel (channel),
  CONSTRAINT fk_notification_templates_updated_by
    FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE integration_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  provider_key VARCHAR(120) NOT NULL UNIQUE,
  provider_name VARCHAR(160) NOT NULL,
  category ENUM('Payments', 'Email', 'SMS', 'Accounting', 'Storage', 'Other') NOT NULL DEFAULT 'Other',
  status ENUM('Pending', 'Connected', 'Disabled', 'Error') NOT NULL DEFAULT 'Pending',
  config_values JSON NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  updated_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_integration_settings_category (category),
  CONSTRAINT fk_integration_settings_updated_by
    FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
