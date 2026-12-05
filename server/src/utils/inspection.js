export const CHECKLIST = [
  { key: 'brakes', critical: true },
  { key: 'steering', critical: true },
  { key: 'tires', critical: true },
  { key: 'tire_pressure', critical: false },
  { key: 'lights', critical: false },
  { key: 'oil_level', critical: false },
  { key: 'water_level', critical: false },
  { key: 'first_aid_kit', critical: false },
  { key: 'fire_extinguisher', critical: false },
  { key: 'mirrors', critical: false },
  { key: 'wipers', critical: false },
  { key: 'horn', critical: false },
  { key: 'seat_belts', critical: false },
];

export const CHECKLIST_KEYS = new Set(CHECKLIST.map((i) => i.key));
export const CRITICAL_KEYS = new Set(CHECKLIST.filter((i) => i.critical).map((i) => i.key));