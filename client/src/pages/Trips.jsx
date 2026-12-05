import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import Badge from '../components/Badge';

const EMPTY = { destination: '', purpose: '', travel_date: '', travel_time: '', passengers: 1, is_emergency: false };

export default function Trips() {
  const { user } = useAuth();
  const [trips, setTrips] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [pick, setPick] = useState({});
  const [odo, setOdo] = useState({});
  const [qr, setQr] = useState(null);
  const [msg, setMsg] = useState('');

  const isManager = ['admin', 'fleet_manager'].includes(user.role);
  const isHead = ['admin', 'dept_head'].includes(user.role);
  const canRequest = ['admin', 'staff', 'dept_head'].includes(user.role);

  const refresh = () => {
    api.get('/trips').then((r) => setTrips(r.data));
    if (isManager) {
      api.get('/vehicles').then((r) => setVehicles(r.data.filter((v) => v.status === 'available')));
      api.get('/drivers').then((r) => setDrivers(r.data.filter((d) => !d.on_leave)));
    }
  };
  useEffect(refresh, []);

  const act = async (fn) => {
    setMsg('');
    try { await fn(); refresh(); } catch (e) { setMsg(e.response?.data?.message || 'Error'); }
  };

  const submit = (e) => {
    e.preventDefault();
    act(async () => { await api.post('/trips', form); setForm(EMPTY); });
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="eyebrow">Hawassa University</div>
        <h1 className="h-title mt-2 text-3xl">Trip Requests</h1>
      </div>

      {canRequest && (
        <form onSubmit={submit} className="card grid gap-4 border-t-4 border-t-accent p-4 sm:grid-cols-2 lg:grid-cols-3">
          <input className="input" placeholder="Destination" required value={form.destination}
            onChange={(e) => setForm({ ...form, destination: e.target.value })} />
          <input className="input" placeholder="Purpose" value={form.purpose}
            onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
          <input className="input" type="number" min="1" placeholder="Passengers" value={form.passengers}
            onChange={(e) => setForm({ ...form, passengers: e.target.value })} />
          <input className="input" type="date" required value={form.travel_date}
            onChange={(e) => setForm({ ...form, travel_date: e.target.value })} />
          <input className="input" type="time" value={form.travel_time}
            onChange={(e) => setForm({ ...form, travel_time: e.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.is_emergency}
              onChange={(e) => setForm({ ...form, is_emergency: e.target.checked })} />
            Emergency / medical (skips department approval)
          </label>
          <button className="btn-primary sm:col-span-2 lg:col-span-3">Submit request</button>
        </form>
      )}

      {msg && <p className="rounded-sm bg-red-100 px-3 py-2 text-sm text-red-700">{msg}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {trips.map((t) => (
          <div key={t.id} className={`card border-l-4 p-4 ${t.is_emergency ? 'border-l-red-600' : 'border-l-accent'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-navy dark:text-white">
                #{t.id} → {t.destination}
                {t.is_emergency ? <span className="ml-2 rounded-sm bg-red-600 px-2 py-0.5 text-xs text-white">EMERGENCY</span> : null}
              </h3>
              <Badge value={t.status} />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {t.requester} ({t.department}) · {t.travel_date} {t.travel_time?.slice(0, 5)} · {t.passengers} pax
            </p>
            {t.purpose && <p className="mt-1 text-sm">{t.purpose}</p>}
            {t.plate_number && (
              <p className="mt-1 text-sm">Vehicle: <b>{t.plate_number}</b> · Driver: <b>{t.driver_name}</b></p>
            )}
            {t.start_odometer != null && (
              <p className="text-sm text-slate-500">Odometer: {t.start_odometer} → {t.end_odometer ?? '...'}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isHead && t.status === 'pending_head' && (
                <>
                  <button className="btn-primary btn-xs" onClick={() => act(() => api.put(`/trips/${t.id}/head-approve`))}>Approve</button>
                  <button className="btn-danger btn-xs" onClick={() => act(() => api.put(`/trips/${t.id}/reject`))}>Reject</button>
                </>
              )}

              {isManager && t.status === 'pending_manager' && (
                <>
                  <select className="input !w-auto" value={pick[t.id]?.vehicle_id || ''}
                    onChange={(e) => setPick({ ...pick, [t.id]: { ...pick[t.id], vehicle_id: e.target.value } })}>
                    <option value="">Vehicle</option>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate_number} ({v.seats} seats)</option>)}
                  </select>
                  <select className="input !w-auto" value={pick[t.id]?.driver_id || ''}
                    onChange={(e) => setPick({ ...pick, [t.id]: { ...pick[t.id], driver_id: e.target.value } })}>
                    <option value="">Driver</option>
                    {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                  <button className="btn-primary btn-xs" onClick={() => act(() => api.put(`/trips/${t.id}/approve`, pick[t.id] || {}))}>Approve</button>
                  <button className="btn-danger btn-xs" onClick={() => act(() => api.put(`/trips/${t.id}/reject`))}>Reject</button>
                </>
              )}

              {t.status === 'approved' && t.gate_token && (
                <button className="btn-navy btn-xs" onClick={() => setQr(t)}>Show gate pass QR</button>
              )}

              {user.role === 'driver' && t.status === 'approved' && (
                <>
                  <input className="input !w-32" type="number" placeholder="Start km" value={odo[t.id] || ''}
                    onChange={(e) => setOdo({ ...odo, [t.id]: e.target.value })} />
                  <button className="btn-primary btn-xs" onClick={() => act(() => api.put(`/trips/${t.id}/start`, { start_odometer: odo[t.id] }))}>Start trip</button>
                </>
              )}

              {user.role === 'driver' && t.status === 'in_progress' && (
                <>
                  <input className="input !w-32" type="number" placeholder="End km" value={odo[t.id] || ''}
                    onChange={(e) => setOdo({ ...odo, [t.id]: e.target.value })} />
                  <button className="btn-primary btn-xs" onClick={() => act(() => api.put(`/trips/${t.id}/end`, { end_odometer: odo[t.id] }))}>End trip</button>
                </>
              )}
            </div>
          </div>
        ))}
        {trips.length === 0 && <p className="text-slate-400">No trips yet.</p>}
      </div>

      {qr && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={() => setQr(null)}>
          <div className="rounded-sm bg-white p-6 text-center text-slate-800" onClick={(e) => e.stopPropagation()}>
            <div className="eyebrow justify-center">Gate Pass</div>
            <h3 className="h-title mb-3 mt-1 text-lg">Trip #{qr.id}</h3>
            <QRCodeSVG value={qr.gate_token} size={220} />
            <p className="mt-3 max-w-[220px] break-all font-mono text-xs">{qr.gate_token}</p>
            <p className="mt-1 text-sm text-slate-500">{qr.plate_number} → {qr.destination}</p>
            <button className="btn-navy mt-4" onClick={() => setQr(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}