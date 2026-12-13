import { User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/tokenUtils.js';

export async function authenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Provide Bearer access token.', 401, 'UNAUTHORIZED');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication token missing.', 401, 'UNAUTHORIZED');
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Access token expired.', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Invalid access token.', 401, 'INVALID_TOKEN');
  }

  if (decoded.type !== 'access') {
    throw new AppError('Invalid token type.', 401, 'INVALID_TOKEN');
  }

  const user = await User.findById(decoded.sub).select('name email role passwordChangedAt isActive');
  if (!user || !user.isActive) {
    throw new AppError('Account no longer active or not found.', 401, 'ACCOUNT_INACTIVE');
  }

  if (user.changedPasswordAfter(decoded.iat)) {
    throw new AppError(
      'Password was recently changed. Please sign in again.',
      401,
      'PASSWORD_CHANGED'
    );
  }

  req.user = {
    id: String(user._id),
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  next();
}

export async function optionalAuth(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  try {
    const decoded = verifyAccessToken(authHeader.slice(7).trim());
    if (decoded.type === 'access') {
      const user = await User.findById(decoded.sub).select('name email role passwordChangedAt isActive');
      if (user && user.isActive && !user.changedPasswordAfter(decoded.iat)) {
        req.user = {
          id: String(user._id),
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      }
    }
  } catch {
    // Ignore expired/invalid optional auth tokens on public routes
  }
  next();
}
