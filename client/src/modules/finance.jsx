import { Fuel, ShieldAlert, Ticket, Droplets, Wrench, ShoppingCart, Banknote, PiggyBank, Receipt } from 'lucide-react';
import FinanceDashboard from '../pages/finance/FinanceDashboard.jsx';
import FuelExpenses from '../pages/finance/FuelExpenses.jsx';
import FuelFlags from '../pages/finance/FuelFlags.jsx';
import FuelVouchers from '../pages/finance/FuelVouchers.jsx';
import FuelQuotas from '../pages/finance/FuelQuotas.jsx';
import RepairExpenses from '../pages/finance/RepairExpenses.jsx';
import PerDiem from '../pages/finance/PerDiem.jsx';
import Budgets from '../pages/finance/Budgets.jsx';
import Expenses from '../pages/finance/Expenses.jsx';

const FIN = ['system_admin', 'finance'];
const MONEY = ['system_admin', 'fleet_manager', 'finance'];
const FLEET = ['system_admin', 'fleet_manager'];

export const dashboards = { finance: FinanceDashboard };

export const routes = [
  { path: 'fuel-expenses', roles: MONEY, element: <FuelExpenses /> },
  { path: 'fuel/flags', roles: FLEET, element: <FuelFlags /> },
  { path: 'vouchers', roles: MONEY, element: <FuelVouchers /> },
  { path: 'quotas', roles: MONEY, element: <FuelQuotas /> },
  { path: 'repair-expenses', roles: FIN, element: <RepairExpenses /> },
  { path: 'per-diem', roles: [...MONEY, 'driver'], element: <PerDiem /> },
  { path: 'budgets', roles: MONEY, element: <Budgets /> },
  { path: 'expenses', roles: MONEY, element: <Expenses /> },
];

export const menu = [
  { key: 'fuelExpenses', path: '/fuel-expenses', icon: Fuel, roles: FIN, group: 'finance', order: 10 },
  { key: 'fuelLogs', path: '/fuel-expenses', icon: Fuel, roles: ['fleet_manager'], group: 'operations', order: 45 },
  { key: 'fuelFlags', path: '/fuel/flags', icon: ShieldAlert, roles: FLEET, group: 'operations', order: 46 },
  { key: 'vouchers', path: '/vouchers', icon: Ticket, roles: MONEY, group: 'finance', order: 20 },
  { key: 'quotas', path: '/quotas', icon: Droplets, roles: MONEY, group: 'finance', order: 25 },
  { key: 'repairExpenses', path: '/repair-expenses', icon: Wrench, roles: FIN, group: 'finance', order: 30 },
  { key: 'partPurchases', path: '/purchase-requests', icon: ShoppingCart, roles: ['finance'], group: 'finance', order: 40 },
  { key: 'perDiem', path: '/per-diem', icon: Banknote, roles: MONEY, group: 'finance', order: 50 },
  { key: 'perDiem', path: '/per-diem', icon: Banknote, roles: ['driver'], group: 'operations', order: 80 },
  { key: 'budgets', path: '/budgets', icon: PiggyBank, roles: MONEY, group: 'finance', order: 60 },
  { key: 'expenses', path: '/expenses', icon: Receipt, roles: MONEY, group: 'finance', order: 70 },
];