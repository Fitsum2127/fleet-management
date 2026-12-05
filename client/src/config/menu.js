import { LayoutDashboard, Users, ClipboardList } from 'lucide-react';

// roles: null = every role. Later phases will add more items here.
export const MENU = [
  { key: 'dashboard', path: '/', icon: LayoutDashboard, roles: null },
  { key: 'users', path: '/users', icon: Users, roles: ['system_admin'] },
  { key: 'auditLogs', path: '/audit-logs', icon: ClipboardList, roles: ['system_admin'] },
];