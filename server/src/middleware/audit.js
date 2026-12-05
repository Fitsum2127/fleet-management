import { logAudit } from '../utils/audit.js';

// Controllers set res.locals.audit = { action, entity, entityId, oldValues, newValues }.
// After a successful response, this middleware writes it to audit_logs.
export function auditMiddleware(req, res, next) {
  res.on('finish', () => {
    const a = res.locals.audit;
    if (!a || res.statusCode >= 400) return;
    logAudit({ req, ...a });
  });
  next();
}