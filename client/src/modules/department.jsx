import { Wallet } from 'lucide-react';
import DepartmentDashboard from '../pages/department/DepartmentDashboard.jsx';
import DepartmentBudget from '../pages/department/DepartmentBudget.jsx';

const HEAD = ['department_head'];

export const dashboards = { department_head: DepartmentDashboard };

export const routes = [{ path: 'department-budget', roles: HEAD, element: <DepartmentBudget /> }];

export const menu = [
  { key: 'departmentBudget', path: '/department-budget', icon: Wallet, roles: HEAD, group: 'finance', order: 10 },
];