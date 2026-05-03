import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { useEffect } from "react";

import LandingPage from "./pages/LandingPage";
import SignupPage from "./pages/SignupPage";
import LoginPage from "./pages/LoginPage";
import Workspace from "./pages/Workspace";
import ProtectedRoute from "./components/ProtectedRoute";
import DashboardPage from "./components/dashboard/DashboardPage";
import SuperAdminPage from "./pages/SuperAdminPage";

function App() {

const user = JSON.parse(localStorage.getItem("user") || "{}");

useEffect(() => {
  if (!user.user_id) return;

  const interval = setInterval(() => {
    fetch("http://localhost:5000/api/auth/user/activity", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ user_id: user.user_id }),
    });
  }, 60000);

  return () => clearInterval(interval);
}, [user.user_id]);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/login" element={<LoginPage />} />

        {/* 🔒 Protected Route */}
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
      </Routes>
    </Router>
  );
}

export default App;