import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Circle, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const CENTER = [7.0621, 38.4763]; // Hawassa
const RADIUS = 8000; // geo-fence radius in meters

function distance(a, b) {
  const dx = (a[0] - b[0]) * 111000;
  const dy = (a[1] - b[1]) * 111000 * Math.cos((a[0] * Math.PI) / 180);
  return Math.sqrt(dx * dx + dy * dy);
}

export default function FleetMap({ vehicles }) {
  const [pos, setPos] = useState({});

  // give every vehicle a starting position
  useEffect(() => {
    setPos((p) => {
      const n = { ...p };
      vehicles.forEach((v) => {
        if (!n[v.id]) n[v.id] = [CENTER[0] + (Math.random() - 0.5) * 0.08, CENTER[1] + (Math.random() - 0.5) * 0.08];
      });
      return n;
    });
  }, [vehicles]);

  // simulate movement every 2 seconds (only vehicles that are "in_use")
  useEffect(() => {
    const id = setInterval(() => {
      setPos((p) => {
        const n = { ...p };
        vehicles.filter((v) => v.status === 'in_use').forEach((v) => {
          if (n[v.id]) n[v.id] = [n[v.id][0] + (Math.random() - 0.5) * 0.008, n[v.id][1] + (Math.random() - 0.5) * 0.008];
        });
        return n;
      });
    }, 2000);
    return () => clearInterval(id);
  }, [vehicles]);

  const outside = vehicles.filter((v) => pos[v.id] && distance(pos[v.id], CENTER) > RADIUS);

  return (
    <div>
      {outside.length > 0 && (
        <div className="mb-2 rounded-lg bg-red-100 px-3 py-2 text-sm text-red-700">
          Geo-fence alert: {outside.map((v) => v.plate_number).join(', ')} left the permitted Hawassa zone!
        </div>
      )}
      <div className="h-80 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
        <MapContainer center={CENTER} zoom={12} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
          />
          <Circle center={CENTER} radius={RADIUS} pathOptions={{ color: '#059669', fillOpacity: 0.05 }} />
          {vehicles.map((v) =>
            pos[v.id] ? (
              <CircleMarker key={v.id} center={pos[v.id]} radius={8}
                pathOptions={{ color: outside.includes(v) ? '#dc2626' : v.status === 'in_use' ? '#1E3A8A' : '#64748B' }}>
                <Tooltip>{v.plate_number} ({v.status})</Tooltip>
              </CircleMarker>
            ) : null
          )}
        </MapContainer>
      </div>
    </div>
  );
}