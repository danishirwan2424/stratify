import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaChartLine, FaRobot, FaLightbulb, FaMagic, FaDatabase, FaBrain } from "react-icons/fa";
import { Helmet } from "react-helmet-async";

import dashboardImg from "../assets/STRATIFY_2.svg";

interface NodeDef {
  icon: React.ElementType;
  label: string;
  color: string;
  side: "left" | "right";
  row: 0 | 1 | 2;
}

// Palette is shared with Login/Signup:
// ink #0A0E14, strata-1/2/3, amber #D9A05B (raw data), signal #5EEAD4 (insight)
// Node colors are shades of those two accents — amber-leaning on the "data" side,
// signal-leaning on the "AI" side — rather than a new ad-hoc color per icon.
const nodeDefs: NodeDef[] = [
  { icon: FaChartLine, label: "Analytics",  color: "#D9A05B", side: "left",  row: 0 },
  { icon: FaLightbulb, label: "Insights",   color: "#C97B5A", side: "left",  row: 1 },
  { icon: FaDatabase,  label: "Data Hub",   color: "#4D7C8A", side: "left",  row: 2 },
  { icon: FaRobot,     label: "AI Engine",  color: "#5EEAD4", side: "right", row: 0 },
  { icon: FaBrain,     label: "ML Models",  color: "#3FB6A8", side: "right", row: 1 },
  { icon: FaMagic,     label: "Automation", color: "#8FF0E0", side: "right", row: 2 },
];

const VW = 700, VH = 400;
const CX = VW / 2, CY = VH / 2;
const LOGO_R = 58;
const ROW_GAP = 78;
const SIDE_X_L = 82;
const SIDE_X_R = 618;
const ROW_YS = [CY - ROW_GAP, CY, CY + ROW_GAP];

