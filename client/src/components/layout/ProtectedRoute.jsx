import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';

export function ProtectedRoute({ children, roles = null }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Access Restricted</h2>
        <p className="mt-2 text-sm text-slate-400">
          Your role (<span className="text-cyan-300">{user.role}</span>) does not have permission for this operations console.
          Sign in with an Admin, Venue Manager, or Gate Staff demo account on the Auth page.
        </p>
      </div>
    );
  }

  return children;
}
