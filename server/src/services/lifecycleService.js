export const ROTATION_INTERVAL_KM = 10000;
export const REPLACE_KM = Number(process.env.TIRE_REPLACE_KM) || 40000;
export const MIN_TREAD_MM = 1.6;
export const WARN_TREAD_MM = 3;

export function tireState(t) {
  const mounted = t.status === 'mounted' && !!t.vehicle_id;
  const currentOdo = Number(t.vehicle_odometer ?? 0);
  const sinceMount = mounted ? Math.max(currentOdo - Number(t.mounted_odometer ?? currentOdo), 0) : 0;
  const totalKm = Number(t.km_traveled) + sinceMount;
  const sinceRotation = mounted ? Math.max(currentOdo - Number(t.last_rotation_km), 0) : 0;
  const tread = t.tread_depth_mm === null || t.tread_depth_mm === undefined ? null : Number(t.tread_depth_mm);
  const active = ['mounted', 'in_stock'].includes(t.status);

  const replace = active && (totalKm >= REPLACE_KM || (tread !== null && tread <= MIN_TREAD_MM));
  const soon = active && !replace && (totalKm >= REPLACE_KM * 0.9 || (tread !== null && tread <= WARN_TREAD_MM));

  return {
    ...t,
    total_km: totalKm,
    km_since_rotation: sinceRotation,
    rotation_due: mounted && t.position !== 'spare' && sinceRotation >= ROTATION_INTERVAL_KM,
    replace_recommended: replace,
    replace_soon: soon,
  };
}

export function batteryState(b) {
  const installed = b.status === 'installed';
  const days = b.days_to_replace === null || b.days_to_replace === undefined ? null : Number(b.days_to_replace);
  const warranty = b.warranty_days_left === null || b.warranty_days_left === undefined ? null : Number(b.warranty_days_left);

  let state = 'ok';
  if (installed && days !== null) {
    if (days < 0) state = 'replace_due';
    else if (days <= 30) state = 'due_soon';
  }
  return {
    ...b,
    days_to_replace: days,
    warranty_days_left: warranty,
    state,
    warranty_expiring: warranty !== null && warranty >= 0 && warranty <= 30,
    warranty_expired: warranty !== null && warranty < 0,
  };
}