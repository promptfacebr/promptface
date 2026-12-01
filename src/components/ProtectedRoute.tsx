import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-6" role="status" aria-label="Carregando...">
        <div className="space-y-2.5">
          <div className="h-3.5 w-36 skeleton-text" />
          <div className="h-8 w-64 rounded-xl skeleton-violet" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((slot) => (
            <div
              key={slot}
              className="h-56 rounded-2xl skeleton-violet border border-slate-300/80 dark:border-white/10"
              style={{ animationDelay: `${slot * 110}ms` }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  if (requireAdmin && user.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
