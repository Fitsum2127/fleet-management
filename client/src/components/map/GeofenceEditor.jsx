import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Polygon, Polyline, CircleMarker, useMapEvents } from 'react-leaflet';
import { Undo2, Trash2, Loader2 } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import FormField from '../ui/FormField.jsx';
import TileMap, { FitTo } from './TileMap.jsx';

function ClickPoints({ onAdd }) {
  useMapEvents({
    click: (e) => onAdd([Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))]),
  });
  return null;
}

export default function GeofenceEditor({ row, vehicles, onCancel, onSaved }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [name, setName] = useState(row?.name || '');
  const [vehicleId, setVehicleId] = useState(row?.vehicle_id ? String(row.vehicle_id) : '');
  const [start, setStart] = useState(row?.allowed_start || '');
  const [end, setEnd] = useState(row?.allowed_end || '');
  const [active, setActive] = useState(row ? !!row.is_active : true);
  const [points, setPoints] = useState(row?.polygon || []);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const validate = () => {
    const e = {};
    if (!name.trim()) e.name = t('validation.required');
    if (points.length > 0 && points.length < 3) e.area = t('geo.needThree');
    if (points.length === 0 && !start) e.area = t('geo.needArea');
    if (!!start !== !!end) e.hours = t('geo.needBoth');
    return e;
  };

  const save = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        vehicle_id: vehicleId ? Number(vehicleId) : null,
        polygon: points,
        allowed_start: start || null,
        allowed_end: end || null,
        is_active: active,
      };
      if (row) await api.put(`/geofences/${row.id}`, payload);
      else await api.post('/geofences', payload);
      toast.success(t('geo.saved'));
      onSaved();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t('geo.name')} error={errors.name} required>
          <input className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label={t('geo.vehicle')} hint={t('geo.vehicleHint')}>
          <select className="input" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
            <option value="">{t('geo.allVehicles')}</option>
            {vehicles.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={t('geo.start')} error={errors.hours}>
          <input type="time" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </FormField>
        <FormField label={t('geo.end')} hint={t('geo.hoursHint')}>
          <input type="time" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
        </FormField>
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('geo.instruction', { count: points.length })}</p>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary !py-1.5" disabled={!points.length} onClick={() => setPoints((p) => p.slice(0, -1))}>
              <Undo2 className="h-4 w-4" /> {t('geo.undo')}
            </button>
            <button type="button" className="btn-secondary !py-1.5" disabled={!points.length} onClick={() => setPoints([])}>
              <Trash2 className="h-4 w-4" /> {t('geo.clear')}
            </button>
          </div>
        </div>
        <TileMap className="h-80">
          <ClickPoints onAdd={(p) => setPoints((list) => [...list, p])} />
          {points.length >= 3 && <Polygon positions={points} pathOptions={{ color: '#7C3AED', weight: 3, fillOpacity: 0.15 }} />}
          {points.length === 2 && <Polyline positions={points} pathOptions={{ color: '#7C3AED', weight: 3 }} />}
          {points.map((p, i) => (
            <CircleMarker key={`${p[0]}-${p[1]}-${i}`} center={p} radius={6} pathOptions={{ color: '#7C3AED', fillColor: '#fff', fillOpacity: 1 }} />
          ))}
          <FitTo points={row?.polygon || []} trigger={0} />
        </TileMap>
        {errors.area && <p className="mt-1 text-xs text-red-600">{errors.area}</p>}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={active} onChange={(e) => setActive(e.target.checked)} />
        {t('geo.active')}
      </label>

      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>
          {t('common.cancel')}
        </button>
        <button type="button" className="btn-primary" onClick={save} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t('common.save')}
        </button>
      </div>
    </div>
  );
}