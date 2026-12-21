import { Navigate, Outlet } from 'react-router-dom';
import { useAuth, UserRole } from '../hooks/useAuth';
import { Skeleton } from '../components/UI';

export function ProtectedRoute({ allowedRoles }: { allowedRoles?: UserRole[] }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-10 space-y-4">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const redirectMap: Record<UserRole, string> = {
      ADMIN: '/admin',
      INSTRUCTOR: '/instructor',
      STUDENT: '/student',
    };
    return <Navigate to={redirectMap[user.role]} replace />;
  }

  return <Outlet />;
}
