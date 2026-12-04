-- CoachingOS Phase 1 Production Security Hardening Migration
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS payment_orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  purpose ENUM('fee_payment', 'saas_invoice') NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NULL,
  installment_id BIGINT UNSIGNED NULL,
  amount DECIMAL(12, 2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  receipt_ref VARCHAR(120) NOT NULL,
  gateway_provider VARCHAR(40) NOT NULL DEFAULT 'razorpay',
  gateway_order_id VARCHAR(120) NOT NULL UNIQUE,
  gateway_payment_id VARCHAR(120) NULL,
  mode ENUM('live', 'mock_sandbox') NOT NULL DEFAULT 'mock_sandbox',
  status ENUM('created', 'paid', 'failed', 'expired') NOT NULL DEFAULT 'created',
  created_by BIGINT UNSIGNED NULL,
  paid_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_po_tenant_purpose (tenant_id, purpose, entity_id),
  CONSTRAINT fk_po_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
