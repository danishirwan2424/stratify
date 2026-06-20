import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { useEffect } from "react";

import LandingPage from "./pages/LandingPage";
import SignupPage from "./pages/SignupPage";
import LoginPage from "./pages/LoginPage";
import Workspace from "./pages/Workspace";
import ProtectedRoute from "./components/ProtectedRoute";
import DashboardPage from "./components/dashboard/DashboardPage";
import SuperAdminPage from "./pages/SuperAdminPage";
import UserProfile from "./pages/UserProfile";

type User = {
  user_id?: string;
};

function App() {
  // ✅ Switch from localStorage to sessionStorage
  const userString = sessionStorage.getItem("user");
  let user: User | null = null;
  
  try {
    if (userString) {
      const parsed = JSON.parse(userString);
      if (typeof parsed === "object" && parsed !== null) {
        user = parsed as User;
      }
    }
  } catch (e) {
    console.error("Failed to parse user session", e);
  }

  const userId = user?.user_id;

  useEffect(() => {
    if (!userId) return;

    const interval = setInterval(() => {
      // ✅ Grab the tab-specific token
      const token = sessionStorage.getItem("token");

      fetch("http://localhost:5000/api/auth/user/activity", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // ✅ Crucial: Pass the bearer token to clear your verifyToken middleware
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ user_id: userId }),
      })
      .then(res => {
        if (!res.ok) console.warn("Activity ping rejected:", res.status);
      })
      .catch(err => console.error("Activity ping network error:", err));
    }, 60000);

    return () => clearInterval(interval);
  }, [user?.user_id]);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/login" element={<LoginPage />} />

        {/* 🔒 Protected Routes */}
        <Route
          path="/workspace"
          element={
            <ProtectedRoute>
              <Workspace />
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