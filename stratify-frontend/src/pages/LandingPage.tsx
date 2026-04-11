import React, { useEffect, useRef, useState } from "react";
import { FaChartLine, FaRobot, FaLightbulb, FaMagic, FaDatabase, FaBrain } from "react-icons/fa";
import { Helmet } from "react-helmet-async";

import dashboardImg from "../assets/STRATIFY_2.svg";

function toRad(deg: number) { return (deg * Math.PI) / 180; }

interface NodeDef {
  icon: React.ElementType;
  label: string;
  color: string;
  side: "left" | "right";
  row: 0 | 1 | 2;
}

const nodeDefs: NodeDef[] = [
  { icon: FaChartLine, label: "Analytics",  color: "#38BDF8", side: "left",  row: 0 },
  { icon: FaLightbulb, label: "Insights",   color: "#FBBF24", side: "left",  row: 1 },
  { icon: FaDatabase,  label: "Data Hub",   color: "#F87171", side: "left",  row: 2 },
  { icon: FaRobot,     label: "AI Engine",  color: "#A78BFA", side: "right", row: 0 },
  { icon: FaBrain,     label: "ML Models",  color: "#34D399", side: "right", row: 1 },
  { icon: FaMagic,     label: "Automation", color: "#FB923C", side: "right", row: 2 },
];

const VW = 700, VH = 400;
const CX = VW / 2, CY = VH / 2;
const LOGO_R = 58;
const ROW_GAP = 78;
const SIDE_X_L = 82;
const SIDE_X_R = 618;
const ROW_YS = [CY - ROW_GAP, CY, CY + ROW_GAP];

