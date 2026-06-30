import { Navigate } from "react-router-dom";
import { ReactNode } from "react";
import { jwtDecode } from "jwt-decode";

interface Props {
  children: ReactNode;
}

export default function ProtectedRoute({ children }: Props) {
  const token = sessionStorage.getItem("token");
  const user = sessionStorage.getItem("user");

  if (import.meta.env.DEV) {
    console.log("DEBUG PROTECTED ROUTE:", { token, user });
  }

  if (!token || !user) {
    if (import.meta.env.DEV) {
      console.warn("Bounced: Missing token or user structure.");
    }
    return <Navigate to="/login" replace />;
  }

  try {
    const decoded: any = jwtDecode(token);

    if (import.meta.env.DEV) {
      console.log(
        "Decoded Token Exp:",
        decoded.exp * 1000,
        "Current Time:",
        Date.now()
      );
    }

    if (decoded.exp * 1000 < Date.now()) {
      if (import.meta.env.DEV) {
        console.warn("Bounced: Token is expired.");
      }
      return <Navigate to="/login" replace />;
    }

    return <>{children}</>;
  } catch (error) {
    if (import.meta.env.DEV) {
      console.error("Bounced: jwtDecode crashed with error:", error);
    }
    return <Navigate to="/login" replace />;
  }
}