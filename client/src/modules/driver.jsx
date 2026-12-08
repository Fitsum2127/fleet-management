import {
  ClipboardCheck, ClipboardList, ListChecks, Gauge, Fuel, Wrench, CalendarDays, AlertTriangle,
  ShieldCheck, UserCircle2, Route,
} from 'lucide-react';
import DriverDashboard from '../pages/driver/DriverDashboard.jsx';
import InspectionForm from '../pages/driver/InspectionForm.jsx';
import Inspections from '../pages/driver/Inspections.jsx';
import InspectionDetails from '../pages/driver/InspectionDetails.jsx';
import OdometerLogs from '../pages/driver/OdometerLogs.jsx';
import FuelLogs from '../pages/driver/FuelLogs.jsx';
import Breakdown from '../pages/driver/Breakdown.jsx';
import ReportIncident from '../pages/driver/ReportIncident.jsx';
import Leaves from '../pages/driver/Leaves.jsx';
import MyScore from '../pages/driver/MyScore.jsx';
import DriverProfile from '../pages/driver/DriverProfile.jsx';

const DRIVER = ['driver'];
const INSPECT = ['driver', 'system_admin', 'fleet_manager', 'mechanic'];
const LEAVE = ['driver', 'system_admin', 'fleet_manager'];

export const dashboards = { driver: DriverDashboard };

export const routes = [
  { path: 'pre-trip', roles: DRIVER, element: <InspectionForm type="pre_trip" /> },
  { path: 'post-trip', roles: DRIVER, element: <InspectionForm type="post_trip" /> },
  { path: 'inspections', roles: INSPECT, element: <Inspections /> },
  { path: 'inspections/new', roles: DRIVER, element: <InspectionForm /> },
  { path: 'inspections/:id', roles: INSPECT, element: <InspectionDetails /> },
  { path: 'odometer-logs', roles: DRIVER, element: <OdometerLogs /> },
  { path: 'fuel-logs', roles: DRIVER, element: <FuelLogs /> },
  { path: 'breakdown', roles: DRIVER, element: <Breakdown /> },
  { path: 'report-incident', roles: DRIVER, element: <ReportIncident /> },
  { path: 'leaves', roles: LEAVE, element: <Leaves /> },
  { path: 'my-score', roles: DRIVER, element: <MyScore /> },
  { path: 'driver-profile', roles: DRIVER, element: <DriverProfile /> },
];

export const menu = [
  { key: 'driverProfile', path: '/driver-profile', icon: UserCircle2, roles: DRIVER, group: 'main', order: 8 },
  { key: 'myTrips', path: '/trips', icon: Route, roles: DRIVER, group: 'trips', order: 10 },
  { key: 'preTrip', path: '/pre-trip', icon: ClipboardCheck, roles: DRIVER, group: 'operations', order: 10 },
  { key: 'postTrip', path: '/post-trip', icon: ClipboardList, roles: DRIVER, group: 'operations', order: 20 },
  { key: 'inspections', path: '/inspections', icon: ListChecks, roles: INSPECT, group: 'operations', order: 30 },
  { key: 'odometerLogs', path: '/odometer-logs', icon: Gauge, roles: DRIVER, group: 'operations', order: 40 },
  { key: 'fuelLogs', path: '/fuel-logs', icon: Fuel, roles: DRIVER, group: 'operations', order: 50 },
  { key: 'breakdown', path: '/breakdown', icon: Wrench, roles: DRIVER, group: 'operations', order: 60 },
  { key: 'leaves', path: '/leaves', icon: CalendarDays, roles: LEAVE, group: 'operations', order: 70 },
  { key: 'reportIncident', path: '/report-incident', icon: AlertTriangle, roles: DRIVER, group: 'safety', order: 10 },
  { key: 'myScore', path: '/my-score', icon: ShieldCheck, roles: DRIVER, group: 'safety', order: 20 },
];