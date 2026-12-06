import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Polygon, Tooltip } from 'react-leaflet';
import { Plus, Pencil, Trash2, Power } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import { usePaged } from '../../hooks/usePaged.js';
import { useFetch } from '../../hooks/useFetch.js';
import { useLookups } from '../../hooks/useLookups.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import FilterBar from '../../components/ui/FilterBar.jsx';
import ServerTable from '../../components/ui/ServerTable.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import ChartCard from '../../components/ui/ChartCard.jsx';
import TileMap, { FitTo } from '../../components/map/TileMap.jsx';
import GeofenceEditor from '../../components/map/GeofenceEditor.jsx';

export default function Geofences() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const paged = usePaged('/geofences', { pageSize: 10 });
  const all = useFetch('/geofences', { params: { limit: 100 } });
  const { options } = useLookups(['vehicles']);
  const [editing, setEditing] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => {
    paged.reload();
    all.reload(true);
  };

  const toggle = async (row) => {
    try {
      await api.patch(`/geofences/${row.id}/active`, { is_active: !row.is_active });
      toast.success(t('geo.toggled'));
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/geofences/${del.id}`);
      toast.success(t('common.deleted'));
      setDel(null);
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'name', header: 'geo.name' },
    { key: 'plate_number', header: 'geo.vehicle', render: (r) => r.plate_number || <span className="text-slate-500">{t('geo.allVehicles')}</span> },
    {
      key: 'polygon',
      header: 'geo.area',
      render: (r) => (r.polygon.length >= 3 ? t('geo.points', { count: r.polygon.length }) : <span className="text-slate-500">{t('geo.hoursOnly')}</span>),
    },
    {
      key: 'allowed_start',
      header: 'geo.hours',
      render: (r) => (r.allowed_start && r.allowed_end ? `${r.allowed_start} - ${r.allowed_end}` : <span className="text-slate-400">—</span>),
    },
    { key: 'is_active', header: 'common.status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
    {
      key: 'actions',
      header: 'common.actions',
      render: (r) => (
        <div className="flex gap-1">
          <button type="button" title={t('common.edit')} onClick={() => setEditing({ row: r })} className="rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700">
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            title={t(r.is_active ? 'geo.deactivate' : 'geo.activate')}
            onClick={() => toggle(r)}
            className={`rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 ${r.is_active ? 'text-emerald-600' : 'text-slate-400'}`}
          >
            <Power className="h-4 w-4" />
          </button>
          <button type="button" title={t('common.delete')} onClick={() => setDel(r)} className="rounded p-1.5 text-red-600 hover:bg-slate-100 dark:hover:bg-slate-700">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  const overview = (all.data?.data || []).filter((z) => z.polygon.length >= 3);

  return (
    <>
      <PageHeader
        title={t('menu.geofences')}
        subtitle={t('geo.subtitle')}
        actions={
          <button type="button" className="btn-primary" onClick={() => setEditing({ row: null })}>
            <Plus className="h-4 w-4" /> {t('geo.add')}
          </button>
        }
      />

      <FilterBar
        params={paged.params}
        onChange={paged.setFilter}
        onReset={paged.resetFilters}
        searchPlaceholder="geo.search"
        filters={[
          {
            key: 'is_active',
            label: 'common.status',
            options: [
              { value: '1', label: 'status.active' },
              { value: '0', label: 'status.inactive' },
            ],
          },
        ]}
      />

      <ServerTable
        columns={columns}
        data={paged.data}
        loading={paged.loading}
        meta={paged.meta}
        onPage={paged.setPage}
        onLimit={paged.setLimit}
        ctx={{ t, lang: i18n.language }}
      />

      <ChartCard title={t('geo.overview')} className="mt-6">
        <TileMap className="h-96">
          {overview.map((z) => (
            <Polygon
              key={z.id}
              positions={z.polygon}
              pathOptions={{ color: z.is_active ? '#7C3AED' : '#94A3B8', weight: 2, fillOpacity: 0.12 }}
            >
              <Tooltip sticky>{z.name}</Tooltip>
            </Polygon>
          ))}
          <FitTo points={overview.flatMap((z) => z.polygon)} trigger={overview.length} />
        </TileMap>
      </ChartCard>

      <Modal open={!!editing} onClose={() => setEditing(null)} size="lg" title={t(editing?.row ? 'geo.edit' : 'geo.add')}>
        {editing && (
          <GeofenceEditor
            key={editing.row ? editing.row.id : 'new'}
            row={editing.row}
            vehicles={options.vehicles || []}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              refresh();
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={!!del}
        danger
        loading={busy}
        title={t('common.deleteTitle')}
        message={t('common.deleteMsg', { name: del?.name || '' })}
        confirmText={t('common.delete')}
        onConfirm={remove}
        onCancel={() => setDel(null)}
      />
    </>
  );
}