CREATE TABLE IF NOT EXISTS per_diem_rates (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  destination VARCHAR(150) NOT NULL UNIQUE,
  rate DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT IGNORE INTO per_diem_rates (destination, rate) VALUES
  ('Addis Ababa', 900),
  ('Adama', 700),
  ('Arba Minch', 700),
  ('Shashemene', 500),
  ('Dilla', 500);

CREATE TABLE IF NOT EXISTS driver_score_history (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  driver_id INT UNSIGNED NOT NULL,
  period_month CHAR(7) NOT NULL,
  score DECIMAL(5,2) NOT NULL,
  details JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_dsh_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
  UNIQUE KEY uq_dsh_driver_month (driver_id, period_month)
) ENGINE=InnoDB;