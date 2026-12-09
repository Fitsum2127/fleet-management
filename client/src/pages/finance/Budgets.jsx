import ResourcePage from '../../components/ui/ResourcePage.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { money, num } from '../../utils/format.js';

const FIN = ['system_admin', 'finance'];
const YEAR = new Date().getFullYear();

export default function Budgets() {
  return (
    <ResourcePage
      title="menu.budgets"
      subtitle="budget.subtitle"
      endpoint="/budgets"
      lookups={['departments']}
      noSearch
      defaultParams={{ fiscal_year: String(YEAR) }}
      canCreate={FIN}
      canEdit={FIN}
      canDelete={FIN}
      deleteLabel={(r) => `${r.fiscal_year} · ${r.department_name}`}
      columns={[
        { key: 'fiscal_year', header: 'budget.col.year' },
        { key: 'department_name', header: 'common.department', type: 'local' },
        { key: 'amount', header: 'budget.col.amount', type: 'money', nowrap: true },
        { key: 'spent', header: 'budget.col.spent', type: 'money', nowrap: true },
        {
          key: 'remaining',
          header: 'budget.col.remaining',
          render: (r) => (
            <span className={r.remaining < 0 ? 'whitespace-nowrap font-semibold text-red-600' : 'whitespace-nowrap'}>{money(r.remaining)}</span>
          ),
        },
        {
          key: 'percent_used',
          header: 'budget.col.used',
          render: (r) => (
            <div className="w-40">
              <ProgressBar percent={r.percent_used} />
              <p className="mt-1 text-xs text-slate-500">{num(r.percent_used, 1)}%</p>
            </div>
          ),
        },
        {
          key: 'level',
          header: 'budget.col.level',
          render: (r, ctx) => (
            <StatusBadge
              status={r.level === 'exceeded' ? 'danger' : r.level === 'warning' ? 'warning' : 'ok'}
              label={ctx.t(`budget.level.${r.level}`)}
            />
          ),
        },
      ]}
      filters={[
        { key: 'fiscal_year', label: 'budget.col.year', options: [String(YEAR), String(YEAR - 1), String(YEAR - 2)] },
        { key: 'department_id', label: 'common.department', lookup: 'departments' },
      ]}
      form={{
        title: 'budget.add',
        editTitle: 'budget.edit',
        createLabel: 'budget.add',
        size: 'md',
        columns: 1,
        updateUrl: () => '/budgets',
        updateMethod: 'post',
        mapRow: (r) => ({ ...r, _edit: true }),
        fields: [
          { name: 'department_id', label: 'common.department', type: 'select', lookup: 'departments', required: true, disabled: (v) => v._edit },
          { name: 'fiscal_year', label: 'budget.col.year', type: 'number', min: 2000, max: 2100, step: 1, required: true, default: YEAR, disabled: (v) => v._edit },
          { name: 'amount', label: 'budget.f.amount', type: 'number', min: 0, required: true, hint: 'budget.f.hint' },
          { name: '_edit', type: 'checkbox', ignore: true, show: () => false },
        ],
      }}
    />
  );
}