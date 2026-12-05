-- Safe migration: only creates missing tables. Existing data is never touched.

CREATE TABLE IF NOT EXISTS vehicles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  plate_number VARCHAR(30) NOT NULL UNIQUE,
  make VARCHAR(60) NOT NULL,
  model VARCHAR(60) NOT NULL,
  chassis_number VARCHAR(60) NULL UNIQUE,
  engine_number VARCHAR(60) NULL,
  year SMALLINT UNSIGNED NULL,
  seats TINYINT UNSIGNED NOT NULL DEFAULT 4,
  vehicle_type ENUM('sedan','suv','pickup','minibus','bus','ambulance','truck') NOT NULL DEFAULT 'sedan',
  fuel_type ENUM('petrol','diesel') NOT NULL DEFAULT 'diesel',
  tank_capacity DECIMAL(6,2) NOT NULL DEFAULT 60.00,
  purchase_date DATE NULL,
  purchase_price DECIMAL(14,2) NOT NULL DEFAULT 0,
  salvage_value DECIMAL(14,2) NOT NULL DEFAULT 0,
  useful_life_years TINYINT UNSIGNED NOT NULL DEFAULT 10,
  current_odometer INT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('available','in_use','under_maintenance','out_of_service') NOT NULL DEFAULT 'available',
  photo VARCHAR(255) NULL,
  department_id INT UNSIGNED NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_vehicle_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
  INDEX idx_vehicle_status (status),
  INDEX idx_vehicle_dept (department_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vehicle_documents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT UNSIGNED NOT NULL,
  doc_type ENUM('libre','insurance','bolo','road_permit','other') NOT NULL,
  doc_number VARCHAR(80) NULL,
  issue_date DATE NULL,
  expiry_date DATE NULL,
  file_path VARCHAR(255) NULL,
  file_name VARCHAR(255) NULL,
  uploaded_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_vdoc_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
  CONSTRAINT fk_vdoc_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_vdoc_vehicle (vehicle_id),
  INDEX idx_vdoc_expiry (expiry_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS drivers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  employee_id VARCHAR(40) NULL,
  license_number VARCHAR(60) NOT NULL UNIQUE,
  license_grade VARCHAR(20) NULL,
  license_expiry DATE NOT NULL,
  address VARCHAR(255) NULL,
  hire_date DATE NULL,
  photo VARCHAR(255) NULL,
  assigned_vehicle_id INT UNSIGNED NULL,
  status ENUM('active','suspended','inactive') NOT NULL DEFAULT 'active',
  safety_score DECIMAL(5,2) NOT NULL DEFAULT 100.00,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_driver_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_driver_vehicle FOREIGN KEY (assigned_vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
  INDEX idx_driver_status (status),
  INDEX idx_driver_license_expiry (license_expiry)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS driver_leaves (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  driver_id INT UNSIGNED NOT NULL,
  leave_type ENUM('annual','sick','maternity','other') NOT NULL DEFAULT 'annual',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason VARCHAR(500) NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  reviewed_by INT UNSIGNED NULL,
  review_note VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_leave_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
  CONSTRAINT fk_leave_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_leave_driver_dates (driver_id, start_date, end_date),
  INDEX idx_leave_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS driver_shifts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  driver_id INT UNSIGNED NOT NULL,
  shift_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  hours_worked DECIMAL(5,2) NOT NULL DEFAULT 0,
  overtime_hours DECIMAL(5,2) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_shift_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
  INDEX idx_shift_driver_date (driver_id, shift_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS trip_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_no VARCHAR(20) NOT NULL UNIQUE,
  requester_id INT UNSIGNED NOT NULL,
  department_id INT UNSIGNED NULL,
  origin VARCHAR(150) NOT NULL DEFAULT 'Hawassa',
  destination VARCHAR(150) NOT NULL,
  purpose VARCHAR(500) NOT NULL,
  trip_date DATE NOT NULL,
  return_date DATE NOT NULL,
  departure_time TIME NOT NULL,
  return_time TIME NULL,
  passenger_count TINYINT UNSIGNED NOT NULL DEFAULT 1,
  passenger_names TEXT NULL,
  trip_type ENUM('city','field') NOT NULL DEFAULT 'city',
  priority ENUM('normal','high','emergency') NOT NULL DEFAULT 'normal',
  status ENUM('pending_dept_head','pending_fleet_manager','assigned','in_progress','completed','rejected','cancelled') NOT NULL DEFAULT 'pending_dept_head',
  vehicle_id INT UNSIGNED NULL,
  driver_id INT UNSIGNED NULL,
  estimated_km INT UNSIGNED NULL,
  pool_group VARCHAR(30) NULL,
  rejection_reason VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_req_user FOREIGN KEY (requester_id) REFERENCES users(id),
  CONSTRAINT fk_req_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
  CONSTRAINT fk_req_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
  CONSTRAINT fk_req_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
  INDEX idx_req_status (status),
  INDEX idx_req_dates (trip_date, return_date),
  INDEX idx_req_requester (requester_id),
  INDEX idx_req_dept (department_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS trip_approvals (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id INT UNSIGNED NOT NULL,
  stage ENUM('submitted','department_head','fleet_manager') NOT NULL,
  decision ENUM('submitted','approved','rejected','assigned') NOT NULL,
  approver_id INT UNSIGNED NULL,
  comment VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_appr_request FOREIGN KEY (request_id) REFERENCES trip_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_appr_user FOREIGN KEY (approver_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_appr_request (request_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS trips (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id INT UNSIGNED NOT NULL UNIQUE,
  vehicle_id INT UNSIGNED NOT NULL,
  driver_id INT UNSIGNED NOT NULL,
  start_odometer INT UNSIGNED NULL,
  end_odometer INT UNSIGNED NULL,
  start_time DATETIME NULL,
  end_time DATETIME NULL,
  distance INT UNSIGNED NULL,
  passengers TINYINT UNSIGNED NULL,
  notes VARCHAR(500) NULL,
  status ENUM('scheduled','in_progress','completed','cancelled') NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_trip_request FOREIGN KEY (request_id) REFERENCES trip_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_trip_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  CONSTRAINT fk_trip_driver FOREIGN KEY (driver_id) REFERENCES drivers(id),
  INDEX idx_trip_vehicle (vehicle_id),
  INDEX idx_trip_driver (driver_id),
  INDEX idx_trip_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS per_diems (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  driver_id INT UNSIGNED NOT NULL,
  trip_id INT UNSIGNED NULL,
  destination VARCHAR(150) NULL,
  days DECIMAL(5,1) NOT NULL DEFAULT 1,
  rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('pending','approved','rejected','paid') NOT NULL DEFAULT 'pending',
  approved_by INT UNSIGNED NULL,
  note VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pd_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
  CONSTRAINT fk_pd_trip FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE SET NULL,
  CONSTRAINT fk_pd_approver FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_pd_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS gate_passes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  trip_id INT UNSIGNED NOT NULL,
  vehicle_id INT UNSIGNED NOT NULL,
  driver_id INT UNSIGNED NOT NULL,
  code VARCHAR(40) NOT NULL UNIQUE,
  token TEXT NOT NULL,
  status ENUM('active','exited','completed','expired','revoked') NOT NULL DEFAULT 'active',
  valid_from DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  exit_time DATETIME NULL,
  entry_time DATETIME NULL,
  exit_odometer INT UNSIGNED NULL,
  entry_odometer INT UNSIGNED NULL,
  exit_scanned_by INT UNSIGNED NULL,
  entry_scanned_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gp_trip FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE,
  CONSTRAINT fk_gp_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  CONSTRAINT fk_gp_driver FOREIGN KEY (driver_id) REFERENCES drivers(id),
  CONSTRAINT fk_gp_exit_user FOREIGN KEY (exit_scanned_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_gp_entry_user FOREIGN KEY (entry_scanned_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_gp_status (status),
  INDEX idx_gp_trip (trip_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS gate_logs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  gate_pass_id INT UNSIGNED NULL,
  vehicle_id INT UNSIGNED NULL,
  event ENUM('exit','entry','rejected') NOT NULL,
  result ENUM('valid','invalid') NOT NULL,
  reason VARCHAR(255) NULL,
  odometer INT UNSIGNED NULL,
  scanned_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gl_pass FOREIGN KEY (gate_pass_id) REFERENCES gate_passes(id) ON DELETE SET NULL,
  CONSTRAINT fk_gl_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
  CONSTRAINT fk_gl_user FOREIGN KEY (scanned_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_gl_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS shuttle_routes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  origin VARCHAR(120) NOT NULL,
  destination VARCHAR(120) NOT NULL,
  stops JSON NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS shuttle_schedules (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  route_id INT UNSIGNED NOT NULL,
  departure_time TIME NOT NULL,
  days_of_week VARCHAR(40) NOT NULL DEFAULT 'Mon,Tue,Wed,Thu,Fri',
  vehicle_id INT UNSIGNED NULL,
  driver_id INT UNSIGNED NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ss_route FOREIGN KEY (route_id) REFERENCES shuttle_routes(id) ON DELETE CASCADE,
  CONSTRAINT fk_ss_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
  CONSTRAINT fk_ss_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
  INDEX idx_ss_route (route_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fuel_quotas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  department_id INT UNSIGNED NOT NULL,
  month CHAR(7) NOT NULL,
  quota_liters DECIMAL(10,2) NOT NULL DEFAULT 0,
  CONSTRAINT fk_fq_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
  UNIQUE KEY uq_fq_dept_month (department_id, month)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fuel_vouchers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(30) NOT NULL UNIQUE,
  vehicle_id INT UNSIGNED NOT NULL,
  department_id INT UNSIGNED NULL,
  liters DECIMAL(8,2) NOT NULL,
  estimated_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('issued','approved','redeemed','expired','rejected') NOT NULL DEFAULT 'issued',
  expiry_date DATE NOT NULL,
  issued_by INT UNSIGNED NULL,
  approved_by INT UNSIGNED NULL,
  redeemed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fv_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  CONSTRAINT fk_fv_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
  CONSTRAINT fk_fv_issuer FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_fv_approver FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_fv_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fuel_logs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT UNSIGNED NOT NULL,
  driver_id INT UNSIGNED NULL,
  liters DECIMAL(8,2) NOT NULL,
  price_per_liter DECIMAL(8,2) NOT NULL,
  total_cost DECIMAL(12,2) NOT NULL,
  station VARCHAR(120) NULL,
  odometer INT UNSIGNED NOT NULL,
  fuel_date DATETIME NOT NULL,
  receipt_photo VARCHAR(255) NULL,
  km_since_last INT UNSIGNED NULL,
  km_per_liter DECIMAL(7,2) NULL,
  voucher_id INT UNSIGNED NULL,
  flagged TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fl_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  CONSTRAINT fk_fl_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
  CONSTRAINT fk_fl_voucher FOREIGN KEY (voucher_id) REFERENCES fuel_vouchers(id) ON DELETE SET NULL,
  CONSTRAINT fk_fl_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_fl_vehicle_date (vehicle_id, fuel_date),
  INDEX idx_fl_flagged (flagged)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fuel_flags (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fuel_log_id INT UNSIGNED NOT NULL,
  reason_code VARCHAR(50) NOT NULL,
  reason VARCHAR(255) NOT NULL,
  status ENUM('open','reviewed') NOT NULL DEFAULT 'open',
  reviewed_by INT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ff_log FOREIGN KEY (fuel_log_id) REFERENCES fuel_logs(id) ON DELETE CASCADE,
  CONSTRAINT fk_ff_user FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_ff_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inspections (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT UNSIGNED NOT NULL,
  driver_id INT UNSIGNED NULL,
  trip_id INT UNSIGNED NULL,
  inspection_type ENUM('pre_trip','post_trip') NOT NULL,
  odometer INT UNSIGNED NULL,
  has_critical_failure TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_insp_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  CONSTRAINT fk_insp_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
  CONSTRAINT fk_insp_trip FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE SET NULL,
  INDEX idx_insp_vehicle (vehicle_id),
  INDEX idx_insp_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inspection_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inspection_id INT UNSIGNED NOT NULL,
  item_key VARCHAR(40) NOT NULL,
  is_critical TINYINT(1) NOT NULL DEFAULT 0,
  result ENUM('ok','problem') NOT NULL DEFAULT 'ok',
  note VARCHAR(255) NULL,
  photo VARCHAR(255) NULL,
  CONSTRAINT fk_ii_insp FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE,
  INDEX idx_ii_insp (inspection_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vendors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  contact_person VARCHAR(120) NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(150) NULL,
  address VARCHAR(255) NULL,
  specialization VARCHAR(150) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS spare_parts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  part_no VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  category VARCHAR(80) NULL,
  unit VARCHAR(20) NOT NULL DEFAULT 'pcs',
  quantity INT NOT NULL DEFAULT 0,
  min_level INT NOT NULL DEFAULT 5,
  unit_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  location VARCHAR(80) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sp_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS maintenance_schedules (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT UNSIGNED NOT NULL,
  service_name VARCHAR(120) NOT NULL,
  interval_km INT UNSIGNED NULL,
  interval_days INT UNSIGNED NULL,
  last_service_km INT UNSIGNED NOT NULL DEFAULT 0,
  last_service_date DATE NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ms_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
  INDEX idx_ms_vehicle (vehicle_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS work_orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  wo_no VARCHAR(20) NOT NULL UNIQUE,
  vehicle_id INT UNSIGNED NOT NULL,
  reported_by INT UNSIGNED NULL,
  mechanic_id INT UNSIGNED NULL,
  schedule_id INT UNSIGNED NULL,
  order_type ENUM('preventive','corrective','breakdown') NOT NULL DEFAULT 'corrective',
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  photo VARCHAR(255) NULL,
  status ENUM('reported','in_garage','waiting_parts','completed','cancelled') NOT NULL DEFAULT 'reported',
  priority ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  vendor_id INT UNSIGNED NULL,
  is_external TINYINT(1) NOT NULL DEFAULT 0,
  odometer INT UNSIGNED NULL,
  labor_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  parts_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  external_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  finance_status ENUM('not_required','pending','approved','rejected') NOT NULL DEFAULT 'not_required',
  opened_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_wo_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  CONSTRAINT fk_wo_reporter FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_wo_mechanic FOREIGN KEY (mechanic_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_wo_schedule FOREIGN KEY (schedule_id) REFERENCES maintenance_schedules(id) ON DELETE SET NULL,
  CONSTRAINT fk_wo_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL,
  INDEX idx_wo_vehicle (vehicle_id),
  INDEX idx_wo_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS work_order_parts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_order_id INT UNSIGNED NOT NULL,
  part_id INT UNSIGNED NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wop_wo FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_wop_part FOREIGN KEY (part_id) REFERENCES spare_parts(id),
  INDEX idx_wop_wo (work_order_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS parts_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_order_id INT UNSIGNED NULL,
  part_id INT UNSIGNED NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  requested_by INT UNSIGNED NULL,
  status ENUM('pending','approved','issued','rejected') NOT NULL DEFAULT 'pending',
  reviewed_by INT UNSIGNED NULL,
  note VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pr_wo FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_pr_part FOREIGN KEY (part_id) REFERENCES spare_parts(id),
  CONSTRAINT fk_pr_req FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_pr_rev FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_pr_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_movements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  part_id INT UNSIGNED NOT NULL,
  movement_type ENUM('in','out') NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  reference_type VARCHAR(40) NULL,
  reference_id INT UNSIGNED NULL,
  note VARCHAR(255) NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sm_part FOREIGN KEY (part_id) REFERENCES spare_parts(id),
  CONSTRAINT fk_sm_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_sm_part (part_id),
  INDEX idx_sm_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  part_id INT UNSIGNED NULL,
  item_name VARCHAR(150) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  estimated_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  requested_by INT UNSIGNED NULL,
  status ENUM('pending','approved','rejected','purchased') NOT NULL DEFAULT 'pending',
  reviewed_by INT UNSIGNED NULL,
  note VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pur_part FOREIGN KEY (part_id) REFERENCES spare_parts(id) ON DELETE SET NULL,
  CONSTRAINT fk_pur_req FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_pur_rev FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_pur_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vendor_quotes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_order_id INT UNSIGNED NOT NULL,
  vendor_id INT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  details VARCHAR(500) NULL,
  is_approved TINYINT(1) NOT NULL DEFAULT 0,
  warranty_start DATE NULL,
  warranty_end DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_vq_wo FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_vq_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id),
  INDEX idx_vq_wo (work_order_id),
  INDEX idx_vq_warranty (warranty_end)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tires (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  serial_number VARCHAR(60) NOT NULL UNIQUE,
  brand VARCHAR(60) NULL,
  size VARCHAR(30) NULL,
  purchase_date DATE NULL,
  cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  vehicle_id INT UNSIGNED NULL,
  position ENUM('front_left','front_right','rear_left','rear_right','spare') NULL,
  mounted_odometer INT UNSIGNED NULL,
  km_traveled INT UNSIGNED NOT NULL DEFAULT 0,
  last_rotation_km INT UNSIGNED NOT NULL DEFAULT 0,
  tread_depth_mm DECIMAL(4,1) NULL,
  status ENUM('in_stock','mounted','worn','disposed') NOT NULL DEFAULT 'in_stock',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tire_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
  INDEX idx_tire_vehicle (vehicle_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tire_history (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tire_id INT UNSIGNED NOT NULL,
  vehicle_id INT UNSIGNED NULL,
  position VARCHAR(20) NULL,
  action ENUM('mount','unmount','rotate') NOT NULL,
  odometer INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_th_tire FOREIGN KEY (tire_id) REFERENCES tires(id) ON DELETE CASCADE,
  CONSTRAINT fk_th_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
  CONSTRAINT fk_th_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_th_tire (tire_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS batteries (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  serial_number VARCHAR(60) NOT NULL UNIQUE,
  brand VARCHAR(60) NULL,
  purchase_date DATE NULL,
  warranty_end DATE NULL,
  vehicle_id INT UNSIGNED NULL,
  installed_date DATE NULL,
  replace_after_months INT UNSIGNED NOT NULL DEFAULT 36,
  cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('in_stock','installed','replaced','disposed') NOT NULL DEFAULT 'in_stock',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bat_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
  INDEX idx_bat_vehicle (vehicle_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS incidents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT UNSIGNED NOT NULL,
  driver_id INT UNSIGNED NULL,
  incident_date DATETIME NOT NULL,
  location VARCHAR(200) NOT NULL,
  police_report_no VARCHAR(60) NULL,
  description TEXT NOT NULL,
  severity ENUM('minor','moderate','severe') NOT NULL DEFAULT 'minor',
  photos JSON NULL,
  reported_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_inc_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  CONSTRAINT fk_inc_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_user FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_inc_vehicle (vehicle_id),
  INDEX idx_inc_date (incident_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS insurance_claims (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  incident_id INT UNSIGNED NOT NULL,
  claim_no VARCHAR(40) NOT NULL UNIQUE,
  claim_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  settled_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  status ENUM('submitted','under_review','approved','settled','rejected') NOT NULL DEFAULT 'submitted',
  notes VARCHAR(500) NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ic_incident FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  CONSTRAINT fk_ic_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_ic_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS claim_history (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  claim_id INT UNSIGNED NOT NULL,
  status VARCHAR(30) NOT NULL,
  note VARCHAR(500) NULL,
  changed_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ch_claim FOREIGN KEY (claim_id) REFERENCES insurance_claims(id) ON DELETE CASCADE,
  CONSTRAINT fk_ch_user FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_ch_claim (claim_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS traffic_fines (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT UNSIGNED NOT NULL,
  driver_id INT UNSIGNED NULL,
  fine_date DATETIME NOT NULL,
  location VARCHAR(200) NULL,
  description VARCHAR(300) NULL,
  amount DECIMAL(12,2) NOT NULL,
  status ENUM('unpaid','paid','disputed') NOT NULL DEFAULT 'unpaid',
  receipt VARCHAR(255) NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tf_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  CONSTRAINT fk_tf_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
  CONSTRAINT fk_tf_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_tf_status (status),
  INDEX idx_tf_vehicle (vehicle_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS department_budgets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  department_id INT UNSIGNED NOT NULL,
  fiscal_year SMALLINT UNSIGNED NOT NULL,
  amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT fk_db_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
  UNIQUE KEY uq_db_dept_year (department_id, fiscal_year)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS expenses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  department_id INT UNSIGNED NULL,
  vehicle_id INT UNSIGNED NULL,
  category ENUM('fuel','maintenance','trip','insurance','per_diem','parts','other') NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  reference_type VARCHAR(40) NULL,
  reference_id INT UNSIGNED NULL,
  description VARCHAR(255) NULL,
  expense_date DATE NOT NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_exp_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
  CONSTRAINT fk_exp_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
  CONSTRAINT fk_exp_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_exp_category (category),
  INDEX idx_exp_date (expense_date),
  INDEX idx_exp_dept (department_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS feedback (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT UNSIGNED NULL,
  shuttle_route_id INT UNSIGNED NULL,
  driver_id INT UNSIGNED NULL,
  rating TINYINT UNSIGNED NOT NULL,
  category ENUM('driving','cleanliness','delay','safety','other') NOT NULL DEFAULT 'other',
  comment VARCHAR(1000) NULL,
  contact VARCHAR(150) NULL,
  status ENUM('new','reviewed','closed') NOT NULL DEFAULT 'new',
  response VARCHAR(1000) NULL,
  responded_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fb_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
  CONSTRAINT fk_fb_route FOREIGN KEY (shuttle_route_id) REFERENCES shuttle_routes(id) ON DELETE SET NULL,
  CONSTRAINT fk_fb_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
  CONSTRAINT fk_fb_user FOREIGN KEY (responded_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_fb_status (status),
  INDEX idx_fb_driver (driver_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS gps_routes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  waypoints JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS gps_positions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT UNSIGNED NOT NULL,
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  speed DECIMAL(5,1) NOT NULL DEFAULT 0,
  heading SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gps_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
  INDEX idx_gps_vehicle_time (vehicle_id, recorded_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS geofences (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  vehicle_id INT UNSIGNED NULL,
  polygon JSON NOT NULL,
  allowed_start TIME NULL,
  allowed_end TIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_geo_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
  CONSTRAINT fk_geo_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS alerts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  alert_type VARCHAR(40) NOT NULL,
  severity ENUM('info','warning','danger') NOT NULL DEFAULT 'warning',
  vehicle_id INT UNSIGNED NULL,
  title VARCHAR(255) NOT NULL,
  message VARCHAR(500) NULL,
  params JSON NULL,
  ref_key VARCHAR(120) NULL,
  is_resolved TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_alert_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
  UNIQUE KEY uq_alert_ref (ref_key),
  INDEX idx_alert_type (alert_type),
  INDEX idx_alert_resolved (is_resolved)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS announcements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  audience ENUM('all','staff','drivers') NOT NULL DEFAULT 'all',
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ann_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contact_messages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  status ENUM('new','read') NOT NULL DEFAULT 'new',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS role_permissions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id INT UNSIGNED NOT NULL,
  module VARCHAR(50) NOT NULL,
  can_view TINYINT(1) NOT NULL DEFAULT 0,
  can_create TINYINT(1) NOT NULL DEFAULT 0,
  can_edit TINYINT(1) NOT NULL DEFAULT 0,
  can_delete TINYINT(1) NOT NULL DEFAULT 0,
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  UNIQUE KEY uq_rp_role_module (role_id, module)
) ENGINE=InnoDB;