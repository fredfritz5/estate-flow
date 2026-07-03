ALTER TABLE documents
  ADD COLUMN public_url TEXT NULL AFTER storage_path,
  ADD COLUMN mime_type VARCHAR(160) NULL AFTER public_url,
  ADD COLUMN size_bytes BIGINT NULL AFTER mime_type;
