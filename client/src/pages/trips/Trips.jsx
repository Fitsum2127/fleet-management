import ResourcePage from '../../components/ui/ResourcePage.jsx';
import { formatDate, formatTime } from '../../utils/format.js';

export default function Trips() {
  return (
    <ResourcePage
      title="menu.trips"
      subtitle="trip.tripsPage.subtitle"
      endpoint="/trips"
      lookups={['vehicles', 'drivers']}
      detailPath={(r) => `/trips/${r.id}`}
      searchPlaceholder="trip.tripsPage.search"
      columns={[
        { key: 'request_no', header: 'trip.col.request', link: (r) => `/trips/${r.id}`, sub: (r) => r.destination },
        {
          key: 'trip_date',
          header: 'trip.col.dates',
          render: (r) => (
            <div className="whitespace-nowrap">
              <p>{formatDate(r.trip_date)}</p>
              <p className="text-xs text-slate-400">{formatTime(r.departure_time)}</p>
            </div>
          ),
        },
        { key: 'plate_number', header: 'trip.col.vehicle', sub: (r) => `${r.make} ${r.model}` },
        { key: 'driver_name', header: 'trip.driver' },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'distance', header: 'trip.td.distance', type: 'number', digits: 0 },
        { key: 'gate_pass_status', header: 'trip.tripsPage.gate', type: 'status' },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['scheduled', 'in_progress', 'completed', 'cancelled'], prefix: 'status' },
        { key: 'vehicle_id', label: 'trip.vehicle', lookup: 'vehicles' },
        { key: 'driver_id', label: 'trip.driver', lookup: 'drivers' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
    />
  );
}