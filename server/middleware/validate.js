import { ApiError } from './errorHandler.js';

// Validates all inputs at the API boundary per 04_AI_WORKFLOW_RULES.md — assume
// nothing from the frontend or WordPress webhook is trustworthy.
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const message = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      return next(new ApiError(400, message));
    }
    req.body = result.data;
    next();
  };
}
