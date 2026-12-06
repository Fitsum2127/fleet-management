import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, Save, RotateCcw, Info } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios.js';
import { useToast } from '../../context/ToastContext.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';

const FLAGS = ['can_view', 'can_create', 'can_edit', 'can_delete'];
const flagsOf = (row) => Object.fromEntries(FLAGS.map((f) => [f, !!row?.[f]]));

export default function Roles() {
  const { t } = useTranslation();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data: d } = await api.get('/permissions');
      setData(d);
      setSelected((cur) => cur || (d.roles.find((r) => !r.locked) || d.roles[0]).code);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!data || !selected) return;
    const saved = data.matrix[selected] || {};
    setDraft(Object.fromEntries(data.modules.map((m) => [m, flagsOf(saved[m])])));
  }, [data, selected]);

  const role = data?.roles.find((r) => r.code === selected);
  const locked = !!role?.locked;

  const dirty = useMemo(() => {
    if (!data || !selected) return false;
    const saved = data.matrix[selected] || {};
    return data.modules.some((m) => FLAGS.some((f) => !!draft[m]?.[f] !== !!saved[m]?.[f]));
  }, [data, selected, draft]);

  const toggle = (mod, flag) =>
    setDraft((d) => {
      const next = { ...d[mod], [flag]: !d[mod][flag] };
      if (flag === 'can_view' && !next.can_view) FLAGS.forEach((f) => { next[f] = false; });
      if (flag !== 'can_view' && next[flag]) next.can_view = true;
      return { ...d, [mod]: next };
    });

  const toggleColumn = (flag) =>
    setDraft((d) => {
      const allOn = data.modules.every((m) => d[m]?.[flag]);
      const out = {};
      data.modules.forEach((m) => {
        const next = { ...d[m], [flag]: !allOn };
        if (flag === 'can_view' && allOn) FLAGS.forEach((f) => { next[f] = false; });
        if (flag !== 'can_view' && !allOn) next.can_view = true;
        out[m] = next;
      });
      return out;
    });

  const save = async () => {
    setSaving(true);
    try {
      await api.put(`/permissions/${role.id}`, {
        permissions: data.modules.map((m) => ({ module: m, ...flagsOf(draft[m]) })),
      });
      toast.success(t('common.saved'));
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setSaving(true);
    try {
      await api.post(`/permissions/${role.id}/reset`);
      toast.success(t('perm.resetDone'));
      setConfirmReset(false);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const columnHeader = { can_view: 'perm.view', can_create: 'perm.create', can_edit: 'perm.edit', can_delete: 'perm.delete' };

  return (
    <>
      <PageHeader title={t('menu.roles')} subtitle={t('perm.subtitle')} />

      <div className="mb-4 flex gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
        <Info className="mt-0.5 h-5 w-5 shrink-0" />
        <p>{t('perm.hint')}</p>
      </div>

      {loading && !data ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        data && (
          <div className="grid gap-6 lg:grid-cols-4">
            <div className="card h-fit p-2 lg:col-span-1">
              {data.roles.map((r) => (
                <button
                  type="button"
                  key={r.code}
                  onClick={() => setSelected(r.code)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition ${
                    selected === r.code
                      ? 'bg-primary font-semibold text-white dark:bg-blue-500'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {r.locked && <Lock className="h-3.5 w-3.5" />}
                    {t(`roles.${r.code}`, { defaultValue: r.name })}
                  </span>
                  <span className={`rounded-full px-2 text-xs ${selected === r.code ? 'bg-white/20' : 'bg-slate-200 dark:bg-slate-700'}`}>
                    {r.user_count}
                  </span>
                </button>
              ))}
            </div>

            <div className="card overflow-hidden lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
                <div>
                  <h2 className="font-semibold">{role && t(`roles.${role.code}`, { defaultValue: role.name })}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('perm.users', { count: role?.user_count ?? 0 })}
                  </p>
                </div>
                {!locked && (
                  <div className="flex gap-2">
                    <button type="button" className="btn-secondary" onClick={() => setConfirmReset(true)} disabled={saving}>
                      <RotateCcw className="h-4 w-4" /> {t('perm.reset')}
                    </button>
                    <button type="button" className="btn-primary" onClick={save} disabled={saving || !dirty}>
                      <Save className="h-4 w-4" /> {t('common.save')}
                    </button>
                  </div>
                )}
              </div>

              {locked && (
                <div className="flex items-center gap-2 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                  <Lock className="h-4 w-4" /> {t('perm.locked')}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold">{t('perm.module')}</th>
                      {FLAGS.map((f) => (
                        <th key={f} className="px-4 py-3 text-center font-semibold">
                          <button type="button" disabled={locked} onClick={() => toggleColumn(f)} className="uppercase hover:underline disabled:no-underline">
                            {t(columnHeader[f])}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {data.modules.map((m) => (
                      <tr key={m} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                        <td className="px-4 py-2.5">
                          {t(`modules.${m}`, { defaultValue: m })}
                          {data.matrix[selected]?.[m]?.customized && (
                            <span className="ml-2 rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700 dark:bg-purple-500/20 dark:text-purple-300">
                              {t('perm.customized')}
                            </span>
                          )}
                        </td>
                        {FLAGS.map((f) => (
                          <td key={f} className="px-4 py-2.5 text-center">
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded border-slate-300"
                              disabled={locked}
                              checked={!!draft[m]?.[f]}
                              onChange={() => toggle(m, f)}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}

      <ConfirmDialog
        open={confirmReset}
        loading={saving}
        title={t('perm.resetTitle')}
        message={t('perm.resetMsg', { role: role ? t(`roles.${role.code}`, { defaultValue: role.name }) : '' })}
        confirmText={t('perm.reset')}
        onConfirm={reset}
        onCancel={() => setConfirmReset(false)}
      />
    </>
  );
}