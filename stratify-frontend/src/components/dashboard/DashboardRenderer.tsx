import { useMemo, useState, useCallback, useRef, useEffect } from "react";
import ChartRenderer from "../../components/dashboard/ChartRenderer";
import type { ChartConfig, DashboardDataRow } from "./types/dashboard.types";

type Props = {
  charts: ChartConfig[];
  data: DashboardDataRow[];
  onRemove?: (idOrIndex: string | number) => void;
  onLayoutChange?: (updatedCards: CardState[]) => void;
  isPresentationMode?: boolean;
};

export type CardState = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
};

type Viewport = {
  x: number;
  y: number;
  zoom: number;
};

const CARD_DEFAULT_WIDTH = 480;
const CARD_DEFAULT_HEIGHT = 360;
const CARD_MIN_WIDTH = 260;
const CARD_MIN_HEIGHT = 200;
const GAP = 24;
const CANVAS_PADDING = 32;
const HANDLE_SIZE = 10;

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 3.0;
const ZOOM_SENSITIVITY = 0.001;
const ZOOM_STEP = 0.15;

type ResizeDir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const RESIZE_CURSORS: Record<ResizeDir, string> = {
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  nw: "nwse-resize",
  se: "nwse-resize",
};

function clampZoom(z: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

function buildCard(chart: ChartConfig, i: number, zIndex: number): CardState {
  if (chart.grid_config) {
    return {
      id: (chart.id ?? i).toString(),
      x:
        chart.grid_config.x ??
        CANVAS_PADDING + (i % 2) * (CARD_DEFAULT_WIDTH + GAP),
      y:
        chart.grid_config.y ??
        CANVAS_PADDING + Math.floor(i / 2) * (CARD_DEFAULT_HEIGHT + GAP),
      width:
        chart.grid_config.w ?? chart.grid_config.width ?? CARD_DEFAULT_WIDTH,
      height:
        chart.grid_config.h ?? chart.grid_config.height ?? CARD_DEFAULT_HEIGHT,
      zIndex: chart.grid_config.zIndex ?? zIndex,
    };
  }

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

export default function DashboardRenderer({
  charts,
  data,
  onRemove,
  onLayoutChange,
  isPresentationMode = false,
}: Props) {
  const activeCharts = useMemo(
    () => (charts || []).filter((c) => c && c.required !== false),
    [charts]
  );

  const [cards, setCards] = useState<CardState[]>(() =>
    activeCharts.map((c, i) => buildCard(c, i, i + 1))
  );

  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  // Use state for isZooming so JSX re-renders correctly
  const [isZooming, setIsZooming] = useState(false);
  // Track interaction state in a ref for non-rendering paths, and state for CSS transitions
  const [isInteracting, setIsInteracting] = useState(false);
  const isInteractingRef = useRef(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const maxZRef = useRef(activeCharts.length + 1);

  // cardsRef must be declared BEFORE bringToFront which uses it
  const cardsRef = useRef(cards);
  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);

  const viewportRef = useRef(viewport);
  useEffect(() => {
    viewportRef.current = viewport;
  }, [viewport]);

  // ── Sync cards when activeCharts changes ─────────────────────────────────

  useEffect(() => {
    setCards((prev) => {
      const existingMap = new Map(prev.map((c) => [c.id, c]));

      return activeCharts.map((chart, i) => {
        const id = (chart.id ?? i).toString();
        const existingCard = existingMap.get(id);

        if (chart.grid_config) {
          return {
            id,
            x:
              chart.grid_config.x ??
              (existingCard?.x ??
                CANVAS_PADDING + (i % 2) * (CARD_DEFAULT_WIDTH + GAP)),
            y:
              chart.grid_config.y ??
              (existingCard?.y ??
                CANVAS_PADDING +
                  Math.floor(i / 2) * (CARD_DEFAULT_HEIGHT + GAP)),
            width:
              chart.grid_config.w ??
              chart.grid_config.width ??
              (existingCard?.width ?? CARD_DEFAULT_WIDTH),
            height:
              chart.grid_config.h ??
              chart.grid_config.height ??
              (existingCard?.height ?? CARD_DEFAULT_HEIGHT),
            zIndex: chart.grid_config.zIndex ?? (existingCard?.zIndex ?? i + 1),
          };
        }

        if (existingCard) {
          return existingCard;
        }

        maxZRef.current += 1;
        return buildCard(chart, i, maxZRef.current);
      });
    });
  }, [activeCharts]);

  // ── bringToFront ─────────────────────────────────────────────────────────
  // Defined AFTER cardsRef so it can safely reference it

  const bringToFront = useCallback(
    (id: string) => {
      maxZRef.current += 1;
      const z = maxZRef.current;

      const updated = cardsRef.current.map((c) =>
        c.id === id ? { ...c, zIndex: z } : c
      );

      setCards(updated);

      if (onLayoutChange) {
        onLayoutChange(updated);
      }
    },
    [onLayoutChange]
  );

  // ── fitView ───────────────────────────────────────────────────────────────
  // Declared before the useEffect that calls it

  const fitView = useCallback(() => {
    const container = containerRef.current;
    const currentCards = cardsRef.current;
    if (!container || currentCards.length === 0) return;

    const { width: cw, height: ch } = container.getBoundingClientRect();
    const minX = Math.min(...currentCards.map((c) => c.x));
    const minY = Math.min(...currentCards.map((c) => c.y));
    const maxX = Math.max(...currentCards.map((c) => c.x + c.width));
    const maxY = Math.max(...currentCards.map((c) => c.y + c.height));
    const contentW = maxX - minX + CANVAS_PADDING * 2;
    const contentH = maxY - minY + CANVAS_PADDING * 2;
    const zoom = clampZoom(Math.min(cw / contentW, ch / contentH, 1));
    setViewport({
      zoom,
      x: (cw - contentW * zoom) / 2 - minX * zoom + CANVAS_PADDING * zoom,
      y: (ch - contentH * zoom) / 2 - minY * zoom + CANVAS_PADDING * zoom,
    });
  }, []); // no deps — reads via refs

  // ── Presentation mode auto-fit ────────────────────────────────────────────

  useEffect(() => {
    if (isPresentationMode) {
      const timer = setTimeout(() => {
        fitView();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isPresentationMode, fitView]);

  // ── Panning state ─────────────────────────────────────────────────────────

  const isPanning = useRef(false);
  const isSpaceDown = useRef(false);
  const panStart = useRef({ mouseX: 0, mouseY: 0, vpX: 0, vpY: 0 });

  // ── Zoom helpers ──────────────────────────────────────────────────────────

  const zoomToward = useCallback(
    (screenX: number, screenY: number, nextZoom: number) => {
      const clamped = clampZoom(nextZoom);
      setViewport((prev) => {
        const scale = clamped / prev.zoom;
        return {
          zoom: clamped,
          x: screenX - (screenX - prev.x) * scale,
          y: screenY - (screenY - prev.y) * scale,
        };
      });
    },
    []
  );

  // ── Wheel handler ─────────────────────────────────────────────────────────

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let timer: ReturnType<typeof setTimeout>;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      isInteractingRef.current = true;
      setIsInteracting(true);

      const rect = container.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;

      if (e.ctrlKey || e.metaKey) {
        setIsZooming(true);
        const delta = -e.deltaY * ZOOM_SENSITIVITY;
        const nextZoom = clampZoom(
          viewportRef.current.zoom * (1 + delta * 8)
        );
        zoomToward(screenX, screenY, nextZoom);
      } else {
        const speedX = e.shiftKey ? e.deltaY : e.deltaX;
        const speedY = e.shiftKey ? 0 : e.deltaY;
        setViewport((vp) => ({
          ...vp,
          x: vp.x - speedX,
          y: vp.y - speedY,
        }));
      }

      clearTimeout(timer);
      timer = setTimeout(() => {
        isInteractingRef.current = false;
        setIsInteracting(false);
        setIsZooming(false);
      }, 100);
    };

    container.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      container.removeEventListener("wheel", onWheel);
      clearTimeout(timer);
    };
  }, [zoomToward]);

  // ── Keyboard pan ──────────────────────────────────────────────────────────

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        if (document.activeElement?.tagName === "INPUT") return;
        e.preventDefault();
        isSpaceDown.current = true;
        if (containerRef.current) containerRef.current.style.cursor = "grab";
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        isSpaceDown.current = false;
        if (containerRef.current) containerRef.current.style.cursor = "";
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  // ── Container mouse down (pan) ────────────────────────────────────────────

  const onContainerMouseDown = useCallback((e: React.MouseEvent) => {
    const isMiddle = e.button === 1;
    const isSpacePan = e.button === 0 && isSpaceDown.current;
    if (!isMiddle && !isSpacePan) return;

    e.preventDefault();
    isPanning.current = true;
    isInteractingRef.current = true;
    setIsInteracting(true);
    if (containerRef.current) containerRef.current.style.cursor = "grabbing";

    panStart.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      vpX: viewportRef.current.x,
      vpY: viewportRef.current.y,
    };

    const onMove = (me: MouseEvent) => {
      if (!isPanning.current) return;
      const dx = me.clientX - panStart.current.mouseX;
      const dy = me.clientY - panStart.current.mouseY;
      setViewport((vp) => ({
        ...vp,
        x: panStart.current.vpX + dx,
        y: panStart.current.vpY + dy,
      }));
    };

    const onUp = () => {
      isPanning.current = false;
      isInteractingRef.current = false;
      setIsInteracting(false);
      if (containerRef.current)
        containerRef.current.style.cursor = isSpaceDown.current ? "grab" : "";
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, []);

  // ── Drag ──────────────────────────────────────────────────────────────────

  const dragState = useRef<{
    id: string;
    startMouseX: number;
    startMouseY: number;
    startCardX: number;
    startCardY: number;
  } | null>(null);

  const onDragMouseDown = useCallback(
    (e: React.MouseEvent, id: string) => {
      if (isSpaceDown.current || isPresentationMode) return;
      e.preventDefault();
      bringToFront(id);

      const card = cardsRef.current.find((c) => c.id === id);
      if (!card) return;

      isInteractingRef.current = true;
      setIsInteracting(true);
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
        const zoom = viewportRef.current.zoom;
        const dx = (me.clientX - ds.startMouseX) / zoom;
        const dy = (me.clientY - ds.startMouseY) / zoom;
        setCards((prev) =>
          prev.map((c) =>
            c.id === ds.id
              ? {
                  ...c,
                  x: Math.max(0, ds.startCardX + dx),
                  y: Math.max(0, ds.startCardY + dy),
                }
              : c
          )
        );
      };

      const onUp = () => {
        dragState.current = null;
        isInteractingRef.current = false;
        setIsInteracting(false);
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);

        if (onLayoutChange) {
          onLayoutChange(cardsRef.current);
        }
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [bringToFront, onLayoutChange, isPresentationMode]
  );

  // ── Resize ────────────────────────────────────────────────────────────────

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

  const onResizeMouseDown = useCallback(
    (e: React.MouseEvent, id: string, dir: ResizeDir) => {
      if (isPresentationMode) return;
      e.preventDefault();
      e.stopPropagation();
      bringToFront(id);

      const card = cardsRef.current.find((c) => c.id === id);
      if (!card) return;

      isInteractingRef.current = true;
      setIsInteracting(true);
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
        const zoom = viewportRef.current.zoom;
        const dx = (me.clientX - rs.startMouseX) / zoom;
        const dy = (me.clientY - rs.startMouseY) / zoom;

        setCards((prev) =>
          prev.map((c) => {
            if (c.id !== rs.id) return c;
            let x = rs.startX,
              y = rs.startY,
              width = rs.startW,
              height = rs.startH;
            if (rs.dir.includes("e"))
              width = Math.max(CARD_MIN_WIDTH, rs.startW + dx);
            if (rs.dir.includes("w")) {
              const newW = Math.max(CARD_MIN_WIDTH, rs.startW - dx);
              x = rs.startX + (rs.startW - newW);
              width = newW;
            }
            if (rs.dir.includes("s"))
              height = Math.max(CARD_MIN_HEIGHT, rs.startH + dy);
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
        isInteractingRef.current = false;
        setIsInteracting(false);
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);

        if (onLayoutChange) {
          onLayoutChange(cardsRef.current);
        }
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [bringToFront, onLayoutChange, isPresentationMode]
  );

  // ── Zoom controls ─────────────────────────────────────────────────────────

  const zoomAtCenter = useCallback(
    (delta: number) => {
      const container = containerRef.current;
      if (!container) return;
      const { width, height } = container.getBoundingClientRect();
      zoomToward(
        width / 2,
        height / 2,
        clampZoom(viewportRef.current.zoom + delta)
      );
    },
    [zoomToward]
  );

  const zoomIn = useCallback(
    () => zoomAtCenter(ZOOM_STEP),
    [zoomAtCenter]
  );
  const zoomOut = useCallback(
    () => zoomAtCenter(-ZOOM_STEP),
    [zoomAtCenter]
  );
  const resetView = useCallback(
    () => setViewport({ x: 0, y: 0, zoom: 1 }),
    []
  );

  // ── Resize handles ────────────────────────────────────────────────────────

  const renderHandles = (card: CardState) => {
    const dirs: ResizeDir[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
    const half = HANDLE_SIZE / 2;
    const posStyle = (dir: ResizeDir): React.CSSProperties => {
      const base: React.CSSProperties = {
        position: "absolute",
        zIndex: 10,
        cursor: RESIZE_CURSORS[dir],
      };
      if (dir === "nw")
        return { ...base, top: -half, left: -half, width: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "ne")
        return { ...base, top: -half, right: -half, width: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "sw")
        return { ...base, bottom: -half, left: -half, width: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "se")
        return { ...base, bottom: -half, right: -half, width: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "n")
        return { ...base, top: -half, left: HANDLE_SIZE, right: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "s")
        return { ...base, bottom: -half, left: HANDLE_SIZE, right: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "w")
        return { ...base, top: HANDLE_SIZE, bottom: HANDLE_SIZE, left: -half, width: HANDLE_SIZE };
      if (dir === "e")
        return { ...base, top: HANDLE_SIZE, bottom: HANDLE_SIZE, right: -half, width: HANDLE_SIZE };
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

  // ── Empty state ───────────────────────────────────────────────────────────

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

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Canvas container — handles background dot-grid only */}
      <div
        ref={containerRef}
        className="w-full h-full overflow-hidden select-none"
        style={{
          background: "radial-gradient(circle at 1px 1px, rgba(99,102,241,0.08) 1px, transparent 0)",
          backgroundSize: `${28 * viewport.zoom}px ${28 * viewport.zoom}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
          backgroundColor: isPresentationMode ? "#ffffff" : "#f8f8fc",
          // No transform here — only the inner canvas uses viewport transform
          cursor: "default",
        }}
        onMouseDown={onContainerMouseDown}
      >
        {/* Inner canvas — the actual transformed world */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            transformOrigin: "0 0",
            transition: isInteracting
              ? "none"
              : "transform 0.12s cubic-bezier(0.25, 0.46, 0.45, 0.94)",
            willChange: "transform",
          }}
        >
          {cards.map((card) => {
            const chart = activeCharts.find(
              (c, i) => (c.id ?? i).toString() === card.id
            );
            if (!chart) return null;

            // Resolve y-axis key against actual data
            if (data && data.length > 0 && chart.y) {
              const sampleRow = data[0];
              const resolvedKey = Object.keys(sampleRow).find(
                (k) =>
                  k.toLowerCase().trim() === chart.y?.toLowerCase().trim()
              );
              if (!resolvedKey) {
                chart.y =
                  Object.keys(sampleRow).find(
                    (k) => typeof sampleRow[k] === "number"
                  ) ?? Object.keys(sampleRow)[1];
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
                {/* Card body */}
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    background: "white",
                    borderRadius: 16,
                    border: "1.5px solid rgba(99,102,241,0.12)",
                    boxShadow:
                      "0 4px 6px -1px rgba(0,0,0,0.06), 0 10px 30px -5px rgba(99,102,241,0.08)",
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    transition: "box-shadow 0.2s, border-color 0.2s",
                    position: "relative",
                  }}
                  className="group-hover/card:!border-indigo-300 group-hover/card:!shadow-xl"
                >
                  {/* Drag handle / toolbar */}
                  {!isPresentationMode && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between", // fixed typo: justifycontent → justifyContent
                        padding: "10px 14px 8px",
                        borderBottom: "1px solid rgba(0,0,0,0.05)",
                        flexShrink: 0,
                        background:
                          "linear-gradient(to bottom, rgba(248,248,252,0.9), rgba(255,255,255,0))",
                      }}
                    >
                      <div
                        onMouseDown={(e) => onDragMouseDown(e, card.id)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 5,
                          cursor: "grab",
                          padding: "3px 8px",
                          borderRadius: 6,
                          userSelect: "none",
                          fontSize: 11,
                          fontWeight: 600,
                          letterSpacing: "0.04em",
                          color: "#9ca3af",
                          background: "transparent",
                          transition: "background 0.15s, color 0.15s",
                        }}
                        className="hover:!bg-indigo-50 hover:!text-indigo-500 active:cursor-grabbing"
                        title="Drag to move"
                      >
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 12 12"
                          fill="currentColor"
                        >
                          <circle cx="3" cy="3" r="1.2" />
                          <circle cx="9" cy="3" r="1.2" />
                          <circle cx="3" cy="6" r="1.2" />
                          <circle cx="9" cy="6" r="1.2" />
                          <circle cx="3" cy="9" r="1.2" />
                          <circle cx="9" cy="9" r="1.2" />
                        </svg>
                        MOVE
                      </div>

                      <div
                        style={{ display: "flex", alignItems: "center", gap: 8 }}
                      >
                        <span
                          style={{
                            fontSize: 10,
                            color: "#d1d5db",
                            fontVariantNumeric: "tabular-nums",
                            letterSpacing: "0.02em",
                          }}
                        >
                          {Math.round(card.width)} × {Math.round(card.height)}
                        </span>
                        {onRemove && (
                          <button
                            onClick={() => {
                              onRemove(chart.id ?? chartIndex);
                              setCards((prev) =>
                                prev.filter((c) => c.id !== card.id)
                              );
                            }}
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              color: "#f87171",
                              background: "transparent",
                              border: "none",
                              borderRadius: 5,
                              padding: "2px 6px",
                              cursor: "pointer",
                              transition: "background 0.15s, color 0.15s",
                              letterSpacing: "0.03em",
                            }}
                            className="hover:!bg-red-50 hover:!text-red-600"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Chart title */}
                  {chart.title && (
                    <div
                      style={{
                        padding: "10px 16px 0",
                        fontSize: 13,
                        fontWeight: 700,
                        color: "#1e1b4b",
                        letterSpacing: "-0.02em",
                        flexShrink: 0,
                        userSelect: "none",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {chart.title}
                    </div>
                  )}

                  {/* Chart body */}
                  <div
                    style={{ flex: 1, minHeight: 0, padding: "8px 12px 12px" }}
                  >
                    {chart.type && data?.length ? (
                      <div
                        style={{
                          width: "100%",
                          height: "100%",
                          // Disable pointer events while zooming to prevent
                          // chart interaction interfering with pinch/scroll zoom
                          pointerEvents: isZooming ? "none" : "auto",
                        }}
                      >
                        <ChartRenderer chart={chart} data={data} />
                      </div>
                    ) : (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          height: "100%",
                          color: "#d1d5db",
                          fontSize: 12,
                        }}
                      >
                        Invalid or empty chart
                      </div>
                    )}
                  </div>

                  {/* SE resize grip */}
                  {!isPresentationMode && (
                    <div
                      onMouseDown={(e) => onResizeMouseDown(e, card.id, "se")}
                      style={{
                        position: "absolute",
                        bottom: 6,
                        right: 6,
                        width: 14,
                        height: 14,
                        opacity: 0,
                        transition: "opacity 0.2s",
                        cursor: "nwse-resize",
                      }}
                      className="group-hover/card:!opacity-100"
                    >
                      <svg
                        viewBox="0 0 14 14"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M13 1 L13 13 L1 13"
                          stroke="#a5b4fc"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                        <path
                          d="M13 6 L13 13 L6 13"
                          stroke="#6366f1"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                  )}
                </div>

                {/* Edge/corner resize handles */}
                {!isPresentationMode && (
                  <div
                    style={{
                      position: "absolute",
                      inset: -HANDLE_SIZE / 2,
                      pointerEvents: "none",
                    }}
                  >
                    {renderHandles(card)}
                  </div>
                )}

                {/* Hover ring */}
                <div
                  style={{
                    position: "absolute",
                    inset: -2,
                    borderRadius: 18,
                    border: "2px solid transparent",
                    pointerEvents: "none",
                    transition: "border-color 0.2s",
                  }}
                  className="group-hover/card:!border-indigo-300"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Zoom Toolbar ──────────────────────────────────────────────────── */}
      <div className="absolute bottom-4 left-4 z-[99] flex items-center gap-1 bg-white/90 backdrop-blur-md px-2 py-1.5 rounded-xl border border-indigo-100 shadow-lg select-none">
        <button
          onClick={zoomOut}
          disabled={viewport.zoom <= MIN_ZOOM}
          className="w-8 h-8 flex items-center justify-center text-gray-600 rounded-lg transition-all hover:bg-indigo-50 hover:text-indigo-600 active:scale-95 disabled:opacity-30 disabled:pointer-events-none"
          title="Zoom Out (Ctrl + Scroll)"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>

        <button
          onClick={resetView}
          className="px-2 min-w-[56px] text-center font-bold text-[11px] font-mono tracking-tight text-indigo-950 hover:bg-indigo-50 py-1 rounded-md transition-colors"
          title="Reset view (100%)"
        >
          {Math.round(viewport.zoom * 100)}%
        </button>

        <button
          onClick={zoomIn}
          disabled={viewport.zoom >= MAX_ZOOM}
          className="w-8 h-8 flex items-center justify-center text-gray-600 rounded-lg transition-all hover:bg-indigo-50 hover:text-indigo-600 active:scale-95 disabled:opacity-30 disabled:pointer-events-none"
          title="Zoom In (Ctrl + Scroll)"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>

        <div className="w-px h-5 bg-indigo-100 mx-1" />

        <button
          onClick={fitView}
          className="w-8 h-8 flex items-center justify-center text-gray-600 rounded-lg transition-all hover:bg-indigo-50 hover:text-indigo-600 active:scale-95"
          title="Fit all charts in view"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
            <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
            <path d="M3 16v3a2 2 0 0 0 2 2h3" />
            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
          </svg>
        </button>
      </div>

      {/* ── Hint Bar ──────────────────────────────────────────────────────── */}
      <div className="absolute bottom-4 right-4 z-[99] flex items-center gap-2 text-[10px] text-gray-400 bg-white/70 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-gray-100 select-none pointer-events-none">
        <span>
          <kbd className="font-mono bg-gray-100 text-gray-500 px-1 py-0.5 rounded text-[9px]">
            Ctrl
          </kbd>{" "}
          + scroll zoom
        </span>
        <span className="text-gray-200">·</span>
        <span>
          <kbd className="font-mono bg-gray-100 text-gray-500 px-1 py-0.5 rounded text-[9px]">
            Space
          </kbd>{" "}
          + drag pan
        </span>
        <span className="text-gray-200">·</span>
        <span>Middle-click drag pan</span>
      </div>
    </div>
  );
}