import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import dashboardImg from "../assets/STRATIFY_2.svg";

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // 🔥 Single useEffect: wipe session + trap forward navigation
  useEffect(() => {
    // Nuke session the moment user lands on login — forward nav will be blocked
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    sessionStorage.clear();

    // Push sentinel state so back/forward button fires popstate
    window.history.pushState(null, "", window.location.href);

    const handlePopState = () => {
      // Session is already cleared, just keep trapping
      window.history.pushState(null, "", window.location.href);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

const handleLogin = async (e) => {
  e.preventDefault();

  const res = await fetch("http://localhost:5000/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  const data = await res.json();

  console.log(res.status);
  console.log(data);

  if (!res.ok) {
    alert(data.message);
    return;
  }

  if (!data.user) {
    console.error("Backend did not return a user object.");
    return;
  }

  sessionStorage.setItem("user", JSON.stringify(data.user));
  sessionStorage.setItem("token", data.token);

  if (
    data.user.role === "superadmin" ||
    data.user.role === "admin"
  ) {
    navigate("/superadmin", { replace: true });
  } else {
    navigate("/workspace", { replace: true });
  }
};

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-tr from-purple-700 via-indigo-900 to-blue-900 px-4">
      <Helmet>
        <title>Login — Stratify</title>
      </Helmet>

      <div className="w-full max-w-md bg-gray-900 rounded-2xl shadow-2xl p-8 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-purple-600 opacity-30 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-indigo-500 opacity-30 rounded-full blur-3xl pointer-events-none"></div>

        <div className="flex justify-center mb-4">
          <img src={dashboardImg} alt="Stratify" style={{ width: "30%", objectFit: "contain" }} />
        </div>

        <h2 className="text-3xl font-bold text-white text-center mb-3">Welcome Back</h2>
        <p className="text-gray-300 text-center mb-4">Log in to your Stratify account</p>

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="block text-gray-300 mb-2" htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
              className="w-full px-4 py-3 rounded-xl bg-gray-800 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-gray-300 mb-2" htmlFor="password">Password</label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="********"
                className="w-full px-4 py-3 rounded-xl bg-gray-800 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 bg-gradient-to-r from-purple-500 via-indigo-600 to-blue-500 rounded-xl text-white font-bold text-lg hover:scale-105 transform transition"
          >
            Log In
          </button>
        </form>

        <button
          onClick={() => navigate("/")}
          className="w-full mt-4 py-3 border border-indigo-400 text-indigo-400 rounded-xl font-semibold hover:bg-indigo-400 hover:text-white transition"
        >
          ← Back
        </button>

        <p className="text-gray-400 text-center mt-6 text-sm">
          Don't have an account?{" "}
          <a onClick={() => navigate("/signup")} className="text-indigo-400 hover:text-indigo-200 font-semibold cursor-pointer">
            Sign Up
          </a>
        </p>
      </div>
    </div>
  );
}