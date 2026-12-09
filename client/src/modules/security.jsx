import { ScanLine, ListChecks, History } from 'lucide-react';
import SecurityDashboard from '../pages/security/SecurityDashboard.jsx';
import GateScanner from '../pages/security/GateScanner.jsx';
import GatePasses from '../pages/security/GatePasses.jsx';
import GateHistory from '../pages/security/GateHistory.jsx';

const SCAN = ['system_admin', 'gatekeeper'];
const VIEW = ['system_admin', 'fleet_manager', 'gatekeeper'];

export const dashboards = { gatekeeper: SecurityDashboard };

export const routes = [
  { path: 'gate-scan', roles: SCAN, element: <GateScanner /> },
  { path: 'gate-passes', roles: VIEW, element: <GatePasses /> },
  { path: 'gate-history', roles: VIEW, element: <GateHistory /> },
];

export const menu = [
  { key: 'gatePass', path: '/gate-scan', icon: ScanLine, roles: SCAN, group: 'gate', order: 10 },
  { key: 'entryExit', path: '/gate-passes', icon: ListChecks, roles: VIEW, group: 'gate', order: 20 },
  { key: 'gateHistory', path: '/gate-history', icon: History, roles: VIEW, group: 'gate', order: 30 },
];