import { useEffect } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { HAWASSA } from './mapUtils.js';

export default function TileMap({ center = HAWASSA, zoom = 13, className = 'h-[32rem]', children }) {
  return (
    <MapContainer center={center} zoom={zoom} scrollWheelZoom className={`${className} z-0 w-full rounded-xl`}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {children}
    </MapContainer>
  );
}

// Fits the map to the points whenever `trigger` changes.
export function FitTo({ points, trigger, padding = 40 }) {
  const map = useMap();
  useEffect(() => {
    if (points && points.length) map.fitBounds(points, { padding: [padding, padding], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);
  return null;
}

// Moves the map to target.pos whenever a new target object is passed.
export function FlyTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target?.pos) map.flyTo(target.pos, Math.max(map.getZoom(), 15));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return null;
}