export default function HeroStratify() {
  const navigate = useNavigate();
  const [drawn, setDrawn] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    timer.current = setTimeout(() => setDrawn(true), 150);
    return () => clearTimeout(timer.current!);
  }, []);

  return (
    <section style={{
      background: "#0A0E14",
      minHeight: "100vh",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "'IBM Plex Sans', sans-serif",
      padding: "48px 24px",
      overflow: "hidden",
      position: "relative",
    }}>
      <Helmet>
        <title>Stratify — Turn Data Into Decisions</title>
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

        @keyframes pulse-ring {
          0%   { transform: scale(1);   opacity: 0.25; }
          70%  { transform: scale(1.65);opacity: 0; }
          100% { transform: scale(1.65);opacity: 0; }
        }
        @keyframes fade-up {
          from { opacity: 0; transform: translateY(22px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes node-in-left {
          from { opacity: 0; transform: translate(-50%,-50%) translateX(-16px); }
          to   { opacity: 1; transform: translate(-50%,-50%) translateX(0); }
        }
        @keyframes node-in-right {
          from { opacity: 0; transform: translate(-50%,-50%) translateX(16px); }
          to   { opacity: 1; transform: translate(-50%,-50%) translateX(0); }
        }
        @keyframes float-l {
          0%,100% { transform: translate(-50%,-50%) translateY(0); }
          50%      { transform: translate(-50%,-50%) translateY(-5px); }
        }
        @keyframes float-r {
          0%,100% { transform: translate(-50%,-50%) translateY(0); }
          50%      { transform: translate(-50%,-50%) translateY(-5px); }
        }
        .hero-eyebrow { animation: fade-up .6s ease both; animation-delay: .65s; }
        .hero-t { animation: fade-up .75s ease both; animation-delay: .85s; }
        .hero-s { animation: fade-up .75s ease both; animation-delay: 1.05s; }
        .hero-c { animation: fade-up .75s ease both; animation-delay: 1.3s; }

        .btn-primary-landing {
          padding: 13px 28px;
          border-radius: 3px;
          background: var(--signal);
          color: #06201C;
          font-family: 'IBM Plex Sans', sans-serif;
          font-weight: 600;
          font-size: 14px;
          border: none;
          cursor: pointer;
          letter-spacing: 0.01em;
          transition: filter .2s ease, transform .2s ease;
        }
        .btn-primary-landing:hover { filter: brightness(1.08); transform: translateY(-1px); }
        .btn-primary-landing:focus-visible { outline: 2px solid var(--signal); outline-offset: 3px; }

        .btn-secondary-landing {
          padding: 13px 28px;
          border-radius: 3px;
          background: transparent;
          color: var(--muted);
          font-family: 'IBM Plex Sans', sans-serif;
          font-weight: 600;
          font-size: 14px;
          border: 1px solid #2A323D;
          cursor: pointer;
          transition: border-color .2s ease, color .2s ease;
        }
        .btn-secondary-landing:hover { border-color: var(--signal); color: var(--paper); }
        .btn-secondary-landing:focus-visible { outline: 2px solid var(--signal); outline-offset: 3px; }
      `}</style>

      {/* BG grid — same faint strata-line texture as the auth pages' visual panel */}
      <div style={{
        position:"absolute", inset:0, pointerEvents:"none",
        backgroundImage:`linear-gradient(rgba(94,234,212,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(94,234,212,.04) 1px,transparent 1px)`,
        backgroundSize:"38px 38px",
      }} />
      <div style={{ position:"absolute", top:"18%", left:"8%", width:280, height:280, background:"radial-gradient(circle,rgba(94,234,212,.07) 0%,transparent 70%)", borderRadius:"50%", filter:"blur(40px)", pointerEvents:"none" }} />
      <div style={{ position:"absolute", bottom:"18%", right:"8%", width:280, height:280, background:"radial-gradient(circle,rgba(217,160,91,.07) 0%,transparent 70%)", borderRadius:"50%", filter:"blur(40px)", pointerEvents:"none" }} />

      {/* ── Diagram ── */}
      <div style={{ position:"relative", width:"min(700px,100%)", aspectRatio:`${VW}/${VH}` }}>

        <svg
          viewBox={`0 0 ${VW} ${VH}`}
          style={{ position:"absolute", inset:0, width:"100%", height:"100%", overflow:"visible", pointerEvents:"none" }}
        >
          <defs>
            <filter id="gw">
              <feGaussianBlur stdDeviation="3.5" result="b"/>
              <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>

          {nodeDefs.map((node, i) => {
            const isLeft = node.side === "left";
            const nx = isLeft ? SIDE_X_L : SIDE_X_R;
            const ny = ROW_YS[node.row];

            const cardHalfW = 62;
            const nodeEdgeX = isLeft ? nx + cardHalfW : nx - cardHalfW;

            const dy = ny - CY;
            const angle = Math.atan2(dy, nodeEdgeX - CX);
            const lx = CX + LOGO_R * Math.cos(angle);
            const ly = CY + LOGO_R * Math.sin(angle);

            const pull = Math.abs(lx - nodeEdgeX) * 0.42;
            const cpX1 = isLeft ? nodeEdgeX + pull : nodeEdgeX - pull;
            const cpX2 = isLeft ? lx - pull        : lx + pull;
            const pathD = `M${nodeEdgeX},${ny} C${cpX1},${ny} ${cpX2},${ly} ${lx},${ly}`;
            const isH = hovered === i;

            return (
              <g key={i}>
                <path id={`wp${i}`} d={pathD} fill="none" stroke="none" />
                <path d={pathD} fill="none" stroke={node.color} strokeWidth={5}
                  strokeOpacity={isH ? 0.4 : 0.1} strokeLinecap="round"
                  style={{ filter:"url(#gw)", transition:"stroke-opacity .3s" }} />
                <path d={pathD} fill="none" stroke={node.color} strokeWidth={1.5}
                  strokeOpacity={isH ? 0.95 : 0.38} strokeLinecap="round"
                  strokeDasharray={350}
                  style={{
                    strokeDashoffset: drawn ? 0 : 350,
                    transition:`stroke-dashoffset 1.05s cubic-bezier(.4,0,.2,1) ${i*.1}s, stroke-opacity .3s`,
                  }} />
                {drawn && (
                  <circle r="3.5" fill={node.color}>
                    <animateMotion dur="2.3s" begin={`${i*.33+.7}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines=".42 0 .58 1">
                      <mpath href={`#wp${i}`} />
                    </animateMotion>
                    <animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;.05;.12;.86;1"
                      dur="2.3s" begin={`${i*.33+.7}s`} repeatCount="indefinite" />
                  </circle>
                )}
                <circle cx={lx} cy={ly} r={3} fill={node.color}
                  fillOpacity={drawn ? 0.65 : 0}
                  style={{ transition:`fill-opacity .4s ${i*.1+.5}s` }} />
              </g>
            );
          })}
        </svg>

        {/* ── Node cards ── */}
        {nodeDefs.map((node, i) => {
          const isLeft = node.side === "left";
          const nx = isLeft ? SIDE_X_L : SIDE_X_R;
          const ny = ROW_YS[node.row];
          const Icon = node.icon;
          const isH = hovered === i;

          return (
            <div key={i}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              style={{
                position: "absolute",
                left: `${(nx / VW) * 100}%`,
                top:  `${(ny / VH) * 100}%`,
                transform: "translate(-50%,-50%)",
                zIndex: 10,
                opacity: 0,
                animation: drawn
                  ? `${isLeft ? "node-in-left" : "node-in-right"} .45s ease ${i*.1+.3}s both,
                     ${isLeft ? "float-l" : "float-r"} ${3.8+i*.2}s ease-in-out ${i*.35}s infinite`
                  : "none",
              }}
            >
              <div style={{
                display:"flex", alignItems:"center", gap:10,
                padding:"10px 16px", borderRadius:6,
                background: isH ? `${node.color}18` : "rgba(255,255,255,0.04)",
                border:`1px solid ${isH ? node.color : "rgba(255,255,255,0.1)"}`,
                backdropFilter:"blur(10px)",
                boxShadow: isH ? `0 0 22px ${node.color}44, 0 4px 18px rgba(0,0,0,.4)` : "0 2px 12px rgba(0,0,0,.3)",
                transition:"all .25s ease",
                whiteSpace:"nowrap",
                cursor:"pointer",
              }}>
                <div style={{
                  width:32, height:32, borderRadius:6, flexShrink:0,
                  background:`${node.color}1a`,
                  border:`1px solid ${node.color}50`,
                  display:"flex", alignItems:"center", justifyContent:"center",
                }}>
                  <Icon style={{ fontSize:15, color:node.color }} />
                </div>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize:12, fontWeight:500,
                  color: isH ? "#fff" : "rgba(255,255,255,0.62)",
                  letterSpacing:"0.04em",
                  transition:"color .25s",
                }}>
                  {node.label}
                </span>
              </div>
            </div>
          );
        })}

        {/* ── Center Logo ── */}
        <div style={{
          position:"absolute",
          left:`${(CX/VW)*100}%`,
          top:`${(CY/VH)*100}%`,
          transform:"translate(-50%,-50%)",
          zIndex:20,
        }}>
          {[0, 0.8, 1.6].map((delay, i) => (
            <div key={i} style={{
              position:"absolute", inset:-6, borderRadius:"50%",
              border:"1px solid rgba(94,234,212,0.28)",
              animation:`pulse-ring 2.5s ease-out ${delay}s infinite`,
              transformOrigin:"center",
            }} />
          ))}
          <div style={{
            width:LOGO_R*2, height:LOGO_R*2, borderRadius:"50%",
            background:"linear-gradient(145deg,#161D24,#0E1219)",
            border:"1.5px solid rgba(94,234,212,.5)",
            boxShadow:"0 0 36px rgba(94,234,212,.22), 0 0 70px rgba(94,234,212,.08), inset 0 0 22px rgba(94,234,212,.06)",
            display:"flex", alignItems:"center", justifyContent:"center",
            backdropFilter:"blur(16px)",
          }}>
            {dashboardImg
              ? <img src={dashboardImg} alt="Stratify" style={{ width:"72%", height:"72%", objectFit:"contain" }} />
              : <span style={{ fontFamily:"'Space Grotesk', sans-serif", fontSize:13, fontWeight:700, letterSpacing:".1em", color:"#fff", textTransform:"uppercase" }}>Stratify</span>
            }
          </div>
        </div>
      </div>

      {/* ── Text ── */}
      <div className="hero-eyebrow" style={{ opacity: 0, marginBottom: 18 }}>
        <div style={{
          display:"inline-flex", alignItems:"center", gap:7,
          background:"rgba(94,234,212,.08)", border:"1px solid rgba(94,234,212,.3)",
          borderRadius:3, padding:"5px 14px",
        }}>
          <div style={{ width:6, height:6, borderRadius:"50%", background:"var(--signal)" }} />
          <span style={{ fontFamily:"'JetBrains Mono', monospace", fontSize:11, fontWeight:500, color:"var(--signal)", letterSpacing:".14em", textTransform:"uppercase" }}>
            All-in-one Dashboard
          </span>
        </div>
      </div>

      <div className="hero-t" style={{ textAlign:"center", opacity:0 }}>
        <h1 style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize:"clamp(1.9rem,5vw,3.3rem)", fontWeight:600,
          color:"var(--paper)", lineHeight:1.12, letterSpacing:"-.02em", margin:0,
        }}>
          Transform Your Data Into{" "}
          <span style={{
            background:"linear-gradient(90deg,var(--amber),var(--signal))",
            WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent",
          }}>Actionable Insights</span>
        </h1>
      </div>

      <p className="hero-s" style={{
        fontFamily: "'IBM Plex Sans', sans-serif",
        color:"var(--muted)", fontSize:"clamp(.9rem,2vw,1.05rem)",
        marginTop:16, maxWidth:480, textAlign:"center", lineHeight:1.7, opacity:0,
      }}>
        Automate insights, understand your data, and get <br></br>AI-powered suggestions
        to sharpen every business decision instantly.
      </p>

      <div className="hero-c" style={{ display:"flex", gap:12, marginTop:32, opacity:0, flexWrap:"wrap", justifyContent:"center" }}>
        <button className="btn-primary-landing" onClick={() => navigate("/login")}>
          Get Started Free
        </button>
        <button className="btn-secondary-landing">
          See Demo
        </button>
      </div>
    </section>
  );
}