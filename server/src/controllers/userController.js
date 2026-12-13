import { User, AuditLog } from '../models/index.js';
import * as authService from '../services/authService.js';
import * as checkoutService from '../services/checkoutService.js';
import { ApiFeatures } from '../utils/ApiFeatures.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { AppError } from '../utils/AppError.js';

export async function getProfile(req, res) {
  const user = await User.findById(req.user.id).lean();
  if (!user) throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Profile retrieved.',
    data: { user },
  });
}

export async function updateProfile(req, res) {
  const updates = {};
  if (req.body.name !== undefined) updates.name = req.body.name;
  if (req.body.phone !== undefined) updates.phone = req.body.phone;

  const user = await User.findByIdAndUpdate(req.user.id, { $set: updates }, { new: true, runValidators: true });
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Profile updated successfully.',
    data: { user },
  });
}

export async function getActiveSessions(req, res) {
  const sessions = await authService.listActiveSessions(req.user.id);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Active sessions retrieved.',
    data: { sessions },
  });
}

export async function revokeSession(req, res) {
  const result = await authService.revokeSingleSession(req.user.id, req.params.sessionId);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Session revoked.',
    data: result,
  });
}

export async function getOrderHistory(req, res) {
  const orders = await checkoutService.getUserOrders(req.user._id);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Order history retrieved.',
    data: { orders },
  });
}

export async function listUsers(req, res) {
  const features = new ApiFeatures(User, req.query, {}, {
    allowedFilters: ['role', 'isActive'],
    allowedSortFields: ['createdAt', 'name', 'email', 'role'],
    defaultSort: { createdAt: -1 },
  })
    .filter()
    .sort()
    .selectFields()
    .paginate();

  const { items, meta } = await features.execute();
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Users listed.',
    data: { users: items },
    meta,
  });
}

export async function updateUserRole(req, res) {
  const { userId } = req.params;
  const { role, isActive } = req.body;
  const update = { role };
  if (isActive !== undefined) update.isActive = isActive;

  const user = await User.findByIdAndUpdate(userId, { $set: update }, { new: true, runValidators: true });
  if (!user) throw new AppError('User not found.', 404, 'USER_NOT_FOUND');

  await AuditLog.create({
    action: 'USER_ROLE_UPDATED',
    severity: 'warning',
    actorId: req.user._id,
    actorRole: req.user.role,
    actorEmail: req.user.email,
    resourceType: 'User',
    resourceId: String(user._id),
    requestId: req.requestId || '',
    metadata: { newRole: role, isActive: user.isActive },
  });

  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'User role updated.',
    data: { user },
  });
}
