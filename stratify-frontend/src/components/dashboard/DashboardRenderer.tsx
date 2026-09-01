import { useMemo, useState, useCallback, useRef, useEffect, memo } from "react";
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

// ✨ How far outside the visible viewport (in world px) a card is still
// mounted with a live chart. Keeps panning smooth (no pop-in) without
// paying for every chart on the canvas.
const VISIBILITY_BUFFER = 400;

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
      x: chart.grid_config.x ?? CANVAS_PADDING + (i % 2) * (CARD_DEFAULT_WIDTH + GAP),
      y: chart.grid_config.y ?? CANVAS_PADDING + Math.floor(i / 2) * (CARD_DEFAULT_HEIGHT + GAP),
      width: chart.grid_config.w ?? chart.grid_config.width ?? CARD_DEFAULT_WIDTH,
      height: chart.grid_config.h ?? chart.grid_config.height ?? CARD_DEFAULT_HEIGHT,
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

// ✨ Isolated, memoized chart body. Only re-renders when its own chart
// config, data, or visibility actually change — NOT when the card is
// dragged/resized/panned (those only touch the position wrapper below).
// This is what stops Chart.js from redoing work on every mouse-move frame.
type ChartCardProps = {
  chart: ChartConfig;
  data: DashboardDataRow[];
  isVisible: boolean;
};

const ChartCard = memo(function ChartCard({ chart, data, isVisible }: ChartCardProps) {
  return (
    <>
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

      <div style={{ flex: 1, minHeight: 0, padding: "8px 12px 12px" }}>
        {chart.type && data?.length ? (
          isVisible ? (
            <div style={{ width: "100%", height: "100%" }}>
              <ChartRenderer chart={chart} data={data} />
            </div>
          ) : (
            // Off-screen placeholder — no Chart.js instance is created here,
            // which is the actual cost we're avoiding.
            <div
              style={{
                width: "100%",
                height: "100%",
                borderRadius: 8,
                background:
                  "repeating-linear-gradient(45deg, #f3f4f6, #f3f4f6 10px, #f9fafb 10px, #f9fafb 20px)",
              }}
            />
          )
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
            {!chart.type ? "Missing chart type" : "No data available"}
          </div>
        )}
      </div>
    </>
  );
});

