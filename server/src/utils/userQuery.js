export const USER_SELECT = `
  SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.must_change_password,
         u.last_login_at, u.created_at, u.role_id, u.department_id, u.password_hash,
         r.code AS role, r.name AS role_name,
         d.name AS department_name, d.name_am AS department_name_am
  FROM users u
  JOIN roles r ON r.id = u.role_id
  LEFT JOIN departments d ON d.id = u.department_id`;

export const stripHash = ({ password_hash, ...rest }) => rest;