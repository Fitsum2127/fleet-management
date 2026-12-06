import { ShieldCheck, Building2, Bell, FileSpreadsheet, Megaphone, Mail } from 'lucide-react';
import AdminDashboard from '../pages/admin/AdminDashboard.jsx';
import Roles from '../pages/admin/Roles.jsx';
import Departments from '../pages/admin/Departments.jsx';
import Notifications from '../pages/admin/Notifications.jsx';
import Reports from '../pages/admin/Reports.jsx';
import Announcements from '../pages/admin/Announcements.jsx';
import ContactMessages from '../pages/admin/ContactMessages.jsx';

const ADMIN = ['system_admin'];
const MANAGE = ['system_admin', 'fleet_manager'];
const REPORT_ROLES = ['system_admin', 'fleet_manager', 'finance', 'mechanic', 'storekeeper'];

export const dashboards = { system_admin: AdminDashboard };

export const routes = [
  { path: 'roles', roles: ADMIN, element: <Roles /> },
  { path: 'departments', roles: ADMIN, element: <Departments /> },
  { path: 'notifications', element: <Notifications /> },
  { path: 'announcements', element: <Announcements /> },
  { path: 'reports', roles: REPORT_ROLES, element: <Reports /> },
  { path: 'contact-messages', roles: MANAGE, element: <ContactMessages /> },
];

export const menu = [
  { key: 'notifications', path: '/notifications', icon: Bell, roles: null, group: 'main', order: 2 },
  { key: 'announcements', path: '/announcements', icon: Megaphone, roles: null, group: 'main', order: 3 },
  { key: 'reports', path: '/reports', icon: FileSpreadsheet, roles: ['system_admin', 'fleet_manager', 'mechanic', 'storekeeper'], group: 'main', order: 5 },
  { key: 'financialReports', path: '/reports', icon: FileSpreadsheet, roles: ['finance'], group: 'main', order: 5 },
  { key: 'roles', path: '/roles', icon: ShieldCheck, roles: ADMIN, group: 'admin', order: 20 },
  { key: 'departments', path: '/departments', icon: Building2, roles: ADMIN, group: 'admin', order: 30 },
  { key: 'contactMessages', path: '/contact-messages', icon: Mail, roles: MANAGE, group: 'admin', order: 60 },
];