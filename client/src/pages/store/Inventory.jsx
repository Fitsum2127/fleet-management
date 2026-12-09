import { useNavigate } from 'react-router-dom';
import { Package, Wallet, AlertTriangle, PackageX, Pencil, PackagePlus, PackageMinus, PackageSearch } from 'lucide-react';
import { useFetch } from '../../hooks/useFetch.js';
import { money, num } from '../../utils/format.js';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import StockBadge from '../../components/ui/StockBadge.jsx';

const EDIT = ['system_admin', 'mechanic', 'storekeeper'];
const STORE = ['system_admin', 'storekeeper'];

export default function Inventory() {
  const navigate = useNavigate();
  const cats = useFetch('/parts/categories');
  const categoryOptions = (cats.data?.data || []).map((c) => ({ value: c, label: c }));

  return (
    <ResourcePage
      title="menu.inventory"
      subtitle="part.subtitle"
      endpoint="/parts"
      lookups={['openWorkOrders']}
      detailPath={(r) => `/inventory/${r.id}`}
      createPath="/inventory/new"
      canCreate={EDIT}
      canDelete={STORE}
      deleteLabel={(r) => `${r.part_no} - ${r.name}`}
      searchPlaceholder="part.search"
      stats={{
        endpoint: '/parts/stats',
        items: [
          { label: 'part.stat.total', icon: Package, color: 'blue', value: (d) => d.total },
          { label: 'part.stat.value', icon: Wallet, color: 'green', value: (d) => money(d.stockValue) },
          { label: 'part.stat.low', icon: AlertTriangle, color: 'amber', value: (d) => d.lowStock },
          { label: 'part.stat.out', icon: PackageX, color: 'red', value: (d) => d.outOfStock },
        ],
      }}
      columns={[
        { key: 'part_no', header: 'part.col.partNo', link: (r) => `/inventory/${r.id}`, sub: (r) => r.category },
        { key: 'name', header: 'part.col.name' },
        { key: 'quantity', header: 'part.col.quantity', render: (r) => `${num(r.quantity, 0)} ${r.unit}` },
        { key: 'min_level', header: 'part.col.min', type: 'number', digits: 0 },
        { key: 'stock', header: 'part.col.stock', render: (r) => <StockBadge quantity={r.quantity} min={r.min_level} /> },
        { key: 'unit_cost', header: 'part.col.unitCost', type: 'money', nowrap: true },
        { key: 'value', header: 'part.col.value', render: (r) => money(Number(r.quantity) * Number(r.unit_cost)), nowrap: true },
        { key: 'location', header: 'part.col.location' },
      ]}
      filters={[
        { key: 'category', label: 'part.col.category', options: categoryOptions },
        { key: 'low', label: 'part.col.stock', options: [{ value: '1', label: 'part.lowOnly' }] },
        { key: 'out', label: 'part.col.stock', options: [{ value: '1', label: 'part.outOnly' }] },
      ]}
      rowActions={[
        {
          key: 'stock-in',
          label: 'part.stockIn',
          icon: PackagePlus,
          variant: 'success',
          show: (r, u) => STORE.includes(u.role),
          success: 'stock.inDone',
          form: {
            title: 'part.stockIn', size: 'sm', columns: 1, submitLabel: 'part.stockIn',
            fields: [
              { name: 'quantity', label: 'stock.f.quantity', type: 'number', min: 1, step: 1, required: true },
              { name: 'unit_cost', label: 'stock.f.unitCost', type: 'number', min: 0, hint: 'stock.f.unitCostHint' },
              { name: 'note', label: 'stock.f.note', maxLength: 255 },
            ],
          },
          request: (r, v) => ({ method: 'post', url: `/parts/${r.id}/stock-in`, data: v }),
        },
        {
          key: 'stock-out',
          label: 'part.stockOut',
          icon: PackageMinus,
          variant: 'secondary',
          show: (r, u) => STORE.includes(u.role),
          success: 'stock.outDone',
          form: {
            title: 'part.stockOut', size: 'sm', columns: 1, submitLabel: 'part.stockOut',
            fields: [
              { name: 'quantity', label: 'stock.f.quantity', type: 'number', min: 1, step: 1, required: true },
              { name: 'note', label: 'stock.f.note', maxLength: 255 },
            ],
          },
          request: (r, v) => ({ method: 'post', url: `/parts/${r.id}/stock-out`, data: v }),
        },
        {
          key: 'request',
          label: 'part.requestAction',
          icon: PackageSearch,
          variant: 'primary',
          show: (r, u) => u.role === 'mechanic',
          success: 'part.requested',
          form: {
            title: 'part.requestAction', size: 'sm', columns: 1, submitLabel: 'part.requestAction',
            fields: [
              { name: 'quantity', label: 'preq.f.quantity', type: 'number', min: 1, step: 1, required: true, default: 1 },
              { name: 'work_order_id', label: 'preq.f.workOrder', type: 'select', lookup: 'openWorkOrders' },
              { name: 'note', label: 'preq.f.note', maxLength: 255 },
            ],
          },
          request: (r, v) => ({ method: 'post', url: '/parts-requests', data: { ...v, part_id: r.id } }),
        },
        {
          key: 'edit',
          label: 'common.edit',
          icon: Pencil,
          show: (r, u) => EDIT.includes(u.role),
          onClick: (r) => navigate(`/inventory/${r.id}/edit`),
        },
      ]}
    />
  );
}