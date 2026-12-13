import { AppError } from '../utils/AppError.js';

export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }
    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(
        `Role '${req.user.role}' is not authorized to perform this action.`,
        403,
        'FORBIDDEN'
      );
    }
    next();
  };
}
