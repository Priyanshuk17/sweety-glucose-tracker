import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute({ allowedRoles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="loading-state">Loading your Sweety journal…</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role || 'patient')) {
    return <Navigate to={user.role === 'doctor' ? '/doctor' : '/'} replace />;
  }

  return <Outlet />;
}
