-- =============================================================================
-- Migration: 003_password_reset.sql
-- Project: Book My Slot – PlayMapJS
-- Description: Adds hashed password reset token, expiry, and cooldown tracking
--              columns to users without modifying existing data or tables.
-- =============================================================================

ALTER TABLE users
  ADD COLUMN password_reset_token_hash VARCHAR(64) NULL AFTER last_verification_sent_at,
  ADD COLUMN password_reset_expires_at TIMESTAMP NULL AFTER password_reset_token_hash,
  ADD COLUMN last_password_reset_sent_at TIMESTAMP NULL AFTER password_reset_expires_at,
  ADD INDEX idx_users_password_reset_token (password_reset_token_hash);
