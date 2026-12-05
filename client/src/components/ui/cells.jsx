import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge.jsx';
import { formatDate, formatDateTime, formatTime, money, num } from '../../utils/format.js';
import { localName } from '../../utils/helpers.js';

const empty = <span className="text-slate-400">—</span>;

// Column types: text (default), date, datetime, time, money, number, bool, status, i18n (needs `prefix`), local (uses *_am)
export function renderCell(col, row, ctx) {
  const value = col.accessor ? col.accessor(row) : row[col.key];
  const missing = value === null || value === undefined || value === '';
  let content;

  switch (col.type) {
    case 'date': content = missing ? empty : formatDate(value); break;
    case 'datetime': content = missing ? empty : formatDateTime(value); break;
    case 'time': content = missing ? empty : formatTime(value); break;
    case 'money': content = missing ? empty : money(value); break;
    case 'number': content = missing ? empty : num(value, col.digits ?? 2); break;
    case 'bool': content = value ? ctx.t('common.yes') : ctx.t('common.no'); break;
    case 'status': content = missing ? empty : <StatusBadge status={value} prefix={col.prefix} />; break;
    case 'i18n': content = missing ? empty : ctx.t(`${col.prefix}.${value}`, { defaultValue: String(value) }); break;
    case 'local': content = localName(row, col.key, ctx.lang) || empty; break;
    default: content = missing ? empty : String(value);
  }

  if (col.link && !missing) {
    const to = col.link(row);
    if (to) {
      content = (
        <Link to={to} className="font-medium text-blue-700 hover:underline dark:text-blue-400">
          {content}
        </Link>
      );
    }
  }

  if (col.sub) {
    const sub = col.sub(row, ctx);
    if (sub) {
      content = (
        <div>
          {content}
          <p className="text-xs text-slate-400">{sub}</p>
        </div>
      );
    }
  }
  return content;
}