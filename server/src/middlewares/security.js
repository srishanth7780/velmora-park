/**
 * Express 5-safe security sanitization middleware:
 * - Strips MongoDB NoSQL operator keys (`$` prefixes, dotted keys, `__proto__`, `constructor`, `prototype`)
 * - Protects against HTTP Parameter Pollution (flattening repeated scalar query params cleanly)
 * - Uses Object.defineProperty on `req.query` because Express 5 exposes `req.query` as a getter.
 */

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeValue(input, isQuery = false) {
  if (Array.isArray(input)) {
    // HPP protection for query params: retain last value unless explicitly whitelisted
    if (isQuery) {
      return sanitizeValue(input[input.length - 1], true);
    }
    return input.map((item) => sanitizeValue(item, false));
  }

  if (input && typeof input === 'object') {
    const clean = {};
    for (const [key, value] of Object.entries(input)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      if (key.startsWith('$') || key.includes('.')) continue;
      clean[key] = sanitizeValue(value, isQuery);
    }
    return clean;
  }

  return input;
}

export function sanitizeAndHppMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body, false);
  }

  if (req.params && typeof req.params === 'object') {
    const cleanParams = sanitizeValue(req.params, false);
    for (const k of Object.keys(req.params)) {
      delete req.params[k];
    }
    Object.assign(req.params, cleanParams);
  }

  if (req.query && typeof req.query === 'object') {
    const cleanQuery = sanitizeValue(req.query, true);
    Object.defineProperty(req, 'query', {
      value: cleanQuery,
      writable: true,
      enumerable: true,
      configurable: true,
    });
  }

  next();
}
