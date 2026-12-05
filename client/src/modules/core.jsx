import { LayoutDashboard, Users as UsersIcon, ClipboardList } from 'lucide-react';
import UsersPage from '../pages/Users.jsx';
import AuditLogs from '../pages/AuditLogs.jsx';
import Profile from '../pages/Profile.jsx';
import ChangePassword from '../pages/ChangePassword.jsx';

export const routes = [
  { path: 'users', roles: ['system_admin'], element: <UsersPage /> },
  { path: 'audit-logs', roles: ['system_admin'], element: <AuditLogs /> },
  { path: 'profile', element: <Profile /> },
  { path: 'change-password', element: <ChangePassword /> },
];

export const menu = [
  { key: 'dashboard', path: '/dashboard', icon: LayoutDashboard, roles: null, group: 'main', order: 0 },
  { key: 'users', path: '/users', icon: UsersIcon, roles: ['system_admin'], group: 'admin', order: 10 },
  { key: 'auditLogs', path: '/audit-logs', icon: ClipboardList, roles: ['system_admin'], group: 'admin', order: 90 },
];