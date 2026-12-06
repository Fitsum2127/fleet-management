import { localName } from '../utils/helpers.js';

// Reusable dropdown sources. Forms and filters use them with `lookup: 'vehicles'`.
export const LOOKUPS = {
  vehicles: {
    url: '/vehicles',
    params: { limit: 100 },
    label: (r) => `${r.plate_number} - ${r.make} ${r.model}`,
  },
  drivers: {
    url: '/drivers',
    params: { limit: 100 },
    label: (r) => r.full_name,
  },
  departments: {
    url: '/lookups/departments',
    label: (r, ctx) => localName(r, 'name', ctx.lang),
  },
  headCandidates: {
    url: '/departments/head-candidates',
    label: (r) => `${r.full_name} (${r.email})`,
  },
  roles: {
    url: '/lookups/roles',
    label: (r, ctx) => ctx.t(`roles.${r.code}`, { defaultValue: r.name }),
  },
  parts: {
    url: '/parts',
    params: { limit: 100 },
    label: (r) => `${r.part_no} - ${r.name}`,
  },
  vendors: {
    url: '/vendors',
    params: { limit: 100, is_active: 1 },
    label: (r) => r.name,
  },
  routes: {
    url: '/shuttle/routes',
    params: { limit: 100 },
    label: (r) => r.name,
  },
  openWorkOrders: {
    url: '/maintenance',
    params: { limit: 100, open: 1 },
    label: (r) => `${r.wo_no} - ${r.plate_number}`,
  },
  incidents: {
    url: '/incidents',
    params: { limit: 100 },
    label: (r) => `#${r.id} ${r.plate_number} - ${r.location}`,
  },
};