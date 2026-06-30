import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.message || "That email and password don't match.");
        return;
      }

      if (!data.user) {
        setError("Something unexpected came back from the server. Try again.");
        return;
      }

      sessionStorage.setItem("user", JSON.stringify(data.user));
      sessionStorage.setItem("token", data.token);

      const isAdmin = data.user.role === "superadmin" || data.user.role === "admin";
      navigate(isAdmin ? "/superadmin" : "/app", { replace: true });
    } catch (err) {
      console.error("Login failed:", err);
      setError("Couldn't reach Stratify. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="strata-page">
      <Helmet>
        <title>Log in — Stratify</title>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </Helmet>

      <style>{`
        :root {
          --ink: #0A0E14;
          --panel: #11161D;
          --strata-1: #1E2A33;
          --strata-2: #2F4858;
          --strata-3: #4D7C8A;
          --amber: #D9A05B;
          --signal: #5EEAD4;
          --paper: #F2EFE9;
          --muted: #8A93A0;
        }

        html, body, #root {
          height: 100%;
          margin: 0;
        }

        .strata-page {
          height: 100vh;
          height: 100dvh;
          width: 100%;
          display: flex;
          background: var(--ink);
          font-family: 'IBM Plex Sans', sans-serif;
          color: var(--paper);
          overflow: hidden;
        }

        .strata-visual {
          position: relative;
          flex: 1.1;
          overflow: hidden;
          display: none;
          background: var(--ink);
        }

        @media (min-width: 900px) {
          .strata-visual { display: block; }
        }

        .strata-band {
          position: absolute;
          left: -10%;
          width: 120%;
          height: 16%;
        }

        .strata-eyebrow {
          position: absolute;
          top: clamp(20px, 5vh, 48px);
          left: 56px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px;
          letter-spacing: 0.18em;
          text-transform: uppercase;
          color: var(--muted);
        }

        .strata-wordmark {
          position: absolute;
          bottom: clamp(24px, 6vh, 56px);
          left: 56px;
          right: 56px;
          font-family: 'Space Grotesk', sans-serif;
          font-size: clamp(20px, 2.6vw, 28px);
          font-weight: 600;
          color: var(--paper);
        }

        .strata-tagline {
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 15px;
          font-weight: 400;
          color: var(--muted);
          margin-top: 8px;
          max-width: 360px;
        }

        .signal-path {
          stroke-dasharray: 900;
          stroke-dashoffset: 900;
          animation: draw-signal 2.2s cubic-bezier(.45,.05,.25,1) 0.3s forwards;
        }

        .signal-dot {
          opacity: 0;
          animation: fade-in 0.5s ease forwards 2.3s;
        }

        @keyframes draw-signal {
          to { stroke-dashoffset: 0; }
        }
        @keyframes fade-in {
          to { opacity: 1; }
        }

        .kpi-chip {
          position: absolute;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.04em;
          background: rgba(10, 14, 20, 0.55);
          border: 1px solid rgba(94, 234, 212, 0.25);
          color: var(--signal);
          padding: 6px 10px;
          border-radius: 3px;
          opacity: 0;
          animation: chip-in 0.6s ease forwards;
          backdrop-filter: blur(2px);
        }
        @keyframes chip-in {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .strata-form-side {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: clamp(16px, 4vh, 32px) 24px;
          min-height: 0;
          overflow: hidden;
        }

        .strata-card {
          width: 100%;
          max-width: 380px;
          max-height: 100%;
        }

        .strata-card h1 {
          font-family: 'Space Grotesk', sans-serif;
          font-size: clamp(22px, 3.4vh, 30px);
          font-weight: 600;
          margin: 0 0 6px 0;
          color: var(--paper);
        }

        .strata-card .sub {
          font-size: 14px;
          color: var(--muted);
          margin-bottom: clamp(16px, 3.2vh, 32px);
        }

        .field-label {
          display: block;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: var(--muted);
          margin-bottom: 8px;
        }

        .field-wrap {
          margin-bottom: clamp(14px, 2.6vh, 22px);
        }

        .strata-input {
          width: 100%;
          background: transparent;
          border: none;
          border-bottom: 1.5px solid #2A323D;
          color: var(--paper);
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 15px;
          padding: 8px 2px 10px 2px;
          outline: none;
          transition: border-color 0.2s ease;
        }

        .strata-input::placeholder { color: #4A525E; }

        .strata-input:focus {
          border-bottom-color: var(--signal);
        }

        .pw-row {
          position: relative;
        }

        .pw-toggle {
          position: absolute;
          right: 2px;
          top: 6px;
          background: none;
          border: none;
          color: var(--muted);
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.06em;
          cursor: pointer;
        }
        .pw-toggle:hover { color: var(--signal); }
        .pw-toggle:focus-visible { outline: 2px solid var(--signal); outline-offset: 2px; }

        .error-banner {
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 13px;
          color: #E89A8A;
          background: rgba(232, 90, 90, 0.08);
          border: 1px solid rgba(232, 90, 90, 0.3);
          border-left: 3px solid #E85A5A;
          padding: 10px 14px;
          margin-bottom: 22px;
          border-radius: 2px;
        }

        .btn-primary {
          width: 100%;
          padding: 13px;
          background: var(--signal);
          color: #06201C;
          border: none;
          border-radius: 3px;
          font-family: 'IBM Plex Sans', sans-serif;
          font-weight: 600;
          font-size: 15px;
          cursor: pointer;
          transition: filter 0.15s ease, transform 0.1s ease;
        }
        .btn-primary:hover:not(:disabled) { filter: brightness(1.08); }
        .btn-primary:active:not(:disabled) { transform: scale(0.99); }
        .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
        .btn-primary:focus-visible { outline: 2px solid var(--signal); outline-offset: 3px; }

        .btn-secondary {
          width: 100%;
          margin-top: 12px;
          padding: 12px;
          background: transparent;
          border: 1px solid #2A323D;
          color: var(--muted);
          border-radius: 3px;
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 14px;
          cursor: pointer;
          transition: border-color 0.15s ease, color 0.15s ease;
        }
        .btn-secondary:hover { border-color: var(--signal); color: var(--paper); }
        .btn-secondary:focus-visible { outline: 2px solid var(--signal); outline-offset: 2px; }

        .signup-line {
          margin-top: clamp(14px, 3vh, 28px);
          font-size: 13px;
          color: var(--muted);
          text-align: center;
        }
        .signup-link {
          background: none;
          border: none;
          color: var(--signal);
          font-weight: 500;
          cursor: pointer;
          text-decoration: underline;
          text-underline-offset: 3px;
          font-size: 13px;
        }
        .signup-link:focus-visible { outline: 2px solid var(--signal); outline-offset: 2px; }

        @media (prefers-reduced-motion: reduce) {
          .signal-path, .signal-dot, .kpi-chip {
            animation: none !important;
            opacity: 1 !important;
            stroke-dashoffset: 0 !important;
          }
        }
      `}</style>

      {/* LEFT: the strata-to-signal visual — the thesis of the product */}
      <div className="strata-visual">
        <svg width="100%" height="100%" viewBox="0 0 600 800" preserveAspectRatio="none" aria-hidden="true">
          <rect width="600" height="800" fill="var(--ink)" />
          <rect y="0" width="600" height="160" fill="#161D24" />
          <rect y="160" width="600" height="140" fill="var(--strata-1)" />
          <rect y="300" width="600" height="130" fill="var(--strata-2)" />
          <rect y="430" width="600" height="120" fill="var(--strata-3)" opacity="0.85" />
          <rect y="550" width="600" height="130" fill="var(--strata-2)" opacity="0.7" />
          <rect y="680" width="600" height="120" fill="#162028" />

          {/* sediment flecks = raw, unstructured data points */}
          {Array.from({ length: 26 }).map((_, i) => (
            <circle
              key={i}
              cx={(i * 53 + 30) % 580 + 10}
              cy={120 + ((i * 97) % 620)}
              r={i % 5 === 0 ? 2.4 : 1.3}
              fill="var(--amber)"
              opacity={0.35}
            />
          ))}

          {/* the signal: one continuous trend rising up through the layers */}
          <path
            className="signal-path"
            d="M 40 720 C 140 660, 120 560, 220 510 C 320 460, 280 360, 380 300 C 460 250, 430 170, 540 90"
            fill="none"
            stroke="var(--signal)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle className="signal-dot" cx="540" cy="90" r="5" fill="var(--signal)" />
        </svg>

        <div className="strata-eyebrow">STRATIFY — DATA ANALYTICS</div>

        <div className="kpi-chip" style={{ top: "20%", left: "10%", animationDelay: "1.1s" }}>
          REVENUE ▲ 12.4%
        </div>
        <div className="kpi-chip" style={{ top: "42%", right: "12%", animationDelay: "1.5s" }}>
          CHURN ▼ 2.1%
        </div>
        <div className="kpi-chip" style={{ top: "63%", left: "16%", animationDelay: "1.9s" }}>
          FORECAST: ON TRACK
        </div>

        <div className="strata-wordmark">
          Every layer of data holds a signal.
          <div className="strata-tagline">
            Upload a dataset and Stratify builds the dashboards, KPIs, and
            insights — no chart-building required.
          </div>
        </div>
      </div>

      {/* RIGHT: the form, quiet and disciplined */}
      <div className="strata-form-side">
        <div className="strata-card">
          <h1>Welcome back</h1>
          <p className="sub">Log in to your Stratify workspace.</p>

          {error && <div className="error-banner">{error}</div>}

          <form onSubmit={handleLogin}>
            <div className="field-wrap">
              <label className="field-label" htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@company.com"
                className="strata-input"
                autoComplete="email"
              />
            </div>

            <div className="field-wrap">
              <label className="field-label" htmlFor="password">Password</label>
              <div className="pw-row">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="strata-input"
                  autoComplete="current-password"
                  style={{ paddingRight: "48px" }}
                />
                <button
                  type="button"
                  className="pw-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? "Logging in…" : "Log in"}
            </button>
          </form>

          <button className="btn-secondary" onClick={() => navigate("/")}>
            ← Back to home
          </button>

          <p className="signup-line">
            Don't have an account?{" "}
            <button className="signup-link" onClick={() => navigate("/signup")}>
              Sign up
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
