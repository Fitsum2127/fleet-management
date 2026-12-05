import { asyncHandler, httpError } from '../utils/helpers.js';
import { todayStr } from '../utils/dates.js';
import { REPORTS, buildReport } from '../services/reportService.js';
import { sendExcel, sendPdf } from '../services/reportExport.js';

function resolveRange(q) {
  const today = todayStr();
  const from = q.from || `${today.slice(0, 7)}-01`;
  const to = q.to || today;
  if (from > to) throw httpError(422, 'errors.validation');
  return { from, to };
}

export const catalog = asyncHandler(async (req, res) => {
  res.json({
    data: Object.entries(REPORTS)
      .filter(([, def]) => def.roles.includes(req.user.role))
      .map(([key, def]) => ({ key, title: def.title, date_filter: def.dateFilter })),
  });
});

export const runReport = asyncHandler(async (req, res) => {
  const key = req.params.type;
  const def = REPORTS[key];
  if (!def) throw httpError(404, 'errors.notFound');
  if (!def.roles.includes(req.user.role)) throw httpError(403, 'errors.forbidden');

  const { from, to } = resolveRange(req.query);
  const report = await buildReport(key, from, to);
  const format = req.query.format || 'json';
  const filename = def.dateFilter ? `${key}-report-${from}_to_${to}` : `${key}-report-${todayStr()}`;

  if (format === 'xlsx') return sendExcel(res, report, filename);
  if (format === 'pdf') return sendPdf(res, report, filename, req.user.full_name);
  return res.json(report);
});