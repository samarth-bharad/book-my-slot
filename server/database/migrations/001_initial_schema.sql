-- =============================================================================
-- Migration: 001_initial_schema.sql
-- Project: Book My Slot – PlayMapJS
-- Description: Initial schema for users, turf_owners, turfs, images, slots,
--              bookings, and payments.
-- Engine: InnoDB | Charset: utf8mb4 | Collation: utf8mb4_unicode_ci
-- =============================================================================

-- 1. USERS TABLE
-- Stores accounts across all platform roles (customers, turf owners, admin)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(20) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('customer', 'owner', 'admin') NOT NULL DEFAULT 'customer',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  INDEX idx_users_role (role),
  INDEX idx_users_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. TURF_OWNERS TABLE
-- Extended business & verification profile for turf owners (approval workflow)
CREATE TABLE IF NOT EXISTS turf_owners (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  business_name VARCHAR(150) NOT NULL,
  business_address TEXT NULL,
  id_proof_type VARCHAR(50) NULL COMMENT 'Aadhar, PAN, GSTIN, Business License',
  id_proof_number VARCHAR(100) NULL,
  id_proof_url VARCHAR(255) NULL,
  approval_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  rejection_reason TEXT NULL,
  approved_by INT NULL COMMENT 'References users.id (admin)',
  approved_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_turf_owners_user (user_id),
  INDEX idx_turf_owners_status (approval_status),
  CONSTRAINT fk_turf_owners_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_turf_owners_approver FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. TURFS TABLE
-- Turf details, pricing, operating schedule, and Leaflet GPS coordinates
CREATE TABLE IF NOT EXISTS turfs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  owner_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(180) NOT NULL,
  description TEXT NULL,
  address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  pincode VARCHAR(20) NOT NULL,
  latitude DECIMAL(10, 8) NOT NULL COMMENT 'Leaflet GPS latitude',
  longitude DECIMAL(11, 8) NOT NULL COMMENT 'Leaflet GPS longitude',
  sports_supported VARCHAR(255) NOT NULL COMMENT 'e.g. Football, Cricket, Badminton',
  price_per_hour DECIMAL(10, 2) NOT NULL,
  opening_time TIME NOT NULL DEFAULT '06:00:00',
  closing_time TIME NOT NULL DEFAULT '23:00:00',
  slot_duration_minutes INT NOT NULL DEFAULT 60,
  amenities TEXT NULL COMMENT 'JSON/list of amenities: Floodlights, Parking, Changing Room',
  rules TEXT NULL,
  approval_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  rejection_reason TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_turfs_slug (slug),
  INDEX idx_turfs_owner (owner_id),
  INDEX idx_turfs_city (city),
  INDEX idx_turfs_approval (approval_status),
  INDEX idx_turfs_active (is_active),
  INDEX idx_turfs_coordinates (latitude, longitude),
  CONSTRAINT fk_turfs_owner FOREIGN KEY (owner_id) REFERENCES turf_owners(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. TURF_IMAGES TABLE
-- Multiple photo gallery per turf with cover photo flag
CREATE TABLE IF NOT EXISTS turf_images (
  id INT AUTO_INCREMENT PRIMARY KEY,
  turf_id INT NOT NULL,
  image_url VARCHAR(255) NOT NULL,
  caption VARCHAR(150) NULL,
  is_cover BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_turf_images_turf (turf_id),
  INDEX idx_turf_images_cover (turf_id, is_cover),
  CONSTRAINT fk_turf_images_turf FOREIGN KEY (turf_id) REFERENCES turfs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. TURF_SLOTS TABLE
-- Individual date & time slots. Enforces double-booking prevention and temporary holds.
CREATE TABLE IF NOT EXISTS turf_slots (
  id INT AUTO_INCREMENT PRIMARY KEY,
  turf_id INT NOT NULL,
  slot_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  status ENUM('available', 'hold', 'booked', 'maintenance') NOT NULL DEFAULT 'available',
  hold_expires_at TIMESTAMP NULL COMMENT 'Temporary reservation expiry during checkout',
  locked_by_user_id INT NULL COMMENT 'User holding the slot during checkout',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_turf_slot (turf_id, slot_date, start_time),
  INDEX idx_slots_turf_date (turf_id, slot_date),
  INDEX idx_slots_status (status),
  INDEX idx_slots_hold (hold_expires_at),
  CONSTRAINT fk_turf_slots_turf FOREIGN KEY (turf_id) REFERENCES turfs(id) ON DELETE CASCADE,
  CONSTRAINT fk_turf_slots_locked_user FOREIGN KEY (locked_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. BOOKINGS TABLE
-- Customer reservation records
CREATE TABLE IF NOT EXISTS bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_code VARCHAR(32) NOT NULL COMMENT 'Human-readable unique booking code e.g. BMS-20261023-XXXX',
  user_id INT NOT NULL,
  turf_id INT NOT NULL,
  slot_id INT NOT NULL,
  booking_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  hourly_rate DECIMAL(10, 2) NOT NULL,
  total_amount DECIMAL(10, 2) NOT NULL,
  booking_status ENUM('pending', 'confirmed', 'cancelled', 'completed') NOT NULL DEFAULT 'pending',
  hold_expires_at TIMESTAMP NULL,
  cancellation_reason TEXT NULL,
  cancelled_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bookings_code (booking_code),
  INDEX idx_bookings_user (user_id),
  INDEX idx_bookings_turf (turf_id),
  INDEX idx_bookings_slot (slot_id),
  INDEX idx_bookings_date (booking_date),
  INDEX idx_bookings_status (booking_status),
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_bookings_turf FOREIGN KEY (turf_id) REFERENCES turfs(id) ON DELETE RESTRICT,
  CONSTRAINT fk_bookings_slot FOREIGN KEY (slot_id) REFERENCES turf_slots(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. PAYMENTS TABLE
-- Gateway transactions with signature verification tracking
CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  user_id INT NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  gateway ENUM('razorpay', 'cash', 'manual') NOT NULL DEFAULT 'razorpay',
  razorpay_order_id VARCHAR(100) NULL,
  razorpay_payment_id VARCHAR(100) NULL,
  razorpay_signature VARCHAR(255) NULL,
  status ENUM('pending', 'success', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
  failure_reason TEXT NULL,
  paid_at TIMESTAMP NULL,
  refund_id VARCHAR(100) NULL,
  refund_amount DECIMAL(10, 2) NULL,
  refunded_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payments_order_id (razorpay_order_id),
  INDEX idx_payments_booking (booking_id),
  INDEX idx_payments_user (user_id),
  INDEX idx_payments_status (status),
  INDEX idx_payments_payment_id (razorpay_payment_id),
  CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT,
  CONSTRAINT fk_payments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
