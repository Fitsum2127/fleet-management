const MAX_AGE_FACTOR = 0.9;
const MAX_ODOMETER = 300000;
const MAX_MAINTENANCE_RATIO = 0.6;

const round2 = (n) => Math.round(n * 100) / 100;

export function computeDepreciation(vehicle, maintenanceCost = 0) {
  const price = Number(vehicle.purchase_price) || 0;
  const salvage = Number(vehicle.salvage_value) || 0;
  const life = Number(vehicle.useful_life_years) || 1;
  const purchase = vehicle.purchase_date ? new Date(vehicle.purchase_date) : null;

  const ageYears = purchase
    ? Math.max((Date.now() - purchase.getTime()) / (365.25 * 24 * 3600 * 1000), 0)
    : 0;
  const depreciable = Math.max(price - salvage, 0);
  const annual = depreciable / life;
  const accumulated = Math.min(annual * ageYears, depreciable);
  const bookValue = Math.max(price - accumulated, salvage);

  const reasons = [];
  if (ageYears >= life * MAX_AGE_FACTOR) reasons.push('age');
  if (Number(vehicle.current_odometer) >= MAX_ODOMETER) reasons.push('odometer');
  if (price > 0 && maintenanceCost >= price * MAX_MAINTENANCE_RATIO) reasons.push('maintenance_cost');

  return {
    age_years: round2(ageYears),
    annual_depreciation: round2(annual),
    accumulated_depreciation: round2(accumulated),
    book_value: round2(bookValue),
    recommend_disposal: reasons.length > 0,
    disposal_reasons: reasons,
  };
}