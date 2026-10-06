-- Single, generic token mechanism shared by both invite acceptance and password reset -
-- a random high-entropy token is handed to the user (email link), only its SHA-256 hash is
-- ever stored, and consumed_at makes every token single-use while still keeping an audit
-- trail (not deleted on use, just marked spent).
CREATE TABLE IF NOT EXISTS auth_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(80) NOT NULL,
  purpose ENUM('invite', 'password_reset') NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  consumed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_auth_tokens_hash (token_hash),
  INDEX idx_auth_tokens_user_purpose (user_id, purpose),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- users.status is a free-form varchar(30), not an enum - no schema change needed to introduce
-- 'Invited' as a new value. It naturally stays out of every existing status = 'Active' check
-- in the app, so an invited-but-not-yet-accepted user is correctly invisible to login/listing
-- until they accept.
