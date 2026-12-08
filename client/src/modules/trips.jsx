import { PlusCircle, ClipboardList, Send, GitMerge, Route } from 'lucide-react';
import TripRequests from '../pages/trips/TripRequests.jsx';
import TripRequestForm from '../pages/trips/TripRequestForm.jsx';
import TripRequestDetails from '../pages/trips/TripRequestDetails.jsx';
import TripDispatch from '../pages/trips/TripDispatch.jsx';
import TripPooling from '../pages/trips/TripPooling.jsx';
import TripsEntry from '../pages/trips/TripsEntry.jsx';
import TripDetails from '../pages/trips/TripDetails.jsx';

const STAFF = ['system_admin', 'fleet_manager'];
const REQUEST_VIEW = ['system_admin', 'fleet_manager', 'department_head', 'driver'];
const HEAD = ['department_head'];

export const routes = [
  { path: 'trip-requests', roles: REQUEST_VIEW, element: <TripRequests /> },
  { path: 'trip-requests/new', roles: HEAD, element: <TripRequestForm /> },
  { path: 'trip-requests/:id', roles: REQUEST_VIEW, element: <TripRequestDetails /> },
  { path: 'trip-requests/:id/edit', roles: ['department_head', 'system_admin'], element: <TripRequestForm /> },
  { path: 'dispatch', roles: STAFF, element: <TripDispatch /> },
  { path: 'pooling', roles: STAFF, element: <TripPooling /> },
  { path: 'trips', roles: [...STAFF, 'driver'], element: <TripsEntry /> },
  { path: 'trips/:id', roles: [...STAFF, 'driver'], element: <TripDetails /> },
];

export const menu = [
  { key: 'requestVehicle', path: '/trip-requests/new', icon: PlusCircle, roles: HEAD, group: 'trips', order: 10 },
  { key: 'myRequests', path: '/trip-requests', icon: ClipboardList, roles: HEAD, group: 'trips', order: 20 },
  { key: 'tripRequests', path: '/trip-requests', icon: ClipboardList, roles: STAFF, group: 'trips', order: 10 },
  { key: 'dispatch', path: '/dispatch', icon: Send, roles: STAFF, group: 'trips', order: 20 },
  { key: 'pooling', path: '/pooling', icon: GitMerge, roles: STAFF, group: 'trips', order: 25 },
  { key: 'trips', path: '/trips', icon: Route, roles: STAFF, group: 'trips', order: 30 },
];