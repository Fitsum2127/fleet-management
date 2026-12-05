export function getPaging(req, { defaultLimit = 10, maxLimit = 100 } = {}) {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || defaultLimit, 1), maxLimit);
  return { page, limit, offset: (page - 1) * limit };
}

export function paged(rows, total, { page, limit }) {
  return {
    data: rows,
    meta: { total, page, limit, pages: Math.max(Math.ceil(total / limit), 1) },
  };
}

export function whereClause(conditions) {
  return conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
}