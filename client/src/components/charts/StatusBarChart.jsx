import { useTranslation } from 'react-i18next';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';

// colors: { status_key: '#hex' }. The bars follow the key order of this object.
export default function StatusBarChart({ counts, colors }) {
  const { t } = useTranslation();
  const data = Object.keys(colors).map((key) => ({ key, name: t(`status.${key}`), value: Number(counts?.[key] || 0) }));

  if (data.every((d) => d.value === 0)) {
    return <p className="py-16 text-center text-sm text-slate-400">{t('common.noData')}</p>;
  }

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 0, right: 10 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
          <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 11 }} width={30} />
          <Tooltip />
          <Bar dataKey="value" radius={[4, 4, 0, 0]}>
            {data.map((d) => (
              <Cell key={d.key} fill={colors[d.key]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}