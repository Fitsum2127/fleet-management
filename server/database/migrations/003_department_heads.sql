SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'departments' AND COLUMN_NAME = 'head_user_id');
SET @sql := IF(@col = 0, 'ALTER TABLE departments ADD COLUMN head_user_id INT UNSIGNED NULL', 'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @fk := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'departments' AND CONSTRAINT_NAME = 'fk_dept_head');
SET @sql := IF(@fk = 0, 'ALTER TABLE departments ADD CONSTRAINT fk_dept_head FOREIGN KEY (head_user_id) REFERENCES users(id) ON DELETE SET NULL', 'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

UPDATE departments
SET head_user_id = (SELECT id FROM users WHERE email = 'depthead@hawassa.edu.et' LIMIT 1)
WHERE code = 'IOT' AND head_user_id IS NULL;

INSERT INTO drivers (user_id, employee_id, license_number, license_grade, license_expiry, hire_date)
SELECT u.id, 'HU-DRV-001', 'ET-LIC-100001', 'Grade 4', DATE_ADD(CURDATE(), INTERVAL 2 YEAR), '2020-01-15'
FROM users u
WHERE u.email = 'driver@hawassa.edu.et'
  AND NOT EXISTS (SELECT 1 FROM drivers d WHERE d.user_id = u.id);