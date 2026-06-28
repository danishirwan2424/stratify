import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ReactNode, useEffect } from "react";
import { jwtDecode } from "jwt-decode";

interface Props {
  children: ReactNode;
}

export default function ProtectedRoute({ children }: Props) {
  useLocation(); // forces re-evaluation on route change
  const navigate = useNavigate();

  const token = sessionStorage.getItem("token");
  const user = sessionStorage.getItem("user");

  // ✅ Continuously monitor session while user is on the page
  useEffect(() => {
    const checkSession = () => {
      const currentToken = sessionStorage.getItem("token");
      const currentUser = sessionStorage.getItem("user");

      // No session at all
      if (!currentToken || !currentUser) {
        navigate("/login", { replace: true });
        return;
      }

      // Token expired
      try {
        const decoded: any = jwtDecode(currentToken);
        if (decoded.exp * 1000 < Date.now()) {
          sessionStorage.removeItem("token");
          sessionStorage.removeItem("user");
          navigate("/login", { replace: true });
        }
      } catch {
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");
        navigate("/login", { replace: true });
      }
    };

    // Check immediately on mount
    checkSession();

    // Then check every 60 seconds
    const interval = setInterval(checkSession, 60000);
    return () => clearInterval(interval);
  }, [navigate]);

  // Synchronous guard for initial render
  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  try {
    const decoded: any = jwtDecode(token);
    if (decoded.exp * 1000 < Date.now()) {
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");
      return <Navigate to="/login" replace />;
    }
    return <>{children}</>;
  } catch {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    return <Navigate to="/login" replace />;
  }
}