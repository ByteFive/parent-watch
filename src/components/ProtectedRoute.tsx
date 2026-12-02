import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth, type UserRole } from "../contexts/AuthContext";

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
}

export default function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, loading, authError, checkAuth } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-primary font-medium">Verificando sessão...</div>;
  }

  if (authError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="font-semibold">Não foi possível verificar sua sessão.</p>
        <p className="text-sm text-neutral">{authError}</p>
        <button
          className="rounded-xl bg-primary px-5 py-3 text-white"
          onClick={() => void checkAuth().catch(() => undefined)}
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={user.role === "child" ? "/ajustes" : "/"} replace />;
  }

  return <Outlet />;
}
