import { notifyRole, notifyUser } from '../utils/notify.js';

export async function checkBudget(conn, departmentId) {
  if (!departmentId) return;
  const year = new Date().getFullYear();

  const [[budget]] = await conn.query(
    'SELECT amount FROM department_budgets WHERE department_id = ? AND fiscal_year = ?',
    [departmentId, year]
  );
  if (!budget || Number(budget.amount) <= 0) return;

  const [[spent]] = await conn.query(
    'SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE department_id = ? AND YEAR(expense_date) = ?',
    [departmentId, year]
  );
  const percent = (Number(spent.total) / Number(budget.amount)) * 100;
  const [[dept]] = await conn.query('SELECT name, head_user_id FROM departments WHERE id = ?', [departmentId]);

  for (const level of [100, 80]) {
    if (percent < level) continue;
    const severity = level >= 100 ? 'danger' : 'warning';
    const params = { department: dept?.name, percent: level };

    const [r] = await conn.query(
      `INSERT IGNORE INTO alerts (alert_type, severity, title, message, params, ref_key)
       VALUES ('budget', ?, 'notif.budgetThreshold', 'notif.budgetThresholdMsg', ?, ?)`,
      [severity, JSON.stringify(params), `budget-${departmentId}-${year}-${level}`]
    );
    if (!r.affectedRows) continue;

    const payload = {
      title: 'notif.budgetThreshold',
      message: 'notif.budgetThresholdMsg',
      type: severity,
      link: '/budgets',
      params,
    };
    await notifyRole('fleet_manager', payload, conn);
    await notifyRole('finance', payload, conn);
    if (dept?.head_user_id) await notifyUser(dept.head_user_id, payload, conn);
  }
}