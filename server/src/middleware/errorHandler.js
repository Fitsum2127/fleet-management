export function notFound(req, res) {
  res.status(404).json({ message: 'errors.notFound' });
}

export function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'errors.validation' });
  if (err.name === 'MulterError') {
    return res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? 'errors.fileTooLarge' : 'errors.fileType' });
  }
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'errors.duplicate' });
  if (err.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ message: 'errors.invalidReference' });
  if (err.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ message: 'errors.inUse' });
  if (err.code === 'ER_DATA_TOO_LONG' || err.code === 'ER_TRUNCATED_WRONG_VALUE' || err.code === 'ER_WARN_DATA_OUT_OF_RANGE') {
    return res.status(400).json({ message: 'errors.validation' });
  }
  if (err.status) return res.status(err.status).json({ message: err.message });
  console.error(err);
  res.status(500).json({ message: 'errors.serverError' });
}