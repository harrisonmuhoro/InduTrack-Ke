import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function getHomeRouteForRole(role) {
  switch (role) {
    case 'company':
      return '/company-manager';
    case 'company_supervisor':
      return '/company';
    case 'academic_supervisor':
    case 'institution_supervisor':
      return '/supervisor';
    case 'institution_admin':
      return '/institution';
    case 'super_admin':
      return '/superadmin';
    case 'student':
      return '/student';
    default:
      return '/login';
  }
}

export default function RoleRouteGuard({ allowedRoles, children }) {
  const { user, role, roles = [], loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)] text-on-surface-variant">
        <div className="flex items-center gap-3 text-sm font-medium">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <span>Verifying session...</span>
        </div>
      </div>
    );
  }

  if (!user || !role) {
    return <Navigate to="/login" replace />;
  }

  const hasAllowedRole = Array.isArray(allowedRoles)
    ? allowedRoles.some(allowedRole => allowedRole === role || roles.includes(allowedRole))
    : true;

  if (!hasAllowedRole) {
    return <Navigate to={getHomeRouteForRole(role)} replace />;
  }

  return children;
}
