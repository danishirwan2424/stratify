import { useMemo, useState, useCallback, useRef, useEffect } from "react";
import ChartRenderer from "../../components/dashboard/ChartRenderer";
import type { ChartConfig, DashboardDataRow } from "./types/dashboard.types";

type Props = {
  charts: ChartConfig[];
  data: DashboardDataRow[];
  onRemove?: (idOrIndex: string | number) => void;
};

type CardState = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
};

const CARD_DEFAULT_WIDTH = 480;
const CARD_DEFAULT_HEIGHT = 360;
const CARD_MIN_WIDTH = 260;
const CARD_MIN_HEIGHT = 200;
const GAP = 24;
const CANVAS_PADDING = 32;
const HANDLE_SIZE = 10;

type ResizeDir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const RESIZE_CURSORS: Record<ResizeDir, string> = {
  n: "ns-resize", s: "ns-resize",
  e: "ew-resize", w: "ew-resize",
  ne: "nesw-resize", sw: "nesw-resize",
  nw: "nwse-resize", se: "nwse-resize",
};

function buildCard(chart: ChartConfig, i: number, zIndex: number): CardState {
  const col = i % 2;
  const row = Math.floor(i / 2);

  const isKpi = chart.type === "kpi_card";

  return {
    id: (chart.id ?? i).toString(),
    x: CANVAS_PADDING + col * (CARD_DEFAULT_WIDTH + GAP),
    y: CANVAS_PADDING + row * (CARD_DEFAULT_HEIGHT + GAP),
    width: isKpi ? 320 : CARD_DEFAULT_WIDTH,
    height: isKpi ? 180 : CARD_DEFAULT_HEIGHT,
    zIndex,
  };
}

