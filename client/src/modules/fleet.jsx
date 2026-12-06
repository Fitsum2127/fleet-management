import { Truck, UserCheck, FileText, AlertTriangle } from 'lucide-react';
import FleetDashboard from '../pages/fleet/FleetDashboard.jsx';
import Vehicles from '../pages/fleet/Vehicles.jsx';
import VehicleForm from '../pages/fleet/VehicleForm.jsx';
import VehicleDetails from '../pages/fleet/VehicleDetails.jsx';
import Drivers from '../pages/fleet/Drivers.jsx';
import DriverForm from '../pages/fleet/DriverForm.jsx';
import DriverDetails from '../pages/fleet/DriverDetails.jsx';
import VehicleDocuments from '../pages/fleet/VehicleDocuments.jsx';
import Alerts from '../pages/fleet/Alerts.jsx';

const MANAGE = ['system_admin', 'fleet_manager'];
const VEHICLE_VIEW = ['system_admin', 'fleet_manager', 'mechanic', 'finance', 'storekeeper'];
const DRIVER_VIEW = ['system_admin', 'fleet_manager', 'finance'];
const DOC_VIEW = ['system_admin', 'fleet_manager', 'finance', 'mechanic'];

export const dashboards = { fleet_manager: FleetDashboard };

export const routes = [
  { path: 'vehicles', roles: VEHICLE_VIEW, element: <Vehicles /> },
  { path: 'vehicles/new', roles: MANAGE, element: <VehicleForm /> },
  { path: 'vehicles/:id', roles: VEHICLE_VIEW, element: <VehicleDetails /> },
  { path: 'vehicles/:id/edit', roles: MANAGE, element: <VehicleForm /> },
  { path: 'drivers', roles: DRIVER_VIEW, element: <Drivers /> },
  { path: 'drivers/new', roles: MANAGE, element: <DriverForm /> },
  { path: 'drivers/:id', roles: DRIVER_VIEW, element: <DriverDetails /> },
  { path: 'drivers/:id/edit', roles: MANAGE, element: <DriverForm /> },
  { path: 'vehicle-documents', roles: DOC_VIEW, element: <VehicleDocuments /> },
  { path: 'alerts', roles: MANAGE, element: <Alerts /> },
];

export const menu = [
  { key: 'vehicles', path: '/vehicles', icon: Truck, roles: VEHICLE_VIEW, group: 'fleet', order: 10 },
  { key: 'drivers', path: '/drivers', icon: UserCheck, roles: DRIVER_VIEW, group: 'fleet', order: 20 },
  { key: 'vehicleDocuments', path: '/vehicle-documents', icon: FileText, roles: DOC_VIEW, group: 'fleet', order: 30 },
  { key: 'alerts', path: '/alerts', icon: AlertTriangle, roles: MANAGE, group: 'fleet', order: 40 },
];