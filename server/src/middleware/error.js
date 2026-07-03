export function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` })
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err)
  }

  const duplicate = err.code === 'ER_DUP_ENTRY'
  const invalidReference = err.code === 'ER_NO_REFERENCED_ROW_2'
  const restrictedDelete = err.code === 'ER_ROW_IS_REFERENCED_2'
  const invalidValue = ['ER_TRUNCATED_WRONG_VALUE', 'WARN_DATA_TRUNCATED'].includes(err.code)
  const status = err.status || (duplicate ? 409 : (invalidReference || restrictedDelete || invalidValue ? 400 : 500))
  if (status === 500) console.error(err)
  if (duplicate) return res.status(status).json({ message: 'A record with the same unique value already exists.' })
  if (invalidReference) return res.status(status).json({ message: 'A referenced record does not exist.' })
  if (restrictedDelete) return res.status(status).json({ message: 'This record is still used by related records and cannot be deleted.' })
  if (invalidValue) return res.status(status).json({ message: 'One or more values are not valid for this record.' })
  const message = status === 500 ? 'Unexpected server error.' : err.message

  return res.status(status).json({ message })
}
