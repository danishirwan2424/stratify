import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";

import LandingPage from "./pages/LandingPage";
import SignupPage from "./pages/SignupPage";
import LoginPage from "./pages/LoginPage";
import WorkspaceDashboard from "./pages/WorkspaceDashboard";
import ProtectedRoute from "./components/ProtectedRoute";
import DashboardPage from "./components/dashboard/DashboardPage";
import SuperAdminPage from "./pages/SuperAdminPage";
import UserProfile from "./pages/UserProfile";

type User = {
  user_id?: string;
};

function App() {
  // ✅ Read inside state so it stays reactive
  const [userId, setUserId] = useState<string | undefined>(() => {
    try {
      const parsed = JSON.parse(sessionStorage.getItem("user") || "null");
      return parsed?.user_id;
    } catch {
      return undefined;
    }
  });

  // ✅ Listen for session changes across the app (logout, login page wipe)
  useEffect(() => {
    const syncUser = () => {
      try {
        const parsed = JSON.parse(sessionStorage.getItem("user") || "null");
        setUserId(parsed?.user_id);
      } catch {
        setUserId(undefined);
      }
    };

    // Fire on storage events (cross-tab) and on page focus (same-tab navigation)
    window.addEventListener("storage", syncUser);
    window.addEventListener("focus", syncUser);

    return () => {
      window.removeEventListener("storage", syncUser);
      window.removeEventListener("focus", syncUser);
    };
  }, []);

  // ✅ Activity ping — now stops automatically when userId clears
  useEffect(() => {
    if (!userId) return;

    const interval = setInterval(() => {
      const token = sessionStorage.getItem("token");
      if (!token) return; // Extra safety — don't ping if token is gone

      fetch("http://localhost:5000/api/auth/user/activity", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify({ user_id: userId }),
      })
        .then((res) => {
          if (!res.ok) console.warn("Activity ping rejected:", res.status);
        })
        .catch((err) => console.error("Activity ping network error:", err));
    }, 60000);

    return () => clearInterval(interval);
  }, [userId]);

  return (
    <Router>
      <Toaster position="top-right" richColors closeButton duration={3000}/>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/app"
          element={
            <ProtectedRoute>
              <WorkspaceDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/dashboard/:id"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/superadmin"
          element={
            <ProtectedRoute>
              <SuperAdminPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <UserProfile />
            </ProtectedRoute>
          }
        />
      </Routes>
    </Router>
  );
}

export default App;