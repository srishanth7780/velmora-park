import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Shield,
  Laptop,
  KeyRound,
  LogOut,
  Trash2,
  UserPlus,
  LogIn,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';

const DEMO_ACCOUNTS = [
  { role: 'Fan', email: 'fan@velmora.park', pass: 'Fan@2027!', badge: 'Book 3D Seats' },
  { role: 'Admin', email: 'admin@velmora.park', pass: 'Admin@2027!', badge: 'Full Ops + ETL' },
  { role: 'Venue Manager', email: 'manager@velmora.park', pass: 'Manager@2027!', badge: 'Analytics + Events' },
  { role: 'Gate Staff', email: 'gate@velmora.park', pass: 'Gate@2027!', badge: 'QR Scanner' },
];

export function AuthSecurityPage({ onNotify }) {
  const { user, isAuthenticated, login, register, logout, logoutAll } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = location.state?.from || '/';

  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'reset'
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sessions, setSessions] = useState([]);
  const [busy, setBusy] = useState(false);

  const loadSessions = useCallback(async () => {
    if (!isAuthenticated) {
      setSessions([]);
      return;
    }
    try {
      const res = await api.getSessions();
      setSessions(res.data?.sessions || []);
    } catch {
      // ignore
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        await login({ email: form.email, password: form.password });
        onNotify?.('Signed in with rotated JWT session.', 'success');
        navigate(redirectTarget);
      } else if (mode === 'register') {
        await register(form);
        onNotify?.('Velmora Park account created!', 'success');
        navigate(redirectTarget);
      }
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Authentication failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async (email, password) => {
    setBusy(true);
    try {
      const loggedIn = await login({ email, password, deviceName: 'Velmora Demo Browser' });
      onNotify?.(`Signed in as ${loggedIn.name} (${loggedIn.role}).`, 'success');
      if (['admin', 'venue_manager', 'gate_staff'].includes(loggedIn.role)) {
        navigate('/admin');
      } else {
        navigate(redirectTarget);
      }
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Demo login failed. Did you run npm run seed?', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.forgotPassword(resetEmail);
      if (res.data?.devResetToken) {
        setResetToken(res.data.devResetToken);
        onNotify?.('Single-use reset token generated (auto-filled in dev mode).', 'success');
      } else {
        onNotify?.('If registered, a password reset token was dispatched.', 'info');
      }
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Reset request failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.resetPassword({ token: resetToken, newPassword });
      onNotify?.('Password updated and all active sessions revoked. Please sign in.', 'success');
      setMode('login');
      setResetToken('');
      setNewPassword('');
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Password reset failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    try {
      await api.revokeSession(sessionId);
      onNotify?.('Device session revoked.', 'info');
      loadSessions();
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Could not revoke session.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div className="grid gap-8 lg:grid-cols-2">
        {/* Left: Login / Register / Password Reset */}
        <div className="rounded-2xl border border-slate-800 bg-[#081024] p-6 shadow-xl">
          <div className="flex gap-2 border-b border-slate-800 pb-4">
            {[
              { id: 'login', label: 'Sign In', icon: LogIn },
              { id: 'register', label: 'Create Account', icon: UserPlus },
              { id: 'reset', label: 'Password Reset', icon: KeyRound },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMode(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    mode === t.id
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {mode !== 'reset' ? (
            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300">Full Name</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Alex Morgan"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-[#050914] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300">Email Address</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="fan@velmora.park"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#050914] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">Password</label>
                <input
                  type="password"
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Min 8 chars, uppercase + lowercase + digit"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-[#050914] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-yellow-400 py-2.5 font-display text-xs font-extrabold tracking-wider text-slate-950 uppercase hover:bg-yellow-300 disabled:opacity-50 gold-glow"
              >
                {busy ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Register Fan Account'}
              </button>
            </form>
          ) : (
            <div className="mt-5 space-y-5">
              <form onSubmit={handleRequestReset} className="space-y-3">
                <p className="text-xs text-slate-400">
                  Step 1: Generate a single-use expiring TTL password reset token.
                </p>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Account email (e.g. fan@velmora.park)"
                  className="w-full rounded-xl border border-slate-700 bg-[#050914] px-3.5 py-2 text-xs text-white outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  Request Reset Token
                </button>
              </form>

              <form onSubmit={handleConfirmReset} className="space-y-3 border-t border-slate-800 pt-4">
                <p className="text-xs text-slate-400">
                  Step 2: Submit reset token & new password (revokes all existing refresh sessions).
                </p>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Single-use reset token"
                  className="w-full rounded-xl border border-slate-700 bg-[#050914] px-3.5 py-2 font-mono text-xs text-cyan-200 outline-none focus:border-cyan-400"
                />
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New strong password (e.g. NewPass@2027)"
                  className="w-full rounded-xl border border-slate-700 bg-[#050914] px-3.5 py-2 text-xs text-white outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-yellow-400 px-4 py-2 font-display text-xs font-bold text-slate-950 uppercase"
                >
                  Confirm Password Reset
                </button>
              </form>
            </div>
          )}

          {/* 1-Click Seeded Demo Accounts */}
          <div className="mt-6 border-t border-slate-800 pt-5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              1-Click Seeded Demo Accounts (RBAC)
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemoLogin(acc.email, acc.pass)}
                  className="rounded-xl border border-slate-800 bg-[#050914] p-3 text-left transition hover:border-cyan-400/60"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs font-bold text-white">{acc.role}</span>
                    <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-300">
                      {acc.badge}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-slate-400">{acc.email}</p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Active Device Sessions Security Manager */}
        <div className="rounded-2xl border border-slate-800 bg-[#081024] p-6 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-cyan-400" />
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Session Security & Token Rotation
                </h2>
                <p className="text-[11px] text-slate-400">
                  15m Access JWT + 7d HttpOnly Refresh Cookie with Reuse Detection
                </p>
              </div>
            </div>
          </div>

          {!isAuthenticated ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Sign in to inspect your active device sessions, IP metadata, and revoke tokens across devices.
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-xs">
                <div>
                  <p className="font-display text-sm font-bold text-white">{user.name}</p>
                  <p className="text-cyan-200">{user.email}</p>
                  <span className="mt-1 inline-block rounded bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-yellow-400 uppercase">
                    Role: {user.role}
                  </span>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={logout}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await logoutAll();
                      onNotify?.('All device sessions revoked.', 'info');
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                  >
                    Revoke All Devices
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  Active Device Sessions ({sessions.length})
                </h3>
                {sessions.map((s) => (
                  <div
                    key={s.sessionId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#050914] p-3.5 text-xs"
                  >
                    <div className="flex items-start gap-2.5">
                      <Laptop className="mt-0.5 h-4 w-4 text-cyan-400" />
                      <div>
                        <p className="font-semibold text-white">{s.device}</p>
                        <p className="text-[11px] text-slate-400">
                          IP: {s.ip || 'localhost'} · Last active {new Date(s.lastUsedAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeSession(s.sessionId)}
                      className="rounded-lg border border-rose-500/40 p-1.5 text-rose-300 hover:bg-rose-500/20"
                      title="Revoke session"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
