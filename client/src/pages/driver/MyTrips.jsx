import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, ClipboardList } from 'lucide-react';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import { formatDate, formatTime } from '../../utils/format.js';

export default function MyTrips() {
  const navigate = useNavigate();

  return (
    <ResourcePage
      title="menu.myTrips"
      subtitle="mytrips.subtitle"
      endpoint="/trips/my"
      detailPath={(r) => `/trips/${r.id}`}
      searchPlaceholder="trip.tripsPage.search"
      columns={[
        { key: 'request_no', header: 'trip.col.request', link: (r) => `/trips/${r.id}`, sub: (r) => r.destination },
        {
          key: 'trip_date',
          header: 'trip.col.dates',
          render: (r) => (
            <div className="whitespace-nowrap">
              <p>
                {formatDate(r.trip_date)}
                {r.return_date !== r.trip_date && ` → ${formatDate(r.return_date)}`}
              </p>
              <p className="text-xs text-slate-400">{formatTime(r.departure_time)}</p>
            </div>
          ),
        },
        { key: 'plate_number', header: 'trip.col.vehicle', sub: (r) => `${r.make} ${r.model}` },
        { key: 'passenger_count', header: 'trip.col.pax' },
        { key: 'status', header: 'common.status', type: 'status' },
        { key: 'pre_trip_done', header: 'mytrips.pre', type: 'bool' },
        { key: 'post_trip_done', header: 'mytrips.post', type: 'bool' },
        { key: 'gate_pass_status', header: 'trip.tripsPage.gate', type: 'status' },
      ]}
      filters={[
        { key: 'status', label: 'common.status', options: ['scheduled', 'in_progress', 'completed', 'cancelled'], prefix: 'status' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
      rowActions={[
        {
          key: 'pre',
          label: 'menu.preTrip',
          icon: ClipboardCheck,
          variant: 'primary',
          show: (r) => r.status === 'scheduled' && !r.pre_trip_done,
          onClick: (r) => navigate(`/inspections/new?type=pre_trip&trip=${r.id}`),
        },
        {
          key: 'post',
          label: 'menu.postTrip',
          icon: ClipboardList,
          variant: 'secondary',
          show: (r) => ['in_progress', 'completed'].includes(r.status) && !r.post_trip_done,
          onClick: (r) => navigate(`/inspections/new?type=post_trip&trip=${r.id}`),
        },
      ]}
    />
  );
}