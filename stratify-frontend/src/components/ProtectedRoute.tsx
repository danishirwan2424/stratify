import { Navigate } from "react-router-dom";
import { ReactNode } from "react";
import { jwtDecode } from "jwt-decode";

interface Props {
  children: ReactNode;
}

export default function ProtectedRoute({ children }: Props) {
  // ✅ Switch from localStorage to sessionStorage
  const token = sessionStorage.getItem("token");

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  try {
    const decoded: any = jwtDecode(token);

    // check expiry
    if (decoded.exp * 1000 < Date.now()) {
      sessionStorage.removeItem("token"); // ✅ Switch to sessionStorage
      sessionStorage.removeItem("user");  // ✅ Clean up user data too
      return <Navigate to="/login" replace />;
    }

    return children;

  } catch (err) {
    sessionStorage.removeItem("token"); // ✅ Switch to sessionStorage
    sessionStorage.removeItem("user");  // ✅ Clean up user data too
    return <Navigate to="/login" replace />;
  }
}