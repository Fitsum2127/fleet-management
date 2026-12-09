import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, X, Banknote, Wallet, Clock, ListChecks } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { money } from '../../utils/format.js';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import PerDiemRates from './PerDiemRates.jsx';

const MONEY = ['system_admin', 'fleet_manager', 'finance'];
const FIN = ['system_admin', 'finance'];

export default function PerDiem() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [query] = useSearchParams();
  const [tab, setTab] = useState('list');
  const staff = MONEY.includes(user.role);

  const tabs = [
    { key: 'list', label: 'pdiem.tab.list' },
    { key: 'rates', label: 'pdiem.tab.rates' },
  ];

  if (tab === 'rates') {
    return (
      <>
        <PageHeader title={t('menu.perDiem')} subtitle={t('pdiem.subtitle')} />
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
        <PerDiemRates canEdit={FIN.includes(user.role)} />
      </>
    );
  }

  const columns = [
    ...(staff ? [{ key: 'driver_name', header: 'pdiem.col.driver', sub: (r) => r.employee_id }] : []),
    { key: 'destination', header: 'pdiem.col.destination', sub: (r) => r.request_no },
    { key: 'days', header: 'pdiem.col.days', type: 'number', digits: 1 },
    { key: 'rate', header: 'pdiem.col.rate', type: 'money', nowrap: true },
    { key: 'amount', header: 'pdiem.col.amount', type: 'money', nowrap: true },
    { key: 'status', header: 'common.status', type: 'status' },
    { key: 'approved_by_name', header: 'pdiem.col.approvedBy', sub: (r) => r.note },
    { key: 'created_at', header: 'common.date', type: 'date', nowrap: true },
  ];

  return (
    <ResourcePage
      title="menu.perDiem"
      subtitle={staff ? 'pdiem.subtitle' : 'pdiem.subtitleDriver'}
      endpoint="/per-diem"
      lookups={staff ? ['drivers'] : []}
      defaultParams={{ status: query.get('status') || '' }}
      noSearch={!staff}
      searchPlaceholder="pdiem.search"
      top={staff ? <Tabs tabs={tabs} value={tab} onChange={setTab} /> : null}
      canCreate={MONEY}
      canEdit={MONEY}
      editable={(r) => r.status === 'pending'}
      canDelete={MONEY}
      deletable={(r) => ['pending', 'rejected'].includes(r.status)}
      deleteLabel={(r) => `${r.driver_name} · ${money(r.amount)}`}
      stats={
        staff
          ? {
              endpoint: '/per-diem/stats',
              items: [
                { label: 'pdiem.stat.pending', icon: Clock, color: 'amber', value: (d) => d.byStatus.pending?.count || 0 },
                { label: 'pdiem.stat.pendingAmount', icon: Wallet, color: 'amber', value: (d) => money(d.byStatus.pending?.amount || 0) },
                { label: 'pdiem.stat.toPay', icon: ListChecks, color: 'blue', value: (d) => money(d.byStatus.approved?.amount || 0) },
                { label: 'pdiem.stat.paid', icon: Banknote, color: 'green', value: (d) => money(d.byStatus.paid?.amount || 0) },
              ],
            }
          : undefined
      }
      columns={columns}
      filters={[
        { key: 'status', label: 'common.status', options: ['pending', 'approved', 'paid', 'rejected'], prefix: 'status' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
      rowActions={[
        {
          key: 'approve',
          label: 'pdiem.approve',
          icon: Check,
          variant: 'success',
          show: (r, u) => FIN.includes(u.role) && r.status === 'pending',
          confirm: (r) => ({ title: 'pdiem.approveTitle', message: 'pdiem.approveMsg', params: { driver: r.driver_name, amount: money(r.amount) } }),
          request: (r) => ({ method: 'patch', url: `/per-diem/${r.id}/decision`, data: { decision: 'approve' } }),
          success: 'pdiem.approved',
        },
        {
          key: 'reject',
          label: 'pdiem.reject',
          icon: X,
          variant: 'danger',
          show: (r, u) => FIN.includes(u.role) && r.status === 'pending',
          form: {
            title: 'pdiem.rejectTitle', size: 'sm', columns: 1, submitLabel: 'pdiem.reject',
            fields: [{ name: 'note', label: 'common.reason', type: 'textarea', required: true, maxLength: 255 }],
          },
          request: (r, v) => ({ method: 'patch', url: `/per-diem/${r.id}/decision`, data: { decision: 'reject', note: v.note } }),
          success: 'pdiem.rejected',
        },
        {
          key: 'pay',
          label: 'pdiem.pay',
          icon: Banknote,
          variant: 'primary',
          show: (r, u) => FIN.includes(u.role) && r.status === 'approved',
          confirm: (r) => ({ title: 'pdiem.payTitle', message: 'pdiem.payMsg', params: { driver: r.driver_name, amount: money(r.amount) } }),
          request: (r) => ({ method: 'post', url: `/per-diem/${r.id}/pay` }),
          success: 'pdiem.paid',
        },
      ]}
      form={{
        title: 'pdiem.add',
        editTitle: 'pdiem.edit',
        createLabel: 'pdiem.add',
        size: 'md',
        columns: 1,
        mapRow: (r) => ({ ...r, _edit: true }),
        fields: [
          { name: 'driver_id', label: 'pdiem.col.driver', type: 'select', lookup: 'drivers', required: true, disabled: (v) => v._edit },
          { name: 'destination', label: 'pdiem.f.destination', maxLength: 150 },
          { name: 'days', label: 'pdiem.f.days', type: 'number', min: 0.5, step: 0.5, required: true, default: 1 },
          { name: 'rate', label: 'pdiem.f.rate', type: 'number', min: 0, hint: 'pdiem.f.rateHint' },
          { name: 'note', label: 'common.notes', maxLength: 255 },
          { name: '_edit', type: 'checkbox', ignore: true, show: () => false },
        ],
      }}
    />
  );
}