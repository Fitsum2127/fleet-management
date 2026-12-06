import L from 'leaflet';

export const HAWASSA = [7.054, 38.501];

const COLORS = {
  available: '#059669',
  in_use: '#3B82F6',
  under_maintenance: '#D97706',
  out_of_service: '#DC2626',
};

const cache = new Map();

export function vehicleIcon(status, heading = 0, alert = false) {
  const color = alert ? '#DC2626' : COLORS[status] || '#64748B';
  const rot = Math.round((Number(heading) || 0) / 10) * 10;
  const key = `${color}|${rot}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      L.divIcon({
        className: 'veh-marker',
        html: `<div style="width:30px;height:30px;transform:rotate(${rot}deg);filter:drop-shadow(0 1px 3px rgba(0,0,0,.55))"><svg viewBox="0 0 24 24" width="30" height="30"><circle cx="12" cy="12" r="11" fill="${color}" stroke="#fff" stroke-width="2"/><path d="M12 4.5l5 11-5-2.4-5 2.4z" fill="#fff"/></svg></div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -15],
      })
    );
  }
  return cache.get(key);
}