export default function HeroStratify() {
  const [drawn, setDrawn] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    timer.current = setTimeout(() => setDrawn(true), 150);
    return () => clearTimeout(timer.current!);
  }, []);

  return (
    <section style={{
      background: "#080C18",
      minHeight: "100vh",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "'Inter', sans-serif",
      padding: "0px 24px",
      overflow: "hidden",
      position: "relative",
    }}>
      <Helmet>
        <title>Stratify — Turn Data Into Decisions</title>
      </Helmet>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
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
        .hero-t { animation: fade-up .75s ease both; animation-delay: .85s; }
        .hero-s { animation: fade-up .75s ease both; animation-delay: 1.05s; }
        .hero-c { animation: fade-up .75s ease both; animation-delay: 1.3s; }
      `}</style>

      

      {/* BG grid */}
      <div style={{
        position:"absolute", inset:0, pointerEvents:"none",
        backgroundImage:`linear-gradient(rgba(99,102,241,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(99,102,241,.04) 1px,transparent 1px)`,
        backgroundSize:"38px 38px",
      }} />
      <div style={{ position:"absolute", top:"18%", left:"8%", width:280, height:280, background:"radial-gradient(circle,rgba(56,189,248,.07) 0%,transparent 70%)", borderRadius:"50%", filter:"blur(40px)", pointerEvents:"none" }} />
      <div style={{ position:"absolute", bottom:"18%", right:"8%", width:280, height:280, background:"radial-gradient(circle,rgba(167,139,250,.07) 0%,transparent 70%)", borderRadius:"50%", filter:"blur(40px)", pointerEvents:"none" }} />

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

            // node card edge (right edge for left nodes, left edge for right nodes)
            const cardHalfW = 62;
            const nodeEdgeX = isLeft ? nx + cardHalfW : nx - cardHalfW;

            // logo circle tangent point
            const dy = ny - CY;
            const dist = Math.sqrt((nodeEdgeX - CX) ** 2 + dy ** 2);
            const angle = Math.atan2(dy, nodeEdgeX - CX);
            const lx = CX + LOGO_R * Math.cos(angle);
            const ly = CY + LOGO_R * Math.sin(angle);

            // bezier control points — pull horizontally to create smooth S curve
            const pull = Math.abs(lx - nodeEdgeX) * 0.42;
            const cpX1 = isLeft ? nodeEdgeX + pull : nodeEdgeX - pull;
            const cpX2 = isLeft ? lx - pull        : lx + pull;
            const pathD = `M${nodeEdgeX},${ny} C${cpX1},${ny} ${cpX2},${ly} ${lx},${ly}`;
            const isH = hovered === i;

            return (
              <g key={i}>
                <path id={`wp${i}`} d={pathD} fill="none" stroke="none" />
                {/* glow */}
                <path d={pathD} fill="none" stroke={node.color} strokeWidth={5}
                  strokeOpacity={isH ? 0.4 : 0.1} strokeLinecap="round"
                  style={{ filter:"url(#gw)", transition:"stroke-opacity .3s" }} />
                {/* wire */}
                <path d={pathD} fill="none" stroke={node.color} strokeWidth={1.5}
                  strokeOpacity={isH ? 0.95 : 0.38} strokeLinecap="round"
                  strokeDasharray={350}
                  style={{
                    strokeDashoffset: drawn ? 0 : 350,
                    transition:`stroke-dashoffset 1.05s cubic-bezier(.4,0,.2,1) ${i*.1}s, stroke-opacity .3s`,
                  }} />
                {/* traveler */}
                {drawn && (
                  <circle r="3.5" fill={node.color}>
                    <animateMotion dur="2.3s" begin={`${i*.33+.7}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines=".42 0 .58 1">
                      <mpath href={`#wp${i}`} />
                    </animateMotion>
                    <animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;.05;.12;.86;1"
                      dur="2.3s" begin={`${i*.33+.7}s`} repeatCount="indefinite" />
                  </circle>
                )}
                {/* junction dot */}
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
                padding:"10px 16px", borderRadius:12,
                background: isH ? `${node.color}18` : "rgba(255,255,255,0.04)",
                border:`1px solid ${isH ? node.color : "rgba(255,255,255,0.1)"}`,
                backdropFilter:"blur(10px)",
                boxShadow: isH ? `0 0 22px ${node.color}44, 0 4px 18px rgba(0,0,0,.4)` : "0 2px 12px rgba(0,0,0,.3)",
                transition:"all .25s ease",
                whiteSpace:"nowrap",
                cursor:"pointer",
              }}>
                <div style={{
                  width:32, height:32, borderRadius:8, flexShrink:0,
                  background:`${node.color}1a`,
                  border:`1px solid ${node.color}50`,
                  display:"flex", alignItems:"center", justifyContent:"center",
                }}>
                  <Icon style={{ fontSize:15, color:node.color }} />
                </div>
                <span style={{
                  fontSize:13, fontWeight:600,
                  color: isH ? "#fff" : "rgba(255,255,255,0.62)",
                  letterSpacing:"0.01em",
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
              border:"1px solid rgba(99,102,241,0.28)",
              animation:`pulse-ring 2.5s ease-out ${delay}s infinite`,
              transformOrigin:"center",
            }} />
          ))}
          <div style={{
            width:LOGO_R*2, height:LOGO_R*2, borderRadius:"50%",
            background:"linear-gradient(145deg,#161a30,#0e1120)",
            border:"1.5px solid rgba(99,102,241,.58)",
            boxShadow:"0 0 36px rgba(99,102,241,.28), 0 0 70px rgba(99,102,241,.1), inset 0 0 22px rgba(99,102,241,.07)",
            display:"flex", alignItems:"center", justifyContent:"center",
            backdropFilter:"blur(16px)",
          }}>
            {dashboardImg
              ? <img src={dashboardImg} alt="Stratify" style={{ width:"72%", height:"72%", objectFit:"contain" }} />
              : <span style={{ fontSize:13, fontWeight:800, letterSpacing:".12em", color:"#fff", textTransform:"uppercase" }}>Stratify</span>
            }
          </div>
        </div>
      </div>

      {/* ── Text ── */}
      <div className="hero-t" style={{ textAlign:"center", marginTop:0, opacity:0 }}>
        <div style={{
          display:"inline-flex", alignItems:"center", gap:7,
          background:"rgba(99,102,241,.1)", border:"1px solid rgba(99,102,241,.3)",
          borderRadius:100, padding:"5px 14px", marginBottom:18,
        }}>
          <div style={{ width:7, height:7, borderRadius:"50%", background:"#818cf8" }} />
          <span style={{ fontSize:12, fontWeight:600, color:"#a5b4fc", letterSpacing:".07em", textTransform:"uppercase" }}>All-in-one Dashboard</span>
        </div>
        <h1 style={{
          fontSize:"clamp(1.9rem,5vw,3.3rem)", fontWeight:800,
          color:"#fff", lineHeight:1.1, letterSpacing:"-.025em", margin:0,
        }}>
          Transform Your Data Into{" "}
          <span style={{
            background:"linear-gradient(90deg,#818cf8,#c084fc,#f472b6)",
            WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent",
          }}>Actionable Insights</span>
        </h1>
      </div>

      <p className="hero-s" style={{
        color:"rgba(255,255,255,.45)", fontSize:"clamp(.9rem,2vw,1.05rem)",
        marginTop:16, maxWidth:480, textAlign:"center", lineHeight:1.7, opacity:0,
      }}>
        Automate insights, understand your data, and get <br></br>AI-powered suggestions
        to sharpen every business decision instantly.
      </p>

      <div className="hero-c" style={{ display:"flex", gap:12, marginTop:32, opacity:0, flexWrap:"wrap", justifyContent:"center" }}>
        <button
          style={{
            padding:"13px 28px", borderRadius:10,
            background:"linear-gradient(135deg,#6366f1,#8b5cf6)",
            color:"#fff", fontWeight:700, fontSize:14,
            border:"none", cursor:"pointer", letterSpacing:".02em",
            boxShadow:"0 4px 20px rgba(99,102,241,.4)",
            transition:"transform .2s, box-shadow .2s",
          }}
          onMouseEnter={e => { const b=e.currentTarget; b.style.transform="translateY(-2px)"; b.style.boxShadow="0 8px 28px rgba(99,102,241,.55)"; }}
          onMouseLeave={e => { const b=e.currentTarget; b.style.transform=""; b.style.boxShadow="0 4px 20px rgba(99,102,241,.4)"; }}
          onClick={() => window.location.href = "./Login"}
        >
          Get Started Free
        </button>
        <button
          style={{
            padding:"13px 28px", borderRadius:10,
            background:"rgba(255,255,255,.05)",
            color:"rgba(255,255,255,.7)", fontWeight:600, fontSize:14,
            border:"1px solid rgba(255,255,255,.12)", cursor:"pointer",
            transition:"all .2s",
          }}
          onMouseEnter={e => { const b=e.currentTarget; b.style.borderColor="rgba(99,102,241,.5)"; b.style.color="#fff"; }}
          onMouseLeave={e => { const b=e.currentTarget; b.style.borderColor="rgba(255,255,255,.12)"; b.style.color="rgba(255,255,255,.7)"; }}
        >
          See Demo
        </button>
      </div>
    </section>
  );
}
