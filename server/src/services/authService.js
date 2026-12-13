import crypto from 'node:crypto';
import { User, PasswordResetToken, AuditLog } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import {
  generateAccessToken,
  generateRefreshToken,
  generateResetToken,
  sha256,
  verifyRefreshToken,
} from '../utils/tokenUtils.js';
import { env } from '../config/env.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function parseDeviceLabel(userAgent = '', explicitDevice = '') {
  if (explicitDevice) return explicitDevice;
  const ua = String(userAgent);
  if (/mobile|android|iphone/i.test(ua)) return 'Mobile Browser';
  if (/curl/i.test(ua)) return 'CLI / curl Client';
  if (/postman/i.test(ua)) return 'Postman Client';
  if (/chrome/i.test(ua)) return 'Chrome Desktop';
  if (/firefox/i.test(ua)) return 'Firefox Desktop';
  if (/safari/i.test(ua)) return 'Safari Desktop';
  return 'Web Client';
}

export async function registerUser({ name, email, password, phone = '' }, meta = {}) {
  const existing = await User.findOne({ email: email.toLowerCase() }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
  }

  const sessionId = crypto.randomUUID();
  const user = new User({
    name,
    email: email.toLowerCase(),
    passwordHash: password,
    phone,
    role: 'fan',
  });

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user, sessionId);

  user.refreshTokens = [
    {
      sessionId,
      tokenHash: sha256(refreshToken),
      previousTokenHashes: [],
      device: parseDeviceLabel(meta.userAgent),
      userAgent: meta.userAgent || '',
      ip: meta.ip || '',
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      revoked: false,
    },
  ];

  await user.save();

  await AuditLog.create({
    action: 'AUTH_REGISTER',
    severity: 'info',
    actorId: user._id,
    actorRole: user.role,
    actorEmail: user.email,
    resourceType: 'User',
    resourceId: String(user._id),
    ip: meta.ip || '',
    userAgent: meta.userAgent || '',
    requestId: meta.requestId || '',
  });

  return {
    user: user.toJSON(),
    accessToken,
    refreshToken,
    sessionId,
  };
}

export async function loginUser({ email, password, deviceName }, meta = {}) {
  const user = await User.findOne({ email: email.toLowerCase() }).select(
    '+passwordHash +failedLoginAttempts +lockUntil +refreshTokens'
  );

  if (!user || !user.isActive) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (user.isLocked()) {
    const remainingSec = Math.ceil((user.lockUntil.getTime() - Date.now()) / 1000);
    throw new AppError(
      `Account temporarily locked due to repeated failed attempts. Try again in ${Math.ceil(remainingSec / 60)} minute(s).`,
      423,
      'ACCOUNT_LOCKED',
      { retryAfterSeconds: remainingSec }
    );
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    let lockedNow = false;
    if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      user.failedLoginAttempts = 0;
      lockedNow = true;
    }
    await user.save();

    if (lockedNow) {
      await AuditLog.create({
        action: 'AUTH_ACCOUNT_LOCKED',
        severity: 'high',
        actorId: user._id,
        actorRole: user.role,
        actorEmail: user.email,
        resourceType: 'User',
        resourceId: String(user._id),
        ip: meta.ip || '',
        userAgent: meta.userAgent || '',
        requestId: meta.requestId || '',
        metadata: { cooldownMinutes: 15 },
      });
    }

    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  // Successful auth: clear lockout counters and issue new rotated session
  user.failedLoginAttempts = 0;
  user.lockUntil = null;

  const sessionId = crypto.randomUUID();
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user, sessionId);

  // Prune expired sessions and cap retained sessions at 15
  const now = Date.now();
  const activeSessions = (user.refreshTokens || []).filter(
    (s) => s.expiresAt.getTime() > now
  );
  activeSessions.push({
    sessionId,
    tokenHash: sha256(refreshToken),
    previousTokenHashes: [],
    device: parseDeviceLabel(meta.userAgent, deviceName),
    userAgent: meta.userAgent || '',
    ip: meta.ip || '',
    createdAt: new Date(),
    lastUsedAt: new Date(),
    expiresAt: new Date(now + REFRESH_TTL_MS),
    revoked: false,
  });

  user.refreshTokens = activeSessions.slice(-15);
  await user.save();

  await AuditLog.create({
    action: 'AUTH_LOGIN',
    severity: 'info',
    actorId: user._id,
    actorRole: user.role,
    actorEmail: user.email,
    resourceType: 'User',
    resourceId: String(user._id),
    ip: meta.ip || '',
    userAgent: meta.userAgent || '',
    requestId: meta.requestId || '',
    metadata: { sessionId, device: parseDeviceLabel(meta.userAgent, deviceName) },
  });

  return {
    user: user.toJSON(),
    accessToken,
    refreshToken,
    sessionId,
  };
}

