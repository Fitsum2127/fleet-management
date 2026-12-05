CREATE DATABASE IF NOT EXISTS hawassa_fleet;
USE hawassa_fleet;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin','fleet_manager','dept_head','staff','driver','mechanic','security','finance','storekeeper') DEFAULT 'staff',
  department VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vehicles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  plate_number VARCHAR(30) NOT NULL UNIQUE,
  model VARCHAR(100),
  chassis_number VARCHAR(100),
  seats INT DEFAULT 4,
  tank_capacity INT DEFAULT 60,
  fuel_type ENUM('petrol','diesel') DEFAULT 'diesel',
  purchase_date DATE NULL,
  odometer INT DEFAULT 0,
  last_service_odo INT DEFAULT 0,
  insurance_expiry DATE NULL,
  inspection_expiry DATE NULL,
  status ENUM('available','in_use','maintenance','out_of_service') DEFAULT 'available'
);

CREATE TABLE IF NOT EXISTS drivers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(30),
  license_category VARCHAR(20),
  license_expiry DATE NULL,
  rating DECIMAL(3,1) DEFAULT 5.0,
  on_leave TINYINT(1) DEFAULT 0
);

CREATE TABLE IF NOT EXISTS trips (
  id INT AUTO_INCREMENT PRIMARY KEY,
  requester_id INT NOT NULL,
  destination VARCHAR(150) NOT NULL,
  purpose VARCHAR(255),
  travel_date DATE NOT NULL,
  travel_time TIME NULL,
  passengers INT DEFAULT 1,
  is_emergency TINYINT(1) DEFAULT 0,
  vehicle_id INT NULL,
  driver_id INT NULL,
  status ENUM('pending_head','pending_manager','approved','rejected','in_progress','completed') DEFAULT 'pending_head',
  gate_token VARCHAR(64) NULL,
  start_odometer INT NULL,
  end_odometer INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fuel_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT NOT NULL,
  liters DECIMAL(8,2) NOT NULL,
  cost DECIMAL(10,2) NOT NULL,
  station VARCHAR(100),
  odometer INT NOT NULL,
  km_per_l DECIMAL(8,2) NULL,
  flag VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS maintenance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT NOT NULL,
  type ENUM('preventive','breakdown') DEFAULT 'preventive',
  description TEXT,
  cost DECIMAL(10,2) DEFAULT 0,
  status ENUM('open','done') DEFAULT 'open',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  action VARCHAR(150),
  details VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);