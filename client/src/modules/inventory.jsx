import { Package, PackageSearch, ShoppingCart, PackagePlus, PackageMinus, History } from 'lucide-react';
import StoreDashboard from '../pages/store/StoreDashboard.jsx';
import Inventory from '../pages/store/Inventory.jsx';
import PartForm from '../pages/store/PartForm.jsx';
import PartDetails from '../pages/store/PartDetails.jsx';
import PartRequests from '../pages/store/PartRequests.jsx';
import PurchaseRequests from '../pages/store/PurchaseRequests.jsx';
import StockMovement from '../pages/store/StockMovement.jsx';
import StockHistory from '../pages/store/StockHistory.jsx';

const EDIT = ['system_admin', 'mechanic', 'storekeeper'];
const STORE = ['system_admin', 'storekeeper'];
const PARTS_VIEW = ['system_admin', 'fleet_manager', 'mechanic', 'storekeeper', 'finance'];
const REQUESTS = ['system_admin', 'fleet_manager', 'mechanic', 'storekeeper'];
const PURCHASES = ['system_admin', 'fleet_manager', 'finance', 'storekeeper', 'mechanic'];
const SHOP = ['system_admin', 'mechanic', 'storekeeper'];

export const dashboards = { storekeeper: StoreDashboard };

export const routes = [
  { path: 'inventory', roles: PARTS_VIEW, element: <Inventory /> },
  { path: 'inventory/new', roles: EDIT, element: <PartForm /> },
  { path: 'inventory/:id', roles: PARTS_VIEW, element: <PartDetails /> },
  { path: 'inventory/:id/edit', roles: EDIT, element: <PartForm /> },
  { path: 'part-requests', roles: REQUESTS, element: <PartRequests /> },
  { path: 'purchase-requests', roles: PURCHASES, element: <PurchaseRequests /> },
  { path: 'stock-in', roles: STORE, element: <StockMovement mode="in" /> },
  { path: 'stock-out', roles: STORE, element: <StockMovement mode="out" /> },
  { path: 'stock-history', roles: PARTS_VIEW, element: <StockHistory /> },
];

export const menu = [
  { key: 'inventory', path: '/inventory', icon: Package, roles: SHOP, group: 'inventory', order: 10 },
  { key: 'partRequests', path: '/part-requests', icon: PackageSearch, roles: SHOP, group: 'inventory', order: 20 },
  { key: 'purchaseRequests', path: '/purchase-requests', icon: ShoppingCart, roles: SHOP, group: 'inventory', order: 30 },
  { key: 'stockIn', path: '/stock-in', icon: PackagePlus, roles: STORE, group: 'inventory', order: 40 },
  { key: 'stockOut', path: '/stock-out', icon: PackageMinus, roles: STORE, group: 'inventory', order: 50 },
  { key: 'stockHistory', path: '/stock-history', icon: History, roles: SHOP, group: 'inventory', order: 60 },
];