/**
 * Refresh Token Rotation with Reuse Detection:
 * - If an already-rotated or revoked refresh token is presented, IMMEDIATELY revoke
 *   every active session for that user and write a high-severity AuditLog event.
 */
export async function rotateRefreshToken(rawRefreshToken, meta = {}) {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token cookie missing.', 401, 'REFRESH_TOKEN_MISSING');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError('Invalid or expired refresh token.', 401, 'REFRESH_TOKEN_INVALID');
  }

  if (decoded.type !== 'refresh' || !decoded.sub || !decoded.sid) {
    throw new AppError('Malformed refresh token claims.', 401, 'REFRESH_TOKEN_INVALID');
  }

  const user = await User.findById(decoded.sub).select('+refreshTokens');
  if (!user || !user.isActive) {
    throw new AppError('Account not found or disabled.', 401, 'ACCOUNT_INACTIVE');
  }

  const incomingHash = sha256(rawRefreshToken);
  const session = (user.refreshTokens || []).find((s) => s.sessionId === decoded.sid);

  // Detect reuse of an already-rotated token or revoked session
  const wasAlreadyRotated =
    session &&
    (session.revoked ||
      (session.tokenHash !== incomingHash &&
        (session.previousTokenHashes || []).includes(incomingHash)));

  const matchedStaleElsewhere = (user.refreshTokens || []).some(
    (s) => (s.previousTokenHashes || []).includes(incomingHash)
  );

  if (wasAlreadyRotated || matchedStaleElsewhere || !session) {
    // High-severity security response: revoke ALL sessions immediately
    user.refreshTokens = (user.refreshTokens || []).map((s) => ({
      ...s.toObject(),
      revoked: true,
    }));
    await user.save();

    await AuditLog.create({
      action: 'REFRESH_TOKEN_REUSE_DETECTED',
      severity: 'high',
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      resourceType: 'UserSession',
      resourceId: decoded.sid,
      ip: meta.ip || '',
      userAgent: meta.userAgent || '',
      requestId: meta.requestId || '',
      metadata: {
        reason: 'Previously rotated or revoked refresh token reused; all sessions revoked.',
      },
    });

    throw new AppError(
      'Security alert: refresh token reuse detected. All active sessions have been revoked. Please sign in again.',
      401,
      'REFRESH_TOKEN_REUSE_DETECTED'
    );
  }

  if (session.tokenHash !== incomingHash || session.expiresAt.getTime() <= Date.now()) {
    throw new AppError('Refresh token expired or invalid.', 401, 'REFRESH_TOKEN_EXPIRED');
  }

  // Rotate token cleanly while remembering previous hash for reuse detection
  const newAccessToken = generateAccessToken(user);
  const newRefreshToken = generateRefreshToken(user, session.sessionId);

  session.previousTokenHashes = [...(session.previousTokenHashes || []).slice(-10), session.tokenHash];
  session.tokenHash = sha256(newRefreshToken);
  session.lastUsedAt = new Date();
  session.expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  session.ip = meta.ip || session.ip;
  session.userAgent = meta.userAgent || session.userAgent;

  await user.save();

  return {
    user: user.toJSON(),
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    sessionId: session.sessionId,
  };
}

export async function logoutSession(rawRefreshToken, userId = null) {
  let targetUserId = userId;
  let targetSessionId = null;

  if (rawRefreshToken) {
    try {
      const decoded = verifyRefreshToken(rawRefreshToken);
      targetUserId = targetUserId || decoded.sub;
      targetSessionId = decoded.sid;
    } catch {
      // Ignore expired cookie on logout
    }
  }

  if (!targetUserId) return;
  const user = await User.findById(targetUserId).select('+refreshTokens');
  if (!user) return;

  if (targetSessionId) {
    for (const s of user.refreshTokens || []) {
      if (s.sessionId === targetSessionId) {
        s.revoked = true;
      }
    }
    await user.save();
  }
}

