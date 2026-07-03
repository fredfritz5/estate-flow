function isBlank(value) {
  return value === undefined || value === null || (typeof value === 'string' && !value.trim())
}

export function validateBody({ required = [], positive = [], nonNegative = [], enums = {}, dates = [], custom } = {}) {
  return (req, res, next) => {
    const errors = []
    for (const field of required) {
      if (isBlank(req.body?.[field])) errors.push({ field, message: `${field} is required.` })
    }
    for (const field of positive) {
      if (!isBlank(req.body?.[field]) && (!Number.isFinite(Number(req.body[field])) || Number(req.body[field]) <= 0)) {
        errors.push({ field, message: `${field} must be greater than zero.` })
      }
    }
    for (const field of nonNegative) {
      if (!isBlank(req.body?.[field]) && (!Number.isFinite(Number(req.body[field])) || Number(req.body[field]) < 0)) {
        errors.push({ field, message: `${field} cannot be negative.` })
      }
    }
    for (const [field, values] of Object.entries(enums)) {
      if (!isBlank(req.body?.[field]) && !values.includes(req.body[field])) {
        errors.push({ field, message: `${field} must be one of: ${values.join(', ')}.` })
      }
    }
    for (const field of dates) {
      if (!isBlank(req.body?.[field]) && Number.isNaN(Date.parse(req.body[field]))) {
        errors.push({ field, message: `${field} must be a valid date.` })
      }
    }
    if (custom) errors.push(...custom(req.body || {}))
    if (errors.length) return res.status(400).json({ message: 'Invalid request payload.', errors })
    return next()
  }
}