export default function DashboardRenderer({ charts, data, onRemove }: Props) {
  const activeCharts = useMemo(
    () => (charts || []).filter((c) => c && c.required !== false),
    [charts]
  );

  const [cards, setCards] = useState<CardState[]>(() =>
    activeCharts.map((c, i) => buildCard(c, i, i + 1))
  );
  const maxZRef = useRef(activeCharts.length + 1);

  // ── FIX #2: useEffect (not useMemo) to sync cards when charts change ───────
  // This is the only reliable place to run side effects based on prop changes.
  useEffect(() => {
    const incomingIds = new Set(activeCharts.map((c, i) => (c.id ?? i).toString()));

    setCards((prev) => {
      const existingMap = new Map(prev.map((c) => [c.id, c]));

      // Remove cards whose chart was deleted
      const kept = prev.filter((c) => incomingIds.has(c.id));

      // Add cards for newly added charts (not in existing map)
      const added: CardState[] = [];
      activeCharts.forEach((chart, i) => {
        const id = (chart.id ?? i).toString();
        if (!existingMap.has(id)) {
          maxZRef.current += 1;
          added.push(buildCard(chart, i, maxZRef.current));
        }
      });

      // If nothing changed, return same reference to avoid re-render
      if (added.length === 0 && kept.length === prev.length) return prev;

      return [...kept, ...added];
    });
  }, [activeCharts]);

  // ── Bring card to front ────────────────────────────────────────────────────
  const bringToFront = useCallback((id: string) => {
    maxZRef.current += 1;
    const z = maxZRef.current;
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, zIndex: z } : c)));
  }, []);

  // ── FIX #1: Store cards in a ref so drag/resize handlers always see current state ──
  const cardsRef = useRef(cards);
  useEffect(() => { cardsRef.current = cards; }, [cards]);

  // ── DRAG ───────────────────────────────────────────────────────────────────
  const dragState = useRef<{
    id: string;
    startMouseX: number;
    startMouseY: number;
    startCardX: number;
    startCardY: number;
  } | null>(null);

  const onDragMouseDown = useCallback((e: React.MouseEvent, id: string) => {
    e.preventDefault();
    bringToFront(id);

    // Read current position from ref — always fresh
    const card = cardsRef.current.find((c) => c.id === id);
    if (!card) return;

    dragState.current = {
      id,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startCardX: card.x,
      startCardY: card.y,
    };

    const onMove = (me: MouseEvent) => {
      const ds = dragState.current;
      if (!ds) return;
      const dx = me.clientX - ds.startMouseX;
      const dy = me.clientY - ds.startMouseY;
      setCards((prev) =>
        prev.map((c) =>
          c.id === ds.id
            ? { ...c, x: Math.max(0, ds.startCardX + dx), y: Math.max(0, ds.startCardY + dy) }
            : c
        )
      );
    };

    const onUp = () => {
      dragState.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [bringToFront]);

  // ── RESIZE ─────────────────────────────────────────────────────────────────
  const resizeState = useRef<{
    id: string;
    dir: ResizeDir;
    startMouseX: number;
    startMouseY: number;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  } | null>(null);

  const onResizeMouseDown = useCallback((e: React.MouseEvent, id: string, dir: ResizeDir) => {
    e.preventDefault();
    e.stopPropagation();
    bringToFront(id);

    // Read from ref — guaranteed to be the latest card dimensions
    const card = cardsRef.current.find((c) => c.id === id);
    if (!card) return;

    resizeState.current = {
      id,
      dir,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startX: card.x,
      startY: card.y,
      startW: card.width,
      startH: card.height,
    };

    const onMove = (me: MouseEvent) => {
      const rs = resizeState.current;
      if (!rs) return;
      const dx = me.clientX - rs.startMouseX;
      const dy = me.clientY - rs.startMouseY;

      setCards((prev) =>
        prev.map((c) => {
          if (c.id !== rs.id) return c;

          let x = rs.startX;
          let y = rs.startY;
          let width = rs.startW;
          let height = rs.startH;

          if (rs.dir.includes("e")) {
            width = Math.max(CARD_MIN_WIDTH, rs.startW + dx);
          }
          if (rs.dir.includes("w")) {
            const newW = Math.max(CARD_MIN_WIDTH, rs.startW - dx);
            x = rs.startX + (rs.startW - newW);
            width = newW;
          }
          if (rs.dir.includes("s")) {
            height = Math.max(CARD_MIN_HEIGHT, rs.startH + dy);
          }
          if (rs.dir.includes("n")) {
            const newH = Math.max(CARD_MIN_HEIGHT, rs.startH - dy);
            y = rs.startY + (rs.startH - newH);
            height = newH;
          }

          return { ...c, x, y, width, height };
        })
      );
    };

    const onUp = () => {
      resizeState.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [bringToFront]);

  // ── Canvas size ────────────────────────────────────────────────────────────
  const canvasSize = useMemo(() => {
    if (cards.length === 0) return { width: "100%", height: "100%" };
    const maxX = Math.max(...cards.map((c) => c.x + c.width)) + CANVAS_PADDING;
    const maxY = Math.max(...cards.map((c) => c.y + c.height)) + CANVAS_PADDING;
    return { width: maxX, height: maxY };
  }, [cards]);

  // ── Resize handles ─────────────────────────────────────────────────────────
  const renderHandles = (card: CardState) => {
    const dirs: ResizeDir[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

    const posStyle = (dir: ResizeDir): React.CSSProperties => {
      const h = HANDLE_SIZE;
      const half = h / 2;
      const base: React.CSSProperties = { position: "absolute", zIndex: 10, cursor: RESIZE_CURSORS[dir] };
      if (dir === "nw") return { ...base, top: -half, left: -half, width: h, height: h };
      if (dir === "ne") return { ...base, top: -half, right: -half, width: h, height: h };
      if (dir === "sw") return { ...base, bottom: -half, left: -half, width: h, height: h };
      if (dir === "se") return { ...base, bottom: -half, right: -half, width: h, height: h };
      if (dir === "n")  return { ...base, top: -half, left: h, right: h, height: h };
      if (dir === "s")  return { ...base, bottom: -half, left: h, right: h, height: h };
      if (dir === "w")  return { ...base, top: h, bottom: h, left: -half, width: h };
      if (dir === "e")  return { ...base, top: h, bottom: h, right: -half, width: h };
      return base;
    };

    return dirs.map((dir) => (
      <div
        key={dir}
        style={posStyle(dir)}
        onMouseDown={(e) => onResizeMouseDown(e, card.id, dir)}
        className="group"
      >
        {["nw", "ne", "sw", "se"].includes(dir) && (
          <div
            style={{
              position: "absolute",
              inset: 1,
              borderRadius: 2,
              background: "rgba(99,102,241,0)",
              transition: "background 0.15s",
            }}
            className="group-hover:!bg-indigo-500"
          />
        )}
      </div>
    ));
  };

  // ── Empty state ────────────────────────────────────────────────────────────
  if (activeCharts.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-400 text-sm select-none">
        <div className="text-center space-y-2">
          <div className="text-4xl opacity-30">⬚</div>
          <p>No charts yet — use AI or tools to generate</p>
        </div>
      </div>
    );
  }

  // ── Canvas ─────────────────────────────────────────────────────────────────
  return (
    <div
      className="w-full h-full overflow-auto"
      style={{
        background: "radial-gradient(circle at 1px 1px, rgba(99,102,241,0.08) 1px, transparent 0)",
        backgroundSize: "28px 28px",
        backgroundColor: "#f8f8fc",
      }}
    >
      <div
        style={{
          position: "relative",
          width: canvasSize.width,
          height: canvasSize.height,
          minWidth: "100%",
          minHeight: "100%",
        }}
      >
        {cards.map((card) => {
          const chart = activeCharts.find((c, i) => (c.id ?? i).toString() === card.id);
          if (!chart) return null;

          if (data && data.length > 0 && chart.y) {
            const sampleRow = data[0];
            // If the explicit key is completely missing even case-insensitively, fix it
            const resolvedKey = Object.keys(sampleRow).find(
              (k) => k.toLowerCase().trim() === chart.y?.toLowerCase().trim()
            );
            
            if (!resolvedKey) {
              // Fallback strategy: automatically point to the first available data column
              const fallbackKey = Object.keys(sampleRow).find(k => typeof sampleRow[k] ===          'number') || Object.keys(sampleRow)[1];
              chart.y = fallbackKey; 
            }
          }

          const chartIndex = activeCharts.indexOf(chart);

          return (
            <div
              key={card.id}
              style={{
                position: "absolute",
                left: card.x,
                top: card.y,
                width: card.width,
                height: card.height,
                zIndex: card.zIndex,
              }}
              className="group/card"
              onMouseDown={() => bringToFront(card.id)}
            >
              {/* Card shell */}
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  background: "white",
                  borderRadius: 16,
                  border: "1.5px solid rgba(99,102,241,0.12)",
                  boxShadow: "0 4px 6px -1px rgba(0,0,0,0.06), 0 10px 30px -5px rgba(99,102,241,0.08)",
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden",
                  transition: "box-shadow 0.2s, border-color 0.2s",
                  position: "relative",
                }}
                className="group-hover/card:!border-indigo-300 group-hover/card:!shadow-xl"
              >
                {/* Toolbar */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 14px 8px",
                    borderBottom: "1px solid rgba(0,0,0,0.05)",
                    flexShrink: 0,
                    background: "linear-gradient(to bottom, rgba(248,248,252,0.9), rgba(255,255,255,0))",
                  }}
                >
                  <div
                    onMouseDown={(e) => onDragMouseDown(e, card.id)}
                    style={{
                      display: "flex", alignItems: "center", gap: 5,
                      cursor: "grab", padding: "3px 8px", borderRadius: 6,
                      userSelect: "none", fontSize: 11, fontWeight: 600,
                      letterSpacing: "0.04em", color: "#9ca3af",
                      background: "transparent", transition: "background 0.15s, color 0.15s",
                    }}
                    className="hover:!bg-indigo-50 hover:!text-indigo-500 active:cursor-grabbing"
                    title="Drag to move"
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                      <circle cx="3" cy="3" r="1.2" /><circle cx="9" cy="3" r="1.2" />
                      <circle cx="3" cy="6" r="1.2" /><circle cx="9" cy="6" r="1.2" />
                      <circle cx="3" cy="9" r="1.2" /><circle cx="9" cy="9" r="1.2" />
                    </svg>
                    MOVE
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 10, color: "#d1d5db", fontVariantNumeric: "tabular-nums", letterSpacing: "0.02em" }}>
                      {Math.round(card.width)} × {Math.round(card.height)}
                    </span>
                    {onRemove && (
                      <button
                        onClick={() => {
                          onRemove(chart.id ?? chartIndex);
                          setCards((prev) => prev.filter((c) => c.id !== card.id));
                        }}
                        style={{
                          fontSize: 11, fontWeight: 600, color: "#f87171",
                          background: "transparent", border: "none", borderRadius: 5,
                          padding: "2px 6px", cursor: "pointer",
                          transition: "background 0.15s, color 0.15s", letterSpacing: "0.03em",
                        }}
                        className="hover:!bg-red-50 hover:!text-red-600"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {/* Chart title */}
                {chart.title && (
                  <div
                    style={{
                      padding: "10px 16px 0", fontSize: 13, fontWeight: 700,
                      color: "#1e1b4b", letterSpacing: "-0.02em", flexShrink: 0,
                      userSelect: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    }}
                  >
                    {chart.title}
                  </div>
                )}

                {/* Chart body */}
                <div style={{ flex: 1, minHeight: 0, padding: "8px 12px 12px" }}>
                  {chart.type && data?.length ? (
                    <div style={{ width: "100%", height: "100%" }}>
                      <ChartRenderer chart={chart} data={data} />
                    </div>
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "#d1d5db", fontSize: 12 }}>
                      Invalid or empty chart
                    </div>
                  )}
                </div>

                {/* SE resize hint */}
{/* SE resize hint */}
<div
  onMouseDown={(e) => onResizeMouseDown(e, card.id, "se")} // ⚡ Trigger the event here
  style={{ 
    position: "absolute", 
    bottom: 6, 
    right: 6, 
    width: 14, 
    height: 14, 
    opacity: 0, 
    transition: "opacity 0.2s", 
    cursor: "nwse-resize" // 👆 Changes arrow pointer on hover
  }}
  className="group-hover/card:!opacity-100"
>
                  <svg viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M13 1 L13 13 L1 13" stroke="#a5b4fc" strokeWidth="2" strokeLinecap="round" />
                    <path d="M13 6 L13 13 L6 13" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
              </div>

              {/* Resize handles */}
              <div style={{ position: "absolute", inset: -HANDLE_SIZE / 2, pointerEvents: "none" }}>
                {renderHandles(card)}
              </div>

              {/* Hover ring */}
              <div
                style={{ position: "absolute", inset: -2, borderRadius: 18, border: "2px solid transparent", pointerEvents: "none", transition: "border-color 0.2s" }}
                className="group-hover/card:!border-indigo-300"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
