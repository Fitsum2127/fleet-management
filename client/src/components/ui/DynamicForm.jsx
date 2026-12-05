import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage } from '../../api/axios.js';
import { toInputDate, toInputDateTime } from '../../utils/format.js';
import { normalizeOptions } from '../../utils/options.js';
import FileUpload from './FileUpload.jsx';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const isEmpty = (v) => v === '' || v === null || v === undefined || (Array.isArray(v) && v.length === 0);
const resolveDefault = (f) => (typeof f.default === 'function' ? f.default() : f.default);

function initialValue(f, raw) {
  if (raw === undefined || raw === null) {
    if (f.type === 'checkbox') return !!resolveDefault(f);
    if (f.type === 'weekdays') return resolveDefault(f) || [];
    if (f.type === 'file') return f.multiple ? [] : null;
    return resolveDefault(f) ?? '';
  }
  switch (f.type) {
    case 'date': return toInputDate(raw);
    case 'datetime-local': return toInputDateTime(raw);
    case 'time': return String(raw).slice(0, 5);
    case 'checkbox': return !!raw;
    case 'weekdays': return Array.isArray(raw) ? raw : String(raw).split(',').map((s) => s.trim()).filter(Boolean);
    case 'tags': return Array.isArray(raw) ? raw.join(', ') : String(raw);
    case 'file': return f.multiple ? [] : null;
    case 'select': return String(raw);
    default: return raw;
  }
}

function buildInitial(fields, initial) {
  const out = {};
  fields.forEach((f) => { out[f.name] = initialValue(f, initial[f.name]); });
  return out;
}

