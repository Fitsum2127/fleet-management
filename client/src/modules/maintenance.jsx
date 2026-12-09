import { Wrench, CalendarClock, History, Store, ShieldCheck } from 'lucide-react';
import MechanicDashboard from '../pages/mechanic/MechanicDashboard.jsx';
import Maintenance from '../pages/mechanic/Maintenance.jsx';
import MaintenanceForm from '../pages/mechanic/MaintenanceForm.jsx';
import MaintenanceDetails from '../pages/mechanic/MaintenanceDetails.jsx';
import RepairHistory from '../pages/mechanic/RepairHistory.jsx';
import MaintenanceSchedules from '../pages/mechanic/MaintenanceSchedules.jsx';
import Vendors from '../pages/mechanic/Vendors.jsx';
import VendorDetails from '../pages/mechanic/VendorDetails.jsx';
import Warranties from '../pages/mechanic/Warranties.jsx';
import Tires from '../pages/mechanic/Tires.jsx';
import TireDetails from '../pages/mechanic/TireDetails.jsx';
import Batteries from '../pages/mechanic/Batteries.jsx';
import { CircleDot, BatteryCharging } from 'lucide-react';

const MECH = ['system_admin', 'fleet_manager', 'mechanic'];
const VIEW = ['system_admin', 'fleet_manager', 'mechanic', 'finance'];
const LIFECYCLE = ['system_admin', 'fleet_manager', 'mechanic', 'storekeeper'];

export const dashboards = { mechanic: MechanicDashboard };

export const routes = [
  { path: 'maintenance', roles: VIEW, element: <Maintenance /> },
  { path: 'maintenance/new', roles: MECH, element: <MaintenanceForm /> },
  { path: 'maintenance/:id', roles: VIEW, element: <MaintenanceDetails /> },
  { path: 'maintenance-schedules', roles: VIEW, element: <MaintenanceSchedules /> },
  { path: 'repair-history', roles: VIEW, element: <RepairHistory /> },
  { path: 'vendors', roles: VIEW, element: <Vendors /> },
  { path: 'vendors/:id', roles: VIEW, element: <VendorDetails /> },
  { path: 'warranties', roles: VIEW, element: <Warranties /> },
  { path: 'tires', roles: LIFECYCLE, element: <Tires /> },
  { path: 'tires/:id', roles: LIFECYCLE, element: <TireDetails /> },
  { path: 'batteries', roles: LIFECYCLE, element: <Batteries /> },
];

export const menu = [
  { key: 'maintenance', path: '/maintenance', icon: Wrench, roles: MECH, group: 'maintenance', order: 10 },
  { key: 'maintenanceSchedules', path: '/maintenance-schedules', icon: CalendarClock, roles: MECH, group: 'maintenance', order: 20 },
  { key: 'repairHistory', path: '/repair-history', icon: History, roles: MECH, group: 'maintenance', order: 30 },
  { key: 'vendors', path: '/vendors', icon: Store, roles: MECH, group: 'maintenance', order: 40 },
  { key: 'warranties', path: '/warranties', icon: ShieldCheck, roles: MECH, group: 'maintenance', order: 50 },
  { key: 'tires', path: '/tires', icon: CircleDot, roles: LIFECYCLE, group: 'inventory', order: 70 },
  { key: 'batteries', path: '/batteries', icon: BatteryCharging, roles: LIFECYCLE, group: 'inventory', order: 80 },
];