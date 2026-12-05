import { useTranslation } from 'react-i18next';
import api from '../api';
import ResourcePage from '../components/ResourcePage';

export function Vehicles() {
  const { t } = useTranslation();
  return (
    <ResourcePage
      title={t('vehicles')}
      endpoint="/vehicles"
      writeRoles={['fleet_manager']}
      deleteRoles={['fleet_manager']}
      columns={[
        { key: 'plate_number', label: 'Plate' },
        { key: 'model', label: 'Model' },
        { key: 'seats', label: 'Seats' },
        { key: 'fuel_type', label: 'Fuel' },
        { key: 'odometer', label: 'Odometer (km)' },
        { key: 'insurance_expiry', label: 'Insurance expiry' },
        { key: 'inspection_expiry', label: 'Inspection expiry' },
        { key: 'status', label: 'Status' },
      ]}
      fields={[
        { name: 'plate_number', label: 'Plate number', required: true },
        { name: 'model', label: 'Model' },
        { name: 'chassis_number', label: 'Chassis number' },
        { name: 'seats', label: 'Seating capacity', type: 'number' },
        { name: 'tank_capacity', label: 'Tank capacity (liters)', type: 'number' },
        { name: 'fuel_type', label: 'Fuel type', options: ['diesel', 'petrol'] },
        { name: 'purchase_date', label: 'Purchase date', type: 'date' },
        { name: 'odometer', label: 'Current odometer (km)', type: 'number' },
        { name: 'insurance_expiry', label: 'Insurance expiry', type: 'date' },
        { name: 'inspection_expiry', label: 'Annual inspection (Bolo) expiry', type: 'date' },
        { name: 'status', label: 'Status', options: ['available', 'in_use', 'maintenance', 'out_of_service'] },
      ]}
    />
  );
}

export function Drivers() {
  const { t } = useTranslation();
  return (
    <ResourcePage
      title={t('drivers')}
      endpoint="/drivers"
      writeRoles={['fleet_manager']}
      deleteRoles={['fleet_manager']}
      columns={[
        { key: 'name', label: 'Name' },
        { key: 'phone', label: 'Phone' },
        { key: 'license_category', label: 'License category' },
        { key: 'license_expiry', label: 'License expiry' },
        { key: 'rating', label: 'Rating' },
        { key: 'on_leave', label: 'On leave', render: (r) => (r.on_leave ? 'Yes' : 'No') },
      ]}
      fields={[
        { name: 'name', label: 'Full name', required: true },
        { name: 'phone', label: 'Phone' },
        { name: 'license_category', label: 'License category' },
        { name: 'license_expiry', label: 'License expiry', type: 'date' },
        { name: 'rating', label: 'Rating (0-5)', type: 'number' },
        { name: 'on_leave', label: 'On leave? (0 = no, 1 = yes)', options: ['0', '1'] },
        { name: 'user_id', label: 'Linked login account', lookup: '/users', lookupLabel: 'email' },
      ]}
    />
  );
}

export function Fuel() {
  const { t } = useTranslation();
  return (
    <ResourcePage
      title={t('fuel')}
      endpoint="/fuel"
      writeRoles={['fleet_manager', 'driver']}
      deleteRoles={['fleet_manager']}
      columns={[
        { key: 'plate_number', label: 'Vehicle' },
        { key: 'liters', label: 'Liters' },
        { key: 'cost', label: 'Cost (ETB)' },
        { key: 'station', label: 'Station' },
        { key: 'odometer', label: 'Odometer' },
        { key: 'km_per_l', label: 'Km/L' },
        { key: 'flag', label: 'Alert' },
        { key: 'created_at', label: 'Date' },
      ]}
      fields={[
        { name: 'vehicle_id', label: 'Vehicle', lookup: '/vehicles', lookupLabel: 'plate_number', required: true },
        { name: 'liters', label: 'Liters', type: 'number', required: true },
        { name: 'cost', label: 'Cost (ETB)', type: 'number', required: true },
        { name: 'station', label: 'Fueling station' },
        { name: 'odometer', label: 'Odometer now (km)', type: 'number', required: true },
      ]}
    />
  );
}

export function Maintenance() {
  const { t } = useTranslation();
  return (
    <ResourcePage
      title={t('maintenance')}
      endpoint="/maintenance"
      writeRoles={['fleet_manager', 'mechanic', 'driver']}
      deleteRoles={['fleet_manager']}
      columns={[
        { key: 'plate_number', label: 'Vehicle' },
        { key: 'type', label: 'Type' },
        { key: 'description', label: 'Description' },
        { key: 'cost', label: 'Cost (ETB)' },
        { key: 'status', label: 'Status' },
        { key: 'created_at', label: 'Date' },
      ]}
      fields={[
        { name: 'vehicle_id', label: 'Vehicle', lookup: '/vehicles', lookupLabel: 'plate_number', required: true },
        { name: 'type', label: 'Type', options: ['preventive', 'breakdown'] },
        { name: 'description', label: 'Description' },
        { name: 'cost', label: 'Cost (ETB)', type: 'number' },
      ]}
      rowActions={[
        {
          label: 'Mark done',
          roles: ['fleet_manager', 'mechanic'],
          show: (r) => r.status === 'open',
          onClick: async (r, reload) => { await api.put(`/maintenance/${r.id}/done`); reload(); },
        },
      ]}
    />
  );
}

export function Users() {
  const { t } = useTranslation();
  return (
    <ResourcePage
      title={t('users')}
      endpoint="/users"
      writeRoles={['admin']}
      deleteRoles={['admin']}
      columns={[
        { key: 'name', label: 'Name' },
        { key: 'email', label: 'Email' },
        { key: 'role', label: 'Role' },
        { key: 'department', label: 'Department' },
        { key: 'created_at', label: 'Created' },
      ]}
      fields={[
        { name: 'name', label: 'Full name', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'password', label: 'Password', type: 'password', required: true },
        { name: 'role', label: 'Role', options: ['admin', 'fleet_manager', 'dept_head', 'staff', 'driver', 'mechanic', 'security', 'finance', 'storekeeper'] },
        { name: 'department', label: 'Department' },
      ]}
    />
  );
}

export function Audit() {
  const { t } = useTranslation();
  return (
    <ResourcePage
      title={t('audit')}
      endpoint="/audit"
      readOnly
      columns={[
        { key: 'id', label: '#' },
        { key: 'name', label: 'User' },
        { key: 'action', label: 'Action' },
        { key: 'details', label: 'Details' },
        { key: 'created_at', label: 'When' },
      ]}
    />
  );
}