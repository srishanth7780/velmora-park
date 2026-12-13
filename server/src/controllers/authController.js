import * as authService from '../services/authService.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import {
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
  clearRefreshCookie,
} from '../utils/tokenUtils.js';

function reqMeta(req) {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent') || '',
    requestId: req.requestId,
  };
}

export async function register(req, res) {
  const result = await authService.registerUser(req.body, reqMeta(req));
  setRefreshCookie(res, result.refreshToken);
  return ApiResponse.send(res, {
    statusCode: 201,
    message: 'Account registered successfully.',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      sessionId: result.sessionId,
    },
  });
}

export async function login(req, res) {
  const result = await authService.loginUser(req.body, reqMeta(req));
  setRefreshCookie(res, result.refreshToken);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Signed in successfully.',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      sessionId: result.sessionId,
    },
  });
}

export async function refresh(req, res) {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  try {
    const result = await authService.rotateRefreshToken(rawToken, reqMeta(req));
    setRefreshCookie(res, result.refreshToken);
    return ApiResponse.send(res, {
      statusCode: 200,
      message: 'Session tokens rotated successfully.',
      data: {
        user: result.user,
        accessToken: result.accessToken,
        sessionId: result.sessionId,
      },
    });
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req, res) {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  await authService.logoutSession(rawToken, req.user?.id || null);
  clearRefreshCookie(res);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Signed out of current session.',
    data: { loggedOut: true },
  });
}

export async function logoutAll(req, res) {
  const result = await authService.logoutAllSessions(req.user.id, reqMeta(req));
  clearRefreshCookie(res);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'All active sessions revoked.',
    data: result,
  });
}

export async function forgotPassword(req, res) {
  const result = await authService.requestPasswordReset(req.body.email, reqMeta(req));
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'If that email is registered, a single-use password reset token has been generated.',
    data: result,
  });
}

export async function resetPassword(req, res) {
  const result = await authService.resetPassword(req.body, reqMeta(req));
  clearRefreshCookie(res);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Password reset completed. Please sign in with your new password.',
    data: result,
  });
}

export async function me(req, res) {
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Authenticated profile retrieved.',
    data: { user: req.user },
  });
}
