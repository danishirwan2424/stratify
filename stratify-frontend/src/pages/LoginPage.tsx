import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import dashboardImg from "../assets/STRATIFY_2.svg";

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

const handleLogin = async (e) => {
  e.preventDefault();

  const res = await fetch("http://localhost:5000/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
    }),
  });

  const data = await res.json();

  if (res.ok) {
    sessionStorage.removeItem("user");
    sessionStorage.setItem("user", JSON.stringify(data.user));
    sessionStorage.setItem("token", data.token);

    const role = data.user.role;

    if (role === "superadmin") {
      navigate("/superadmin");
    } else {
      navigate("/workspace");
      window.location.reload();
    } 
  }
};

  const handleGoogleLogin = () => {
    alert("Google login clicked");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-tr from-purple-700 via-indigo-900 to-blue-900 px-4">

      <Helmet>
        <title>Login — Stratify</title>
      </Helmet>

      <div className="w-full max-w-md bg-gray-900 rounded-2xl shadow-2xl p-8 relative overflow-hidden">
        {/* Decorative Glow */}
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-purple-600 opacity-30 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-indigo-500 opacity-30 rounded-full blur-3xl pointer-events-none"></div>

        {/* Logo */}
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

        {/* Google Icon Button */}
        {/* <button
          onClick={handleGoogleLogin}
          className="w-12 h-12 mt-4 bg-white rounded-full flex items-center justify-center hover:scale-105 transform transition"
        >
          {/* Google SVG Icon 
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 533.5 544.3" width="24" height="24">
            <path fill="#4285F4" d="M533.5 278.4c0-18.3-1.5-36-4.3-53.3H272v100.9h147.2c-6.3 33.7-25 62.3-53.3 81.5v67h86.2c50.5-46.5 81.4-115.4 81.4-196.1z"/>
            <path fill="#34A853" d="M272 544.3c72.9 0 134-24.1 178.6-65.3l-86.2-67c-24 16.1-54.9 25.7-92.4 25.7-70.9 0-131-47.8-152.6-111.7h-89v69.9C77.1 475 168.6 544.3 272 544.3z"/>
            <path fill="#FBBC05" d="M119.4 296.9c-10.7-31.3-10.7-65.6 0-96.9V130h-89C8.6 179.5 0 227.5 0 278.4s8.6 98.9 30.4 148l89-69.5z"/>
            <path fill="#EA4335" d="M272 107.7c38.9 0 73.8 13.3 101.4 39.5l76-76C404.5 24.1 343.4 0 272 0 168.6 0 77.1 69.3 30.4 174.4l89 69.9C141 155.5 201.1 107.7 272 107.7z"/>
          </svg>
        </button>  */}

        {/* Back Button */}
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