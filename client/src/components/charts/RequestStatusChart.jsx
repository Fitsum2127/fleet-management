import { useTranslation } from 'react-i18next';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const COLORS = {
  pending_dept_head: '#F59E0B',
  pending_fleet_manager: '#D97706',
  assigned: '#3B82F6',
  in_progress: '#6366F1',
  completed: '#059669',
  rejected: '#DC2626',
  cancelled: '#94A3B8',
};

export default function RequestStatusChart({ counts }) {
  const { t } = useTranslation();
  const data = Object.entries(counts || {})
    .map(([key, value]) => ({ key, name: t(`status.${key}`), value: Number(value) }))
    .filter((d) => d.value > 0);

  if (!data.length) return <p className="py-16 text-center text-sm text-slate-400">{t('common.noData')}</p>;

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2}>
            {data.map((d) => (
              <Cell key={d.key} fill={COLORS[d.key] || '#64748B'} />
            ))}
          </Pie>
          <Tooltip />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}