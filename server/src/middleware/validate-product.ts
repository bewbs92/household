import type { Request, Response, NextFunction } from 'express';

const allowed = new Set(['name', 'category', 'quantity_amount', 'quantity_unit', 'quantity_grams', 'purchase_date', 'expiry_date', 'notes', 'status']);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !datePattern.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateProductBody(partial = false) {
  return (request: Request, response: Response, next: NextFunction) => {
    const body: unknown = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      response.status(400).json({ error: { code: 'INVALID_BODY', message: 'Expected a JSON object.' } });
      return;
    }
    const values = body as Record<string, unknown>;
    const keys = Object.keys(values);
    if (keys.some((key) => !allowed.has(key)) || (!partial && ['name', 'category', 'purchase_date', 'expiry_date'].some((key) => !(key in values)))) {
      response.status(400).json({ error: { code: 'INVALID_FIELDS', message: 'Product fields are missing or unknown.' } });
      return;
    }
    const errors: string[] = [];
    if ('name' in values && (typeof values.name !== 'string' || values.name.trim().length < 1 || values.name.trim().length > 120)) errors.push('name must be 1 to 120 characters');
    if ('category' in values && (typeof values.category !== 'string' || values.category.trim().length < 1 || values.category.trim().length > 60)) errors.push('category must be 1 to 60 characters');
    const hasAmount = 'quantity_amount' in values;
    const hasUnit = 'quantity_unit' in values;
    if (!partial && !hasAmount && !('quantity_grams' in values)) errors.push('quantity_amount and quantity_unit are required');
    if (hasAmount !== hasUnit) errors.push('quantity_amount and quantity_unit must be provided together');
    if (hasAmount && ('quantity_grams' in values || typeof values.quantity_amount !== 'number' || !Number.isFinite(values.quantity_amount) || values.quantity_amount <= 0 || values.quantity_amount > 99999999.99)) errors.push('quantity_amount must be a positive number and cannot be combined with quantity_grams');
    if (hasUnit && !['g', 'ml', 'pcs'].includes(String(values.quantity_unit))) errors.push('quantity_unit must be g, ml, or pcs');
    if ('quantity_grams' in values && (typeof values.quantity_grams !== 'number' || !Number.isFinite(values.quantity_grams) || values.quantity_grams <= 0 || values.quantity_grams > 99999999.99)) errors.push('quantity_grams must be a positive number');
    if ('purchase_date' in values && !validDate(values.purchase_date)) errors.push('purchase_date must be a valid YYYY-MM-DD date');
    if ('expiry_date' in values && !validDate(values.expiry_date)) errors.push('expiry_date must be a valid YYYY-MM-DD date');
    if (validDate(values.purchase_date) && validDate(values.expiry_date) && values.expiry_date < values.purchase_date) errors.push('expiry_date cannot be before purchase_date');
    if ('notes' in values && values.notes !== null && (typeof values.notes !== 'string' || values.notes.length > 1000)) errors.push('notes must be at most 1000 characters');
    if ('status' in values && !['active', 'consumed', 'discarded'].includes(String(values.status))) errors.push('status must be active, consumed, or discarded');
    if (partial && keys.length === 0) errors.push('at least one product field is required');
    if (errors.length) {
      response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Product fields are invalid.', details: errors } });
      return;
    }
    next();
  };
}
