import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import Badge from './Badge';

export default function ResourcePage({
  title, endpoint, columns, fields = [], writeRoles = [], deleteRoles = [], rowActions = [], readOnly = false,
}) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({});
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [lookups, setLookups] = useState({});

  const can = (roles) => roles.length > 0 && (user.role === 'admin' || roles.includes(user.role));

  const load = () => api.get(endpoint).then((r) => setRows(r.data));

  useEffect(() => {
    load();
    fields.filter((f) => f.lookup).forEach((f) =>
      api.get(f.lookup).then((r) => setLookups((l) => ({ ...l, [f.name]: r.data })))
    );
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post(endpoint, form);
      setForm({});
      setShow(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong');
    }
  };

  const remove = async (id) => {
    if (!confirm('Delete this record?')) return;
    try {
      await api.delete(`${endpoint}/${id}`);
      load();
    } catch (err) {
      alert(err.response?.data?.message || 'Cannot delete');
    }
  };

  const cell = (row, col) => {
    if (col.render) return col.render(row);
    if (col.key === 'status' || col.key === 'flag') return <Badge value={row[col.key]} />;
    return String(row[col.key] ?? '');
  };

  return (
    <div>
      <div className="mb-5 flex items-end justify-between">
        <div>
          <div className="eyebrow">Hawassa University</div>
          <h1 className="h-title mt-2 text-3xl">{title}</h1>
        </div>
        {!readOnly && can(writeRoles) && (
          <button onClick={() => setShow(!show)} className="btn-primary">
            {show ? t('cancel') : `+ ${t('add')}`}
          </button>
        )}
      </div>

      {show && (
        <form onSubmit={submit} className="card mb-6 grid gap-4 border-t-4 border-t-accent p-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((f) => (
            <label key={f.name} className="text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">{f.label}</span>
              {f.options || f.lookup ? (
                <select className="input" value={form[f.name] ?? ''} required={f.required}
                  onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}>
                  <option value="">-- select --</option>
                  {f.lookup
                    ? (lookups[f.name] || []).map((o) => <option key={o.id} value={o.id}>{o[f.lookupLabel]}</option>)
                    : f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input className="input" type={f.type || 'text'} value={form[f.name] ?? ''} required={f.required}
                  onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} />
              )}
            </label>
          ))}
          <div className="flex items-end gap-3 sm:col-span-2 lg:col-span-3">
            <button className="btn-navy">{t('save')}</button>
            {error && <span className="text-sm text-red-600">{error}</span>}
          </div>
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-navy text-white">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">{c.label}</th>
              ))}
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-slate-100 hover:bg-mist dark:border-slate-700 dark:hover:bg-slate-700/40">
                {columns.map((c) => <td key={c.key} className="px-4 py-3 whitespace-nowrap">{cell(row, c)}</td>)}
                <td className="space-x-2 px-4 py-3 text-right whitespace-nowrap">
                  {rowActions.filter((a) => can(a.roles) && (!a.show || a.show(row))).map((a) => (
                    <button key={a.label} onClick={() => a.onClick(row, load)} className="btn-primary btn-xs">
                      {a.label}
                    </button>
                  ))}
                  {can(deleteRoles) && (
                    <button onClick={() => remove(row.id)} className="btn-danger btn-xs">{t('delete')}</button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={columns.length + 1} className="px-4 py-8 text-center text-slate-400">No records yet</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}