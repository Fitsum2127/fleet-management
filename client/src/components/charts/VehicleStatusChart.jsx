import { useTranslation } from 'react-i18next';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const COLORS = {
  available: '#059669',
  in_use: '#3B82F6',
  under_maintenance: '#D97706',
  out_of_service: '#DC2626',
};

export default function VehicleStatusChart({ counts }) {
  const { t } = useTranslation();
  const data = Object.entries(counts || {})
    .map(([key, value]) => ({ key, name: t(`status.${key}`), value: Number(value) }))
    .filter((d) => d.value > 0);

  if (!data.length) return <p className="py-16 text-center text-sm text-slate-400">{t('common.noData')}</p>;

  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={60} outerRadius={95} paddingAngle={2}>
            {data.map((d) => (
              <Cell key={d.key} fill={COLORS[d.key]} />
            ))}
          </Pie>
          <Tooltip />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}