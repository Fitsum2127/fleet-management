import { MapPin, Hexagon } from 'lucide-react';
import FleetTracking from '../pages/tracking/FleetTracking.jsx';
import Geofences from '../pages/tracking/Geofences.jsx';

const STAFF = ['system_admin', 'fleet_manager'];

export const routes = [
  { path: 'tracking', roles: STAFF, element: <FleetTracking /> },
  { path: 'geofences', roles: STAFF, element: <Geofences /> },
];

export const menu = [
  { key: 'tracking', path: '/tracking', icon: MapPin, roles: STAFF, group: 'tracking', order: 10 },
  { key: 'geofences', path: '/geofences', icon: Hexagon, roles: STAFF, group: 'tracking', order: 20 },
];