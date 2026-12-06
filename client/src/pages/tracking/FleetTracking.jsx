import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Marker, Popup, Polyline, Polygon, CircleMarker, Tooltip } from 'react-leaflet';
import { Radio, Gauge, AlertTriangle, Truck, Play, Pause, History, Layers, Loader2 } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useLookups } from '../../hooks/useLookups.js';
import { formatDateTime, num } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import TileMap, { FitTo, FlyTo } from '../../components/map/TileMap.jsx';
import { vehicleIcon } from '../../components/map/mapUtils.js';

export default function FleetTracking() {
  const { t } = useTranslation();
  const toast = useToast();
  const [query] = useSearchParams();
  const { options } = useLookups(['vehicles']);
  const live = useFetch('/gps/live', { params: { all: 1 }, refreshMs: 5000 });
  const stats = useFetch('/gps/stats', { refreshMs: 15000 });
  const routes = useFetch('/gps/routes');
  const zones = useFetch('/geofences', { params: { limit: 100, is_active: 1 } });

  const fromLink = !!(query.get('trip') || query.get('vehicle'));
  const [mode, setMode] = useState(fromLink ? 'history' : 'live');
  const [layers, setLayers] = useState({ routes: true, zones: true });
  const [focus, setFocus] = useState(null);
  const [hist, setHist] = useState({ vehicle_id: query.get('vehicle') || '', hours: '2', trip_id: query.get('trip') || '' });
  const [track, setTrack] = useState(null);
  const [loadingHist, setLoadingHist] = useState(false);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [fitKey, setFitKey] = useState(0);

  const vehicles = live.data?.data || [];
  const limit = live.data?.speed_limit || 80;
  const s = stats.data;
  const pts = track?.points || [];
  const positions = pts.map((p) => [p.latitude, p.longitude]);

  const loadHistory = async (override) => {
    const h = override || hist;
    if (!h.vehicle_id && !h.trip_id) {
      toast.error(t('track.pickVehicle'));
      return;
    }
    setLoadingHist(true);
    setPlaying(false);
    try {
      const params = h.trip_id
        ? { trip_id: h.trip_id }
        : {
            vehicle_id: h.vehicle_id,
            from: new Date(Date.now() - Number(h.hours) * 3600000).toISOString(),
            to: new Date().toISOString(),
          };
      const { data } = await api.get('/gps/history', { params });
      setTrack(data);
      setIdx(0);
      setFitKey((k) => k + 1);
    } catch (err) {
      setTrack(null);
      toast.error(getErrorMessage(err, t));
    } finally {
      setLoadingHist(false);
    }
  };

  useEffect(() => {
    if (fromLink) loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing || pts.length < 2) return undefined;
    const id = setInterval(() => setIdx((i) => Math.min(i + 1, pts.length - 1)), 250);
    return () => clearInterval(id);
  }, [playing, pts.length]);

  useEffect(() => {
    if (playing && pts.length && idx >= pts.length - 1) setPlaying(false);
  }, [idx, playing, pts.length]);

  const startHistory = (vehicleId) => {
    const next = { vehicle_id: String(vehicleId), hours: '2', trip_id: '' };
    setHist(next);
    setMode('history');
    loadHistory(next);
  };

  const simulate = async (vehicleId) => {
    try {
      await api.post(`/gps/simulate-deviation/${vehicleId}`);
      toast.success(t('track.simulated'));
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    }
  };

  const togglePlay = () => {
    if (!playing && idx >= pts.length - 1) setIdx(0);
    setPlaying((p) => !p);
  };

  const toggleLayer = (key) => setLayers((l) => ({ ...l, [key]: !l[key] }));
  const shownZones = (zones.data?.data || []).filter((z) => z.polygon.length >= 3);
  const fitPoints = mode === 'live' ? vehicles.map((v) => [v.latitude, v.longitude]) : positions;
  const fitTrigger = mode === 'live' ? (vehicles.length > 0 ? 1 : 0) : fitKey;

  return (
    <>
      <PageHeader
        title={t('menu.tracking')}
        subtitle={t('track.subtitle')}
        actions={
          <div className="flex rounded-lg bg-slate-200 p-0.5 dark:bg-slate-700">
            {[
              ['live', Radio],
              ['history', History],
            ].map(([key, Icon]) => (
              <button
                type="button"
                key={key}
                onClick={() => setMode(key)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${
                  mode === key ? 'bg-white shadow dark:bg-slate-900' : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                <Icon className="h-4 w-4" /> {t(`track.mode.${key}`)}
              </button>
            ))}
          </div>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={stats.loading} title={t('track.stat.inUse')} value={s?.vehicles_in_use} icon={Truck} color="blue" />
        <StatCard loading={stats.loading} title={t('track.stat.speeding')} value={s?.speeding_today} icon={Gauge} color="amber" />
        <StatCard loading={stats.loading} title={t('track.stat.alerts')} value={s?.open_alerts} icon={AlertTriangle} color="red" />
        <StatCard loading={stats.loading} title={t('track.stat.limit')} value={s ? `${s.speed_limit} km/h` : '—'} icon={Gauge} color="green" />
      </div>

      <div className="grid gap-6 lg:grid-cols-4">
        <div className="lg:col-span-3">
          <div className="mb-3 flex flex-wrap items-center gap-4 text-sm">
            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <Layers className="h-4 w-4" /> {t('track.layers')}
            </span>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 rounded" checked={layers.routes} onChange={() => toggleLayer('routes')} /> {t('track.routes')}
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 rounded" checked={layers.zones} onChange={() => toggleLayer('zones')} /> {t('track.zones')}
            </label>
          </div>

          <TileMap className="h-[34rem]">
            {layers.routes &&
              (routes.data?.data || []).map((r) => (
                <Polyline key={r.id} positions={r.waypoints} pathOptions={{ color: '#94A3B8', weight: 3, dashArray: '6 6' }}>
                  <Tooltip sticky>{r.name}</Tooltip>
                </Polyline>
              ))}

            {layers.zones &&
              shownZones.map((z) => (
                <Polygon key={z.id} positions={z.polygon} pathOptions={{ color: '#7C3AED', weight: 2, fillOpacity: 0.05 }}>
                  <Tooltip sticky>{z.name}</Tooltip>
                </Polygon>
              ))}

            {mode === 'live' &&
              vehicles.map((v) => (
                <Marker key={v.vehicle_id} position={[v.latitude, v.longitude]} icon={vehicleIcon(v.status, v.heading, v.open_alerts > 0)}>
                  <Popup>
                    <div className="min-w-[190px] text-sm text-slate-800">
                      <p className="text-base font-bold">{v.plate_number}</p>
                      <p className="text-xs text-slate-500">
                        {v.make} {v.model}
                      </p>
                      <p className="mt-1">
                        {t('track.speed')}: <b className={v.speed > limit ? 'text-red-600' : ''}>{num(v.speed, 0)} km/h</b>
                      </p>
                      {v.driver_name && (
                        <p>
                          {t('trip.driver')}: {v.driver_name}
                        </p>
                      )}
                      {v.destination && (
                        <p>
                          {t('trip.f.destination')}: {v.destination}
                        </p>
                      )}
                      <p className="text-xs text-slate-400">{v.stale ? t('track.noSignal') : t('track.ago', { count: v.age_seconds })}</p>
                      <div className="mt-2 flex flex-wrap gap-3">
                        <Link to={`/vehicles/${v.vehicle_id}`} className="text-blue-700 underline">
                          {t('common.details')}
                        </Link>
                        <button type="button" className="text-blue-700 underline" onClick={() => startHistory(v.vehicle_id)}>
                          {t('track.routeHistory')}
                        </button>
                        {v.status === 'in_use' && (
                          <button type="button" className="text-red-600 underline" onClick={() => simulate(v.vehicle_id)}>
                            {t('track.simulate')}
                          </button>
                        )}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}

            {mode === 'history' && positions.length > 1 && <Polyline positions={positions} pathOptions={{ color: '#2563EB', weight: 4 }} />}
            {mode === 'history' && pts.length > 0 && (
              <>
                <CircleMarker center={positions[0]} radius={8} pathOptions={{ color: '#fff', fillColor: '#059669', fillOpacity: 1, weight: 2 }}>
                  <Tooltip>{t('track.start')}</Tooltip>
                </CircleMarker>
                <CircleMarker center={positions[positions.length - 1]} radius={8} pathOptions={{ color: '#fff', fillColor: '#DC2626', fillOpacity: 1, weight: 2 }}>
                  <Tooltip>{t('track.end')}</Tooltip>
                </CircleMarker>
                {pts
                  .map((p, i) => ({ p, i }))
                  .filter(({ p }) => p.speed > limit)
                  .slice(0, 100)
                  .map(({ p, i }) => (
                    <CircleMarker key={i} center={[p.latitude, p.longitude]} radius={4} pathOptions={{ color: '#DC2626', fillColor: '#DC2626', fillOpacity: 0.9 }}>
                      <Tooltip>{`${num(p.speed, 0)} km/h`}</Tooltip>
                    </CircleMarker>
                  ))}
                <Marker position={positions[Math.min(idx, positions.length - 1)]} icon={vehicleIcon('in_use', pts[Math.min(idx, pts.length - 1)].heading)} />
              </>
            )}

            <FlyTo target={focus} />
            <FitTo points={fitPoints} trigger={fitTrigger} />
          </TileMap>

          {mode === 'live' && vehicles.length === 0 && !live.loading && (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('track.noPositions')}</p>
          )}
        </div>

        <div className="space-y-4">
          {mode === 'live' ? (
            <div className="card overflow-hidden">
              <div className="border-b border-slate-200 p-4 font-semibold dark:border-slate-700">
                {t('track.vehicles')} ({vehicles.length})
              </div>
              <ul className="max-h-[32rem] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-700">
                {vehicles.map((v) => (
                  <li key={v.vehicle_id}>
                    <button
                      type="button"
                      onClick={() => setFocus({ pos: [v.latitude, v.longitude], at: Date.now() })}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-700/40"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium">{v.plate_number}</span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{v.driver_name || `${v.make} ${v.model}`}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className={`block text-sm font-semibold ${v.speed > limit ? 'text-red-600' : ''}`}>{num(v.speed, 0)} km/h</span>
                        <StatusBadge status={v.status} />
                      </span>
                    </button>
                  </li>
                ))}
                {vehicles.length === 0 && <li className="p-6 text-center text-sm text-slate-400">{t('track.noPositions')}</li>}
              </ul>
            </div>
          ) : (
            <div className="card space-y-4 p-4">
              <h2 className="font-semibold">{t('track.history.title')}</h2>
              {hist.trip_id ? (
                <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-500/10 dark:text-blue-200">
                  {t('track.history.tripMode')}
                  <button type="button" className="ml-2 underline" onClick={() => setHist({ ...hist, trip_id: '' })}>
                    {t('common.clear')}
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label className="label">{t('trip.vehicle')}</label>
                    <select className="input" value={hist.vehicle_id} onChange={(e) => setHist({ ...hist, vehicle_id: e.target.value })}>
                      <option value="">{t('common.select')}</option>
                      {(options.vehicles || []).map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">{t('track.history.range')}</label>
                    <select className="input" value={hist.hours} onChange={(e) => setHist({ ...hist, hours: e.target.value })}>
                      {['1', '2', '6', '24'].map((h) => (
                        <option key={h} value={h}>
                          {t('track.history.lastHours', { hours: h })}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              <button type="button" className="btn-primary w-full" onClick={() => loadHistory()} disabled={loadingHist}>
                {loadingHist && <Loader2 className="h-4 w-4 animate-spin" />} {t('track.history.load')}
              </button>

              {track && pts.length === 0 && <EmptyState title={t('track.history.empty')} text={t('track.history.emptyHint')} />}

              {track && pts.length > 0 && (
                <>
                  <div className="flex items-center gap-2">
                    <button type="button" className="btn-primary !px-3" onClick={togglePlay}>
                      {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </button>
                    <input
                      type="range"
                      className="flex-1"
                      min={0}
                      max={pts.length - 1}
                      value={Math.min(idx, pts.length - 1)}
                      onChange={(e) => {
                        setPlaying(false);
                        setIdx(Number(e.target.value));
                      }}
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatDateTime(pts[Math.min(idx, pts.length - 1)].recorded_at)} · {num(pts[Math.min(idx, pts.length - 1)].speed, 0)} km/h
                  </p>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    {[
                      ['track.history.points', track.summary.count],
                      ['track.history.distance', `${num(track.summary.distance_km)} km`],
                      ['track.history.maxSpeed', `${num(track.summary.max_speed, 0)} km/h`],
                      ['track.history.avgSpeed', `${num(track.summary.avg_speed, 0)} km/h`],
                      ['track.history.speeding', track.summary.speeding_events],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-xs text-slate-400">{t(label)}</dt>
                        <dd className="font-semibold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}