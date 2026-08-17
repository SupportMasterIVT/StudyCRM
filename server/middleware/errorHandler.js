import { fail } from '../utils/response.js';

export class ApiError extends Error {
  constructor(status, message, data = null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export function notFoundHandler(req, res) {
  return fail(res, 404, `Not found: ${req.method} ${req.originalUrl}`);
}

// Centralized error middleware — controllers throw/pass errors via next(err),
// per the "no ad hoc per-route error responses" rule in 03_CODE_STANDARDS.md.
export function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) {
    console.error(err);
  }
  return fail(res, status, err.message || 'Internal server error', err.data ?? null);
}