export async function logoutAllSessions(userId, meta = {}) {
  const user = await User.findById(userId).select('+refreshTokens');
  if (!user) throw new AppError('User not found.', 404, 'USER_NOT_FOUND');

  const count = (user.refreshTokens || []).filter((s) => !s.revoked).length;
  user.refreshTokens = (user.refreshTokens || []).map((s) => ({
    ...s.toObject(),
    revoked: true,
  }));
  await user.save();

  await AuditLog.create({
    action: 'AUTH_LOGOUT_ALL',
    severity: 'warning',
    actorId: user._id,
    actorRole: user.role,
    actorEmail: user.email,
    resourceType: 'UserSession',
    resourceId: String(user._id),
    ip: meta.ip || '',
    userAgent: meta.userAgent || '',
    requestId: meta.requestId || '',
    metadata: { revokedSessions: count },
  });

  return { revokedSessions: count };
}

export async function listActiveSessions(userId) {
  const user = await User.findById(userId).select('+refreshTokens').lean();
  if (!user) throw new AppError('User not found.', 404, 'USER_NOT_FOUND');

  const now = Date.now();
  return (user.refreshTokens || [])
    .filter((s) => !s.revoked && new Date(s.expiresAt).getTime() > now)
    .map((s) => ({
      sessionId: s.sessionId,
      device: s.device,
      userAgent: s.userAgent,
      ip: s.ip,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      expiresAt: s.expiresAt,
    }))
    .sort((a, b) => new Date(b.lastUsedAt) - new Date(a.lastUsedAt));
}

export async function revokeSingleSession(userId, sessionId) {
  const user = await User.findById(userId).select('+refreshTokens');
  if (!user) throw new AppError('User not found.', 404, 'USER_NOT_FOUND');

  const target = (user.refreshTokens || []).find((s) => s.sessionId === sessionId);
  if (!target) {
    throw new AppError('Session not found.', 404, 'SESSION_NOT_FOUND');
  }
  target.revoked = true;
  await user.save();
  return { sessionId, revoked: true };
}

export async function requestPasswordReset(email, meta = {}) {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    // Prevent email enumeration
    return { dispatched: true };
  }

  await PasswordResetToken.deleteMany({ userId: user._id, used: false });
  const { rawToken, tokenHash, expiresAt } = generateResetToken();

  await PasswordResetToken.create({
    userId: user._id,
    tokenHash,
    expiresAt,
    used: false,
  });

  await AuditLog.create({
    action: 'AUTH_PASSWORD_RESET_REQUESTED',
    severity: 'warning',
    actorId: user._id,
    actorRole: user.role,
    actorEmail: user.email,
    resourceType: 'User',
    resourceId: String(user._id),
    ip: meta.ip || '',
    requestId: meta.requestId || '',
  });

  return {
    dispatched: true,
    expiresAt,
    // Expose reset token only in non-production for seamless local/automated testing
    ...(env.isProd ? {} : { devResetToken: rawToken }),
  };
}

export async function resetPassword({ token, newPassword }, meta = {}) {
  const tokenHash = sha256(token);
  const resetDoc = await PasswordResetToken.findOne({
    tokenHash,
    used: false,
    expiresAt: { $gt: new Date() },
  });

  if (!resetDoc) {
    throw new AppError('Password reset token is invalid or has expired.', 400, 'INVALID_RESET_TOKEN');
  }

  const user = await User.findById(resetDoc.userId).select('+passwordHash +refreshTokens');
  if (!user) {
    throw new AppError('Associated account not found.', 404, 'USER_NOT_FOUND');
  }

  user.passwordHash = newPassword;
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.refreshTokens = (user.refreshTokens || []).map((s) => ({
    ...s.toObject(),
    revoked: true,
  }));
  await user.save();

  resetDoc.used = true;
  await resetDoc.save();

  await AuditLog.create({
    action: 'AUTH_PASSWORD_RESET_COMPLETED',
    severity: 'warning',
    actorId: user._id,
    actorRole: user.role,
    actorEmail: user.email,
    resourceType: 'User',
    resourceId: String(user._id),
    ip: meta.ip || '',
    requestId: meta.requestId || '',
  });

  return { passwordReset: true };
}