function validateFields(fields, values, t, existing) {
  const errors = {};
  for (const f of fields) {
    if (f.show && !f.show(values)) continue;
    const v = values[f.name];
    const hasExisting = f.type === 'file' && existing && existing[f.name];
    const missing = f.type === 'checkbox' ? !v : isEmpty(v);
    if (f.required && missing && !hasExisting) {
      errors[f.name] = t('validation.required');
      continue;
    }
    if (isEmpty(v)) continue;
    if (f.type === 'email' && !/^\S+@\S+\.\S+$/.test(v)) errors[f.name] = t('validation.email');
    else if (f.type === 'number') {
      const n = Number(v);
      if (Number.isNaN(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) {
        errors[f.name] = t('validation.invalid');
      }
    } else if (f.minLength && String(v).length < f.minLength) {
      errors[f.name] = t(f.minMessage || 'validation.invalid');
    }
    if (!errors[f.name] && f.validate) {
      const msg = f.validate(v, values);
      if (msg) errors[f.name] = t(msg, { defaultValue: msg });
    }
  }
  return errors;
}

function buildPayload(fields, values, multipart) {
  const body = multipart ? new FormData() : {};
  const put = (name, value) => {
    if (multipart) {
      if (value === null || value === undefined) return;
      body.append(name, typeof value === 'boolean' ? String(value) : value);
    } else {
      body[name] = value;
    }
  };

  for (const f of fields) {
    if (f.ignore) continue;
    if (f.show && !f.show(values)) continue;
    const v = values[f.name];

    if (f.type === 'file') {
      if (!multipart) continue;
      if (f.multiple && Array.isArray(v)) v.forEach((file) => body.append(f.name, file));
      else if (v instanceof File) body.append(f.name, v);
    } else if (f.type === 'checkbox') {
      put(f.name, !!v);
    } else if (f.type === 'weekdays') {
      put(f.name, multipart ? (v || []).join(',') : v || []);
    } else if (f.type === 'tags') {
      const list = String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
      put(f.name, multipart ? list.join(',') : list);
    } else if (f.type === 'number') {
      put(f.name, isEmpty(v) ? null : Number(v));
    } else {
      put(f.name, isEmpty(v) ? null : v);
    }
  }
  return body;
}

// field: { name, label, type, required, options | lookup, prefix, min, max, step, rows, hint, span, show, disabled, default, multiple, accept, maxMb }
export default function DynamicForm({ fields, initial = {}, existing = null, options = {}, columns = 2, submitLabel, onSubmit, onCancel, validate }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [values, setValues] = useState(() => buildInitial(fields, initial));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const multipart = fields.some((f) => f.type === 'file');

  const set = (f, value) => {
    setValues((prev) => {
      let next = { ...prev, [f.name]: value };
      if (f.onChange) next = { ...next, ...f.onChange(value, next) };
      return next;
    });
    setErrors((prev) => (prev[f.name] ? { ...prev, [f.name]: undefined } : prev));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = { ...validateFields(fields, values, t, existing), ...(validate ? validate(values) : {}) };
    const clean = Object.fromEntries(Object.entries(errs).filter(([, v]) => v));
    setErrors(clean);
    if (Object.keys(clean).length) return;

    setSaving(true);
    try {
      await onSubmit(buildPayload(fields, values, multipart), values);
    } catch (err) {
      const list = err.response?.data?.errors;
      if (list?.length) {
        setErrors(Object.fromEntries(list.map((x) => [x.field, t(x.message, { defaultValue: x.message })])));
      }
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const renderInput = (f, id) => {
    const value = values[f.name];
    const disabled = typeof f.disabled === 'function' ? f.disabled(values) : !!f.disabled;
    const placeholder = f.placeholder ? t(f.placeholder, { defaultValue: f.placeholder }) : undefined;

    switch (f.type) {
      case 'textarea':
        return (
          <textarea id={id} className="input" rows={f.rows || 3} maxLength={f.maxLength} disabled={disabled} placeholder={placeholder}
            value={value} onChange={(e) => set(f, e.target.value)} />
        );
      case 'select': {
        const opts = normalizeOptions(f, options, t);
        return (
          <select id={id} className="input" disabled={disabled} value={value} onChange={(e) => set(f, e.target.value)}>
            <option value="">{t('common.select')}</option>
            {opts.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        );
      }
      case 'checkbox':
        return (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300" disabled={disabled} checked={!!value}
              onChange={(e) => set(f, e.target.checked)} />
            {t(f.checkboxLabel || f.label, { defaultValue: f.checkboxLabel || f.label })}
          </label>
        );
      case 'file':
        return (
          <FileUpload
            value={value}
            multiple={f.multiple}
            accept={f.accept}
            maxMb={f.maxMb}
            capture={f.capture}
            existing={existing ? existing[f.name] : null}
            onChange={(v) => set(f, v)}
            onReject={(msg) => setErrors((prev) => ({ ...prev, [f.name]: msg }))}
          />
        );
      case 'weekdays':
        return (
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d) => {
              const on = (value || []).includes(d);
              return (
                <button
                  type="button"
                  key={d}
                  disabled={disabled}
                  onClick={() => set(f, on ? value.filter((x) => x !== d) : [...(value || []), d])}
                  className={`rounded-lg border px-3 py-1.5 text-sm ${
                    on ? 'border-primary bg-primary text-white dark:border-blue-500 dark:bg-blue-500' : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {t(`days.${d}`, { defaultValue: d })}
                </button>
              );
            })}
          </div>
        );
      default:
        return (
          <input
            id={id}
            className="input"
            type={f.type === 'tags' || !f.type ? 'text' : f.type}
            min={f.min}
            max={f.max}
            step={f.type === 'number' ? f.step || 'any' : undefined}
            maxLength={f.maxLength}
            disabled={disabled}
            placeholder={placeholder}
            autoComplete={f.type === 'password' ? 'new-password' : 'off'}
            value={value}
            onChange={(e) => set(f, e.target.value)}
          />
        );
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className={`grid gap-4 ${columns === 2 ? 'sm:grid-cols-2' : ''}`}>
        {fields.map((f) => {
          if (f.show && !f.show(values)) return null;
          const id = `f-${f.name}`;
          const wide = f.span === 2 || ['textarea', 'file', 'weekdays'].includes(f.type);
          return (
            <div key={f.name} className={wide ? 'sm:col-span-2' : ''}>
              {f.type !== 'checkbox' && (
                <label htmlFor={id} className="label">
                  {t(f.label, { defaultValue: f.label })}
                  {f.required && <span className="text-red-600"> *</span>}
                </label>
              )}
              {renderInput(f, id)}
              {f.hint && <p className="mt-1 text-xs text-slate-400">{t(f.hint, { defaultValue: f.hint })}</p>}
              {errors[f.name] && <p className="mt-1 text-xs text-red-600">{errors[f.name]}</p>}
            </div>
          );
        })}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {t(submitLabel || 'common.save', { defaultValue: submitLabel || 'Save' })}
        </button>
      </div>
    </form>
  );
}