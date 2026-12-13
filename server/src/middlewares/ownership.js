import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';

/**
 * Resource-level ownership guard.
 * Verifies that the authenticated user owns the target document unless their role is in `bypassRoles`.
 * Attaches the fetched document to `req.ownedResource` to avoid redundant lookups.
 */
export function checkOwnership(
  Model,
  { paramKey = 'id', ownerField = 'userId', bypassRoles = ['admin'] } = {}
) {
  return async (req, _res, next) => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    const resourceId = req.params[paramKey];
    if (!mongoose.Types.ObjectId.isValid(resourceId)) {
      throw new AppError(`Invalid resource identifier for ${paramKey}.`, 400, 'INVALID_ID');
    }

    const doc = await Model.findById(resourceId);
    if (!doc) {
      throw new AppError(`${Model.modelName} not found.`, 404, 'NOT_FOUND');
    }

    const ownerId = doc[ownerField] ? String(doc[ownerField]) : null;
    const isOwner = ownerId === req.user.id;
    const canBypass = bypassRoles.includes(req.user.role);

    if (!isOwner && !canBypass) {
      throw new AppError(
        `You do not have permission to access this ${Model.modelName.toLowerCase()}.`,
        403,
        'FORBIDDEN_RESOURCE'
      );
    }

    req.ownedResource = doc;
    next();
  };
}