export default function DashboardRenderer({
  charts,
  data,
  onRemove,
  onLayoutChange,
  isPresentationMode = false,
}: Props) {
  const activeCharts = useMemo(
    () => (charts || []).filter((c) => c != null),
    [charts]
  );

  const chartIndexMap = useMemo(() => {
    const map = new Map<string, number>();

    activeCharts.forEach((chart, i) => {
      map.set((chart.id ?? i).toString(), i);
    });

    return map;
  }, [activeCharts]);

  // ✨ FIX: Safely resolve and normalize all chart configurations ONCE when data or charts change,
  // preventing heavy parsing loops and reference invalidations from running during pan/zoom animations.
  const resolvedChartsMap = useMemo(() => {
    const map = new Map<string, ChartConfig>();
    if (!data || data.length === 0) {
      activeCharts.forEach((chart, i) => {
        map.set((chart.id ?? i).toString(), chart);
      });
      return map;
    }

    const sampleRow = data[0];
    const columns = Object.keys(sampleRow);
    const numericFallback = columns.find((k) => typeof sampleRow[k] === "number") || columns[1] || columns[0];

    activeCharts.forEach((chart, i) => {
      const id = (chart.id ?? i).toString();
      if (!chart.y) {
        map.set(id, chart);
        return;
      }

      const yValue = Array.isArray(chart.y) ? chart.y[0] : chart.y;
      const normalizedY = typeof yValue === 'string' ? yValue.toLowerCase().trim() : '';
      const exactMatch = columns.find((k) => k.toLowerCase().trim() === normalizedY);

      if (!exactMatch) {
        map.set(id, { ...chart, y: numericFallback });
      } else {
        map.set(id, chart);
      }
    });

    return map;
  }, [activeCharts, data]);

  const [cards, setCards] = useState<CardState[]>(() =>
    activeCharts.map((c, i) => buildCard(c, i, i + 1))
  );

  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const [isZooming, setIsZooming] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const isInteractingRef = useRef(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const maxZRef = useRef(activeCharts.length + 1);

  const cardsRef = useRef(cards);
  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);

  const viewportRef = useRef(viewport);
  useEffect(() => {
    viewportRef.current = viewport;
  }, [viewport]);

  // ✨ Track the container's measured size so we can compute what's
  // actually visible in world space for culling.
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setContainerSize({ width, height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ✨ Which card ids currently fall inside the visible viewport (+ buffer).
  // Cards outside this set skip mounting ChartRenderer entirely.
  const visibleCardIds = useMemo(() => {
    if (!containerSize.width || !containerSize.height) return null; // not measured yet — render all
    if (isPresentationMode) return null; // presentation mode fits everything anyway

    const { x, y, zoom } = viewport;
    const worldLeft = -x / zoom - VISIBILITY_BUFFER;
    const worldTop = -y / zoom - VISIBILITY_BUFFER;
    const worldRight = worldLeft + containerSize.width / zoom + VISIBILITY_BUFFER * 2;
    const worldBottom = worldTop + containerSize.height / zoom + VISIBILITY_BUFFER * 2;

    const ids = new Set<string>();
    cards.forEach((c) => {
      const intersects =
        c.x < worldRight &&
        c.x + c.width > worldLeft &&
        c.y < worldBottom &&
        c.y + c.height > worldTop;
      if (intersects) ids.add(c.id);
    });
    return ids;
  }, [cards, viewport, containerSize, isPresentationMode]);

  // Sync cards when activeCharts changes
  useEffect(() => {
    setCards((prev) => {
      const existingMap = new Map(prev.map((c) => [c.id, c]));

      return activeCharts.map((chart, i) => {
        const id = (chart.id ?? i).toString();
        const existingCard = existingMap.get(id);

        if (chart.grid_config) {
          return {
            id,
            x: chart.grid_config.x ?? (existingCard?.x ?? CANVAS_PADDING + (i % 2) * (CARD_DEFAULT_WIDTH + GAP)),
            y: chart.grid_config.y ?? (existingCard?.y ?? CANVAS_PADDING + Math.floor(i / 2) * (CARD_DEFAULT_HEIGHT + GAP)),
            width: chart.grid_config.w ?? chart.grid_config.width ?? (existingCard?.width ?? CARD_DEFAULT_WIDTH),
            height: chart.grid_config.h ?? chart.grid_config.height ?? (existingCard?.height ?? CARD_DEFAULT_HEIGHT),
            zIndex: chart.grid_config.zIndex ?? (existingCard?.zIndex ?? i + 1),
          };
        }

        if (existingCard) return existingCard;

        maxZRef.current += 1;
        return buildCard(chart, i, maxZRef.current);
      });
    });
  }, [activeCharts]);

  // bringToFront
  const bringToFront = useCallback(
    (id: string) => {
      maxZRef.current += 1;
      const z = maxZRef.current;
      const updated = cardsRef.current.map((c) =>
        c.id === id ? { ...c, zIndex: z } : c
      );
      setCards(updated);
      if (onLayoutChange) onLayoutChange(updated);
    },
    [onLayoutChange]
  );

  // fitView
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
  }, []);

  // Presentation mode auto-fit
  useEffect(() => {
    if (isPresentationMode) {
      const timer = setTimeout(fitView, 150);
      return () => clearTimeout(timer);
    }
  }, [isPresentationMode, fitView]);

  // Panning state
  const isPanning = useRef(false);
  const isSpaceDown = useRef(false);
  const panStart = useRef({ mouseX: 0, mouseY: 0, vpX: 0, vpY: 0 });

  // Zoom helpers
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

  // Wheel handler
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
        const nextZoom = clampZoom(viewportRef.current.zoom * (1 + delta * 8));
        zoomToward(screenX, screenY, nextZoom);
      } else {
        const speedX = e.shiftKey ? e.deltaY : e.deltaX;
        const speedY = e.shiftKey ? 0 : e.deltaY;
        setViewport((vp) => ({ ...vp, x: vp.x - speedX, y: vp.y - speedY }));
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

  // Keyboard pan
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

  // Container mouse down (pan)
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

  // Drag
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
              ? { ...c, x: Math.max(0, ds.startCardX + dx), y: Math.max(0, ds.startCardY + dy) }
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
        if (onLayoutChange) onLayoutChange(cardsRef.current);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [bringToFront, onLayoutChange, isPresentationMode]
  );

  // Resize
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
        id, dir,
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
            let x = rs.startX, y = rs.startY, width = rs.startW, height = rs.startH;
            if (rs.dir.includes("e")) width = Math.max(CARD_MIN_WIDTH, rs.startW + dx);
            if (rs.dir.includes("w")) {
              const newW = Math.max(CARD_MIN_WIDTH, rs.startW - dx);
              x = rs.startX + (rs.startW - newW);
              width = newW;
            }
            if (rs.dir.includes("s")) height = Math.max(CARD_MIN_HEIGHT, rs.startH + dy);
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
        if (onLayoutChange) onLayoutChange(cardsRef.current);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [bringToFront, onLayoutChange, isPresentationMode]
  );

  const zoomAtCenter = useCallback(
    (delta: number) => {
      const container = containerRef.current;
      if (!container) return;
      const { width, height } = container.getBoundingClientRect();
      zoomToward(width / 2, height / 2, clampZoom(viewportRef.current.zoom + delta));
    },
    [zoomToward]
  );

  const zoomIn = useCallback(() => zoomAtCenter(ZOOM_STEP), [zoomAtCenter]);
  const zoomOut = useCallback(() => zoomAtCenter(-ZOOM_STEP), [zoomAtCenter]);
  const resetView = useCallback(() => setViewport({ x: 0, y: 0, zoom: 1 }), []);

  const renderHandles = (card: CardState) => {
    const dirs: ResizeDir[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
    const half = HANDLE_SIZE / 2;
    const posStyle = (dir: ResizeDir): React.CSSProperties => {
      const base: React.CSSProperties = { position: "absolute", zIndex: 10, cursor: RESIZE_CURSORS[dir] };
      if (dir === "nw") return { ...base, top: -half, left: -half, width: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "ne") return { ...base, top: -half, right: -half, width: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "sw") return { ...base, bottom: -half, left: -half, width: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "se") return { ...base, bottom: -half, right: -half, width: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "n") return { ...base, top: -half, left: HANDLE_SIZE, right: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "s") return { ...base, bottom: -half, left: HANDLE_SIZE, right: HANDLE_SIZE, height: HANDLE_SIZE };
      if (dir === "w") return { ...base, top: HANDLE_SIZE, bottom: HANDLE_SIZE, left: -half, width: HANDLE_SIZE };
      if (dir === "e") return { ...base, top: HANDLE_SIZE, bottom: HANDLE_SIZE, right: -half, width: HANDLE_SIZE };
      return base;
    };

    return dirs.map((dir) => (
      <div key={dir} style={posStyle(dir)} onMouseDown={(e) => onResizeMouseDown(e, card.id, dir)} className="group">
        {["nw", "ne", "sw", "se"].includes(dir) && (
          <div
            style={{ position: "absolute", inset: 1, borderRadius: 2, background: "rgba(99,102,241,0)", transition: "background 0.15s" }}
            className="group-hover:!bg-indigo-500"
          />
        )}
      </div>
    ));
  };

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

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={containerRef}
        className={`w-full h-full overflow-hidden select-none cursor-default transition-colors      duration-200
          ${isPresentationMode ? "bg-white" : "bg-[#f8f8fc]"}
          bg-[image:radial-gradient(circle_at_1px_1px,_rgba(139,92,246,0.15)_1.5px,     _transparent_0)]`}
        style={{
          backgroundSize: `${28 * viewport.zoom}px ${28 * viewport.zoom}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        }}
        onMouseDown={onContainerMouseDown}
      >
        <div
          style={{
            position: "absolute",
            top: 0, left: 0, width: 0, height: 0,
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            transformOrigin: "0 0",
            transition: isInteracting ? "none" : "transform 0.12s cubic-bezier(0.25, 0.46, 0.45, 0.94)",
            willChange: "transform",
            // ✨ Moved here from per-card: one style write instead of N,
            // and it no longer needs to be threaded into the memoized
            // ChartCard as a prop (which would break the memo).
            pointerEvents: isZooming || isInteracting ? "none" : "auto",
          }}
        >
          {cards.map((card) => {
            const resolvedChart = resolvedChartsMap.get(card.id);
            const chartIndex = chartIndexMap.get(card.id);
            if (!resolvedChart) return null;

            const isVisible = visibleCardIds === null || visibleCardIds.has(card.id);

            return (
              <div
                key={card.id}
                style={{
                  position: "absolute",
                  transform: `translate(${card.x}px, ${card.y}px)`,
                  width: card.width, height: card.height,
                  zIndex: card.zIndex,
                }}
                className="group/card"
                onMouseDown={() => bringToFront(card.id)}
              >
                {/* Card body */}
                <div
                  style={{
                    width: "100%", height: "100%",
                    background: "white",
                    borderRadius: 16,
                    border: "1.5px solid rgba(99,102,241,0.12)",
                    boxShadow: "0 4px 6px -1px rgba(0,0,0,0.06), 0 10px 30px -5px rgba(99,102,241,0.08)",
                    display: "flex", flexDirection: "column",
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
                        display: "flex", alignItems: "center",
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
                          <circle cx="3" cy="3" r="1.2" />
                          <circle cx="9" cy="3" r="1.2" />
                          <circle cx="3" cy="6" r="1.2" />
                          <circle cx="9" cy="6" r="1.2" />
                          <circle cx="3" cy="9" r="1.2" />
                          <circle cx="9" cy="9" r="1.2" />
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
                              onRemove(resolvedChart.id ?? chartIndex);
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
                  )}

                  {/* ✨ Memoized chart title + body — isolated from drag/resize/pan re-renders */}
                  <ChartCard chart={resolvedChart} data={data} isVisible={isVisible} />

                  {/* SE resize grip */}
                  {!isPresentationMode && (
                    <div
                      onMouseDown={(e) => onResizeMouseDown(e, card.id, "se")}
                      style={{
                        position: "absolute", bottom: 6, right: 6,
                        width: 14, height: 14, opacity: 0,
                        transition: "opacity 0.2s", cursor: "nwse-resize",
                      }}
                      className="group-hover/card:!opacity-100"
                    >
                      <svg viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M13 1 L13 13 L1 13" stroke="#a5b4fc" strokeWidth="2" strokeLinecap="round" />
                        <path d="M13 6 L13 13 L6 13" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                    </div>
                  )}
                </div>

                {/* Edge/corner resize handles */}
                {!isPresentationMode && (
                  <div style={{ position: "absolute", inset: -HANDLE_SIZE / 2, pointerEvents: "none" }}>
                    {renderHandles(card)}
                  </div>
                )}

                {/* Hover ring */}
                <div
                  style={{
                    position: "absolute", inset: -2, borderRadius: 18,
                    border: "2px solid transparent", pointerEvents: "none",
                    transition: "border-color 0.2s",
                  }}
                  className="group-hover/card:!border-indigo-300"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Zoom Toolbar */}
      <div className="absolute bottom-4 left-4 z-[99] flex items-center gap-1 bg-white/90 backdrop-blur-md px-2 py-1.5 rounded-xl border border-indigo-100 shadow-lg select-none">
        <button
          onClick={zoomOut}
          disabled={viewport.zoom <= MIN_ZOOM}
          className="w-8 h-8 flex items-center justify-center text-gray-600 rounded-lg transition-all hover:bg-indigo-50 hover:text-indigo-600 active:scale-95 disabled:opacity-30 disabled:pointer-events-none"
          title="Zoom Out (Ctrl + Scroll)"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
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
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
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
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
            <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
            <path d="M3 16v3a2 2 0 0 0 2 2h3" />
            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
          </svg>
        </button>
      </div>

      {/* Hint Bar */}
      <div className="absolute bottom-4 right-4 z-[99] flex items-center gap-2 text-[10px] text-gray-400 bg-white/70 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-gray-100 select-none pointer-events-none">
        <span>
          <kbd className="font-mono bg-gray-100 text-gray-500 px-1 py-0.5 rounded text-[9px]">Ctrl</kbd> + scroll zoom
        </span>
        <span className="text-gray-200">·</span>
        <span>
          <kbd className="font-mono bg-gray-100 text-gray-500 px-1 py-0.5 rounded text-[9px]">Space</kbd> + drag pan
        </span>
        <span className="text-gray-200">·</span>
        <span>Middle-click drag pan</span>
      </div>
    </div>
  );
}