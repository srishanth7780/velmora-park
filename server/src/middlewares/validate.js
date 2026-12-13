import { AppError } from '../utils/AppError.js';

function formatZodIssues(issues, location) {
  return issues.map((issue) => ({
    location,
    field: issue.path.join('.') || location,
    message: issue.message,
    code: issue.code,
  }));
}

/**
 * Strict Zod validation middleware for req.body, req.query, and req.params.
 * Strips unknown fields via Zod object schemas and returns structured 422 field-level error payloads.
 */
export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    const errors = [];

    if (params) {
      const result = params.safeParse(req.params);
      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues, 'params'));
      } else {
        for (const k of Object.keys(req.params)) delete req.params[k];
        Object.assign(req.params, result.data);
      }
    }

    if (query) {
      const result = query.safeParse(req.query);
      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues, 'query'));
      } else {
        Object.defineProperty(req, 'query', {
          value: result.data,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      }
    }

    if (body) {
      const result = body.safeParse(req.body);
      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues, 'body'));
      } else {
        req.body = result.data;
      }
    }

    if (errors.length > 0) {
      throw new AppError('Validation failed. Please check the submitted fields.', 422, 'VALIDATION_ERROR', errors);
    }

    next();
  };
}
