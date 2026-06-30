import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ReactNode, useEffect } from "react";
import { jwtDecode } from "jwt-decode";

interface Props {
  children: ReactNode;
}

export default function ProtectedRoute({ children }: Props) {
  const token = sessionStorage.getItem("token");
  const user = sessionStorage.getItem("user");

  console.log("DEBUG PROTECTED ROUTE:", { token, user });

  if (!token || !user) {
    console.warn("Bounced: Missing token or user structure.");
    return <Navigate to="/login" replace />;
  }

  try {
    const decoded: any = jwtDecode(token);
    console.log("Decoded Token Exp:", decoded.exp * 1000, "Current Time:", Date.now());
    
    if (decoded.exp * 1000 < Date.now()) {
      console.warn("Bounced: Token is expired.");
      return <Navigate to="/login" replace />;
    }
    return <>{children}</>;
  } catch (error) {
    console.error("Bounced: jwtDecode crashed with error:", error);
    return <Navigate to="/login" replace />;
  }
}