// Every file in src/modules exports any of these:
//   routes:       [{ path, roles?, element }]            private pages (inside the app layout)
//   publicRoutes: [{ path, element, index?, nav? }]       public website pages
//   menu:         [{ key, path, icon, roles, group, order }]  sidebar entries
//   dashboards:   { role_code: Component }                role dashboards for /dashboard
const modules = import.meta.glob('../modules/*.jsx', { eager: true });
const list = Object.keys(modules).sort().map((k) => modules[k]);

export const MENU_GROUPS = [
  'main', 'trips', 'fleet', 'operations', 'maintenance', 'inventory', 'gate', 'finance', 'safety', 'tracking', 'admin',
];

export const privateRoutes = list.flatMap((m) => m.routes || []);
export const publicRoutes = list.flatMap((m) => m.publicRoutes || []);
export const menuItems = list
  .flatMap((m) => m.menu || [])
  .sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
export const dashboards = Object.assign({}, ...list.map((m) => m.dashboards || {}));