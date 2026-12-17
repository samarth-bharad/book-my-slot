-- =============================================================================
-- Migration: 002_booking_range_and_email_verification.sql
-- Project: Book My Slot – PlayMapJS
-- Description: Adds continuous multi-slot duration/linkage and customer email
--              verification columns without modifying or removing existing data.
-- =============================================================================

-- 1. BOOKINGS TABLE: Track total booking duration in minutes
ALTER TABLE bookings
  ADD COLUMN duration_minutes INT NOT NULL DEFAULT 60 AFTER end_time;

UPDATE bookings
  SET duration_minutes = TIMESTAMPDIFF(MINUTE, start_time, end_time)
  WHERE TIMESTAMPDIFF(MINUTE, start_time, end_time) > 0;

-- 2. TURF_SLOTS TABLE: Link multiple reserved slots back to a single continuous booking
ALTER TABLE turf_slots
  ADD COLUMN booking_id INT NULL AFTER locked_by_user_id,
  ADD INDEX idx_turf_slots_booking (booking_id),
  ADD CONSTRAINT fk_turf_slots_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL;

-- 3. USERS TABLE: Customer email verification status and hashed single-use token storage
ALTER TABLE users
  ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT FALSE AFTER is_active,
  ADD COLUMN email_verification_token_hash VARCHAR(64) NULL AFTER email_verified,
  ADD COLUMN email_verification_expires_at TIMESTAMP NULL AFTER email_verification_token_hash,
  ADD COLUMN email_verified_at TIMESTAMP NULL AFTER email_verification_expires_at,
  ADD COLUMN last_verification_sent_at TIMESTAMP NULL AFTER email_verified_at,
  ADD INDEX idx_users_verification_token (email_verification_token_hash);
