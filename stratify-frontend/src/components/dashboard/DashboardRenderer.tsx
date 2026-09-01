import {
  useMemo,
  useState,
  useCallback,
  useRef,
  useEffect,
  memo,
} from "react";

import ChartRenderer from "../../components/dashboard/ChartRenderer";
import type {
  ChartConfig,
  DashboardDataRow,
} from "./types/dashboard.types";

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

/**
 * Charts within this distance from the viewport
 * remain mounted.
 *
 * This prevents Chart.js from constantly mounting
 * and unmounting while the user pans.
 */
const VISIBILITY_BUFFER = 400;

/*
 * Stable identity for charts that come from older data without chart.id.
 *
 * Prefer chart.id from the backend. For legacy charts, keep a generated ID
 * attached to the chart object for as long as that object remains in memory.
 * This prevents a simple removal from changing the identity of every chart
 * after it.
 */
function createStableChartIdFactory() {
  const ids = new WeakMap<object, string>();
  let sequence = 0;

  return (chart: ChartConfig): string => {
    if (chart.id != null) {
      return String(chart.id);
    }

    const existing = ids.get(chart as object);
    if (existing) {
      return existing;
    }

    const id = `legacy-chart-${++sequence}`;
    ids.set(chart as object, id);
    return id;
  };
}

type ResizeDir =
  | "n"
  | "s"
  | "e"
  | "w"
  | "ne"
  | "nw"
  | "se"
  | "sw";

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

/* =========================================================
   HELPERS
========================================================= */

function clampZoom(z: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

function buildCard(
  chart: ChartConfig,
  index: number,
  zIndex: number,
  id: string
): CardState {
  const grid = chart.grid_config;

  if (grid) {
    return {
      id,

      x:
        grid.x ??
        CANVAS_PADDING +
          (index % 2) * (CARD_DEFAULT_WIDTH + GAP),

      y:
        grid.y ??
        CANVAS_PADDING +
          Math.floor(index / 2) *
            (CARD_DEFAULT_HEIGHT + GAP),

      width:
        grid.w ??
        grid.width ??
        CARD_DEFAULT_WIDTH,

      height:
        grid.h ??
        grid.height ??
        CARD_DEFAULT_HEIGHT,

      zIndex: grid.zIndex ?? zIndex,
    };
  }

  const col = index % 2;
  const row = Math.floor(index / 2);

  const isKpi = chart.type === "kpi_card";

  return {
    id,

    x:
      CANVAS_PADDING +
      col * (CARD_DEFAULT_WIDTH + GAP),

    y:
      CANVAS_PADDING +
      row * (CARD_DEFAULT_HEIGHT + GAP),

    width: isKpi ? 320 : CARD_DEFAULT_WIDTH,

    height: isKpi ? 180 : CARD_DEFAULT_HEIGHT,

    zIndex,
  };
}

/* =========================================================
   MEMOIZED CHART CARD
========================================================= */

type ChartCardProps = {
  chart: ChartConfig;
  data: DashboardDataRow[];
  isVisible: boolean;
};

const ChartCard = memo(function ChartCard({
  chart,
  data,
  isVisible,
}: ChartCardProps) {
  return (
    <>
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
        style={{
          flex: 1,
          minHeight: 0,
          padding: "8px 12px 12px",
        }}
      >
        {!chart.type ? (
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
            Missing chart type
          </div>
        ) : !data?.length ? (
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
            No data available
          </div>
        ) : isVisible ? (
          /*
           * IMPORTANT:
           *
           * ChartRenderer is the actual chart renderer.
           * DashboardRenderer only controls:
           *
           * - card positioning
           * - visibility
           * - viewport
           * - interaction
           *
           * Keeping ChartRenderer isolated here prevents
           * unnecessary chart recreation while dragging.
           */
          <div
            style={{
              width: "100%",
              height: "100%",
            }}
          >
            <ChartRenderer
              chart={chart}
              data={data}
            />
          </div>
        ) : (
          /*
           * Off-screen placeholder.
           *
           * No ChartRenderer means no Chart.js instance
           * is created for cards that are far outside
           * the visible viewport.
           */
          <div
            style={{
              width: "100%",
              height: "100%",
              borderRadius: 8,
              background:
                "repeating-linear-gradient(" +
                "45deg, " +
                "#f3f4f6, " +
                "#f3f4f6 10px, " +
                "#f9fafb 10px, " +
                "#f9fafb 20px)",
            }}
          />
        )}
      </div>
    </>
  );
});

/* =========================================================
   MAIN DASHBOARD RENDERER
========================================================= */

export default function DashboardRenderer({
  charts,
  data,
  onRemove,
  onLayoutChange,
  isPresentationMode = false,
}: Props) {
  /* =======================================================
     ACTIVE CHARTS
  ======================================================= */

  const activeCharts = useMemo(() => {
    return (charts || []).filter(
      (chart): chart is ChartConfig => chart != null
    );
  }, [charts]);

  /*
   * One identity generator lives for the lifetime of this dashboard.
   * Existing charts therefore keep the same React key when another chart
   * is removed.
   */
  const stableChartIdFactoryRef = useRef<
    ReturnType<typeof createStableChartIdFactory> | null
  >(null);

  if (!stableChartIdFactoryRef.current) {
    stableChartIdFactoryRef.current = createStableChartIdFactory();
  }

  const getStableChartId = useCallback((chart: ChartConfig) => {
    return stableChartIdFactoryRef.current!(chart);
  }, []);

  /*
   * Current index lookup is used ONLY for legacy onRemove callbacks.
   * It is deliberately NOT used as the React key/card identity.
   */
  const chartIndexMap = useMemo(() => {
    const map = new Map<string, number>();

    activeCharts.forEach((chart, index) => {
      map.set(getStableChartId(chart), index);
    });

    return map;
  }, [activeCharts, getStableChartId]);

  /* =======================================================
     RESOLVE CHART CONFIGURATION
     
     This happens only when charts/data change.
     
     It does NOT execute during:
     
     - dragging
     - resizing
     - panning
     - zooming
  ======================================================= */

  const resolvedChartsMap = useMemo(() => {
    const map = new Map<string, ChartConfig>();

    if (!data || data.length === 0) {
      activeCharts.forEach((chart, index) => {
        map.set(getStableChartId(chart), chart);
      });

      return map;
    }

    const sampleRow = data[0];

    const columns = Object.keys(sampleRow);

    /*
     * Find a reasonable numeric fallback.
     *
     * Used only when a chart references a column
     * that doesn't exist anymore.
     */
    const numericFallback =
      columns.find(
        (column) =>
          typeof sampleRow[column] === "number"
      ) ??
      columns[1] ??
      columns[0];

    /*
     * Create normalized column lookup once.
     *
     * This avoids repeatedly doing:
     *
     * column.toLowerCase()
     *
     * for every chart.
     */
    const normalizedColumns = new Map<string, string>();

    columns.forEach((column) => {
      normalizedColumns.set(
        column.toLowerCase().trim(),
        column
      );
    });

    activeCharts.forEach((chart, index) => {
      const id = getStableChartId(chart);

      /*
       * Some chart types don't require a Y field.
       */
      if (!chart.y) {
        map.set(id, chart);
        return;
      }

      const yValue = Array.isArray(chart.y)
        ? chart.y[0]
        : chart.y;

      const normalizedY =
        typeof yValue === "string"
          ? yValue.toLowerCase().trim()
          : "";

      const exactMatch =
        normalizedColumns.get(normalizedY);

      if (!exactMatch) {
        map.set(id, {
          ...chart,
          y: numericFallback,
        });
      } else {
        map.set(id, chart);
      }
    });

    return map;
  }, [activeCharts, data]);

  /* =======================================================
     CARD STATE
  ======================================================= */

  const [cards, setCards] = useState<CardState[]>(() =>
    activeCharts.map((chart, index) =>
      buildCard(
        chart,
        index,
        index + 1,
        getStableChartId(chart)
      )
    )
  );

  /* =======================================================
     VIEWPORT
  ======================================================= */

  const [viewport, setViewport] =
    useState<Viewport>({
      x: 0,
      y: 0,
      zoom: 1,
    });

  const [isZooming, setIsZooming] =
    useState(false);

  const [isInteracting, setIsInteracting] =
    useState(false);

  const isInteractingRef =
    useRef(false);

  /* =======================================================
     REFS
  ======================================================= */

  const containerRef =
    useRef<HTMLDivElement>(null);

  const maxZRef =
    useRef(activeCharts.length + 1);

  const cardsRef =
    useRef<CardState[]>(cards);

  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);

  const viewportRef =
    useRef<Viewport>(viewport);

  useEffect(() => {
    viewportRef.current = viewport;
  }, [viewport]);

  /* =======================================================
     CONTAINER SIZE
  ======================================================= */

  const [containerSize, setContainerSize] =
    useState({
      width: 0,
      height: 0,
    });

  useEffect(() => {
    const element = containerRef.current;

    if (!element) return;

    const resizeObserver =
      new ResizeObserver((entries) => {
        const entry = entries[0];

        if (!entry) return;

        const {
          width,
          height,
        } = entry.contentRect;

        setContainerSize({
          width,
          height,
        });
      });

    resizeObserver.observe(element);

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  /* =======================================================
     VISIBLE CARDS
     
     Only cards inside the viewport + buffer mount
     ChartRenderer.
  ======================================================= */

  const visibleCardIds = useMemo(() => {
    if (
      !containerSize.width ||
      !containerSize.height
    ) {
      return null;
    }

    /*
     * Presentation mode displays everything.
     */
    if (isPresentationMode) {
      return null;
    }

    const {
      x,
      y,
      zoom,
    } = viewport;

    const worldLeft =
      -x / zoom -
      VISIBILITY_BUFFER;

    const worldTop =
      -y / zoom -
      VISIBILITY_BUFFER;

    const worldRight =
      worldLeft +
      containerSize.width / zoom +
      VISIBILITY_BUFFER * 2;

    const worldBottom =
      worldTop +
      containerSize.height / zoom +
      VISIBILITY_BUFFER * 2;

    const visibleIds =
      new Set<string>();

    cards.forEach((card) => {
      const intersects =
        card.x < worldRight &&
        card.x + card.width > worldLeft &&
        card.y < worldBottom &&
        card.y + card.height > worldTop;

      if (intersects) {
        visibleIds.add(card.id);
      }
    });

    return visibleIds;
  }, [
    cards,
    viewport,
    containerSize,
    isPresentationMode,
  ]);

  /* =======================================================
     SYNC CARDS WHEN CHARTS CHANGE
  ======================================================= */

  useEffect(() => {
    setCards((previousCards) => {
      const existingMap =
        new Map(
          previousCards.map((card) => [
            card.id,
            card,
          ])
        );

      return activeCharts.map(
        (chart, index) => {
          const id = getStableChartId(chart);

          const existingCard =
            existingMap.get(id);

          /* Preserve grid configuration */
          if (chart.grid_config) {
            return {
              id,

              x:
                chart.grid_config.x ??
                existingCard?.x ??
                CANVAS_PADDING +
                  (index % 2) *
                    (CARD_DEFAULT_WIDTH +
                      GAP),

              y:
                chart.grid_config.y ??
                existingCard?.y ??
                CANVAS_PADDING +
                  Math.floor(index / 2) *
                    (CARD_DEFAULT_HEIGHT +
                      GAP),

              width:
                chart.grid_config.w ??
                chart.grid_config.width ??
                existingCard?.width ??
                CARD_DEFAULT_WIDTH,

              height:
                chart.grid_config.h ??
                chart.grid_config.height ??
                existingCard?.height ??
                CARD_DEFAULT_HEIGHT,

              zIndex:
                chart.grid_config.zIndex ??
                existingCard?.zIndex ??
                index + 1,
            };
          }

          /*
           * Existing chart:
           *
           * Keep the user's position and size.
           */
          if (existingCard) {
            return existingCard;
          }

          /*
           * New chart.
           */
          maxZRef.current += 1;

          return buildCard(
            chart,
            index,
            maxZRef.current,
            getStableChartId(chart)
          );
        }
      );
    });
  }, [activeCharts, getStableChartId]);

  /* =======================================================
     BRING CARD TO FRONT
  ======================================================= */

  const bringToFront = useCallback(
    (id: string) => {
      maxZRef.current += 1;

      const z =
        maxZRef.current;

      const updated =
        cardsRef.current.map(
          (card) =>
            card.id === id
              ? {
                  ...card,
                  zIndex: z,
                }
              : card
        );

      setCards(updated);

      onLayoutChange?.(updated);
    },
    [onLayoutChange]
  );

  /* =======================================================
     FIT VIEW
  ======================================================= */

  const fitView = useCallback(() => {
    const container =
      containerRef.current;

    const currentCards =
      cardsRef.current;

    if (
      !container ||
      currentCards.length === 0
    ) {
      return;
    }

    const {
      width: containerWidth,
      height: containerHeight,
    } =
      container.getBoundingClientRect();

    const minX = Math.min(
      ...currentCards.map(
        (card) => card.x
      )
    );

    const minY = Math.min(
      ...currentCards.map(
        (card) => card.y
      )
    );

    const maxX = Math.max(
      ...currentCards.map(
        (card) =>
          card.x + card.width
      )
    );

    const maxY = Math.max(
      ...currentCards.map(
        (card) =>
          card.y + card.height
      )
    );

    const contentWidth =
      maxX -
      minX +
      CANVAS_PADDING * 2;

    const contentHeight =
      maxY -
      minY +
      CANVAS_PADDING * 2;

    const zoom = clampZoom(
      Math.min(
        containerWidth /
          contentWidth,

        containerHeight /
          contentHeight,

        1
      )
    );

    setViewport({
      zoom,

      x:
        (containerWidth -
          contentWidth * zoom) /
          2 -
        minX * zoom +
        CANVAS_PADDING * zoom,

      y:
        (containerHeight -
          contentHeight * zoom) /
          2 -
        minY * zoom +
        CANVAS_PADDING * zoom,
    });
  }, []);

  /* =======================================================
     PRESENTATION MODE AUTO FIT
  ======================================================= */

  useEffect(() => {
    if (!isPresentationMode) {
      return;
    }

    const timer =
      setTimeout(
        fitView,
        150
      );

    return () =>
      clearTimeout(timer);
  }, [
    isPresentationMode,
    fitView,
  ]);

  /* =======================================================
     PANNING
  ======================================================= */

  const isPanning =
    useRef(false);

  const isSpaceDown =
    useRef(false);

  const panStart =
    useRef({
      mouseX: 0,
      mouseY: 0,
      vpX: 0,
      vpY: 0,
    });

  /* =======================================================
     ZOOM
  ======================================================= */

  const zoomToward = useCallback(
    (
      screenX: number,
      screenY: number,
      nextZoom: number
    ) => {
      const clamped =
        clampZoom(nextZoom);

      setViewport((previous) => {
        const scale =
          clamped /
          previous.zoom;

        return {
          zoom: clamped,

          x:
            screenX -
            (screenX -
              previous.x) *
              scale,

          y:
            screenY -
            (screenY -
              previous.y) *
              scale,
        };
      });
    },
    []
  );

  /* =======================================================
     WHEEL
  ======================================================= */

  useEffect(() => {
    const container =
      containerRef.current;

    if (!container) {
      return;
    }

    let timer:
      | ReturnType<typeof setTimeout>
      | undefined;

    const onWheel = (
      event: WheelEvent
    ) => {
      event.preventDefault();

      isInteractingRef.current =
        true;

      setIsInteracting(true);

      const rect =
        container.getBoundingClientRect();

      const screenX =
        event.clientX -
        rect.left;

      const screenY =
        event.clientY -
        rect.top;

      /*
       * Ctrl / Cmd + scroll = zoom
       */
      if (
        event.ctrlKey ||
        event.metaKey
      ) {
        setIsZooming(true);

        const delta =
          -event.deltaY *
          ZOOM_SENSITIVITY;

        const nextZoom =
          clampZoom(
            viewportRef.current.zoom *
              (1 + delta * 8)
          );

        zoomToward(
          screenX,
          screenY,
          nextZoom
        );
      } else {
        /*
         * Normal scroll = pan
         */
        const speedX =
          event.shiftKey
            ? event.deltaY
            : event.deltaX;

        const speedY =
          event.shiftKey
            ? 0
            : event.deltaY;

        setViewport((current) => ({
          ...current,

          x:
            current.x -
            speedX,

          y:
            current.y -
            speedY,
        }));
      }

      if (timer) {
        clearTimeout(timer);
      }

      timer = setTimeout(() => {
        isInteractingRef.current =
          false;

        setIsInteracting(false);
        setIsZooming(false);
      }, 100);
    };

    container.addEventListener(
      "wheel",
      onWheel,
      {
        passive: false,
      }
    );

    return () => {
      container.removeEventListener(
        "wheel",
        onWheel
      );

      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [zoomToward]);

  /* =======================================================
     SPACE KEY PAN
  ======================================================= */

  useEffect(() => {
    const onKeyDown = (
      event: KeyboardEvent
    ) => {
      if (
        event.code === "Space" &&
        !event.repeat
      ) {
        if (
          document.activeElement
            ?.tagName === "INPUT"
        ) {
          return;
        }

        event.preventDefault();

        isSpaceDown.current =
          true;

        if (containerRef.current) {
          containerRef.current.style.cursor =
            "grab";
        }
      }
    };

    const onKeyUp = (
      event: KeyboardEvent
    ) => {
      if (
        event.code === "Space"
      ) {
        isSpaceDown.current =
          false;

        if (containerRef.current) {
          containerRef.current.style.cursor =
            "";
        }
      }
    };

    window.addEventListener(
      "keydown",
      onKeyDown
    );

    window.addEventListener(
      "keyup",
      onKeyUp
    );

    return () => {
      window.removeEventListener(
        "keydown",
        onKeyDown
      );

      window.removeEventListener(
        "keyup",
        onKeyUp
      );
    };
  }, []);

  /* =======================================================
     CONTAINER PAN
  ======================================================= */

  const onContainerMouseDown =
    useCallback(
      (
        event: React.MouseEvent
      ) => {
        const isMiddle =
          event.button === 1;

        const isSpacePan =
          event.button === 0 &&
          isSpaceDown.current;

        if (
          !isMiddle &&
          !isSpacePan
        ) {
          return;
        }

        event.preventDefault();

        isPanning.current =
          true;

        isInteractingRef.current =
          true;

        setIsInteracting(true);

        if (containerRef.current) {
          containerRef.current.style.cursor =
            "grabbing";
        }

        panStart.current = {
          mouseX: event.clientX,
          mouseY: event.clientY,

          vpX:
            viewportRef.current.x,

          vpY:
            viewportRef.current.y,
        };

        const onMove = (
          moveEvent: MouseEvent
        ) => {
          if (
            !isPanning.current
          ) {
            return;
          }

          const dx =
            moveEvent.clientX -
            panStart.current
              .mouseX;

          const dy =
            moveEvent.clientY -
            panStart.current
              .mouseY;

          setViewport((current) => ({
            ...current,

            x:
              panStart.current
                .vpX + dx,

            y:
              panStart.current
                .vpY + dy,
          }));
        };

        const onUp = () => {
          isPanning.current =
            false;

          isInteractingRef.current =
            false;

          setIsInteracting(false);

          if (containerRef.current) {
            containerRef.current.style.cursor =
              isSpaceDown.current
                ? "grab"
                : "";
          }

          window.removeEventListener(
            "mousemove",
            onMove
          );

          window.removeEventListener(
            "mouseup",
            onUp
          );
        };

        window.addEventListener(
          "mousemove",
          onMove
        );

        window.addEventListener(
          "mouseup",
          onUp
        );
      },
      []
    );

  /* =======================================================
     DRAG
  ======================================================= */

  const dragState =
    useRef<{
      id: string;
      startMouseX: number;
      startMouseY: number;
      startCardX: number;
      startCardY: number;
    } | null>(null);

  const onDragMouseDown =
    useCallback(
      (
        event: React.MouseEvent,
        id: string
      ) => {
        if (
          isSpaceDown.current ||
          isPresentationMode
        ) {
          return;
        }

        event.preventDefault();

        bringToFront(id);

        const card =
          cardsRef.current.find(
            (item) =>
              item.id === id
          );

        if (!card) {
          return;
        }

        isInteractingRef.current =
          true;

        setIsInteracting(true);

        dragState.current = {
          id,

          startMouseX:
            event.clientX,

          startMouseY:
            event.clientY,

          startCardX:
            card.x,

          startCardY:
            card.y,
        };

        const onMove = (
          moveEvent: MouseEvent
        ) => {
          const drag =
            dragState.current;

          if (!drag) {
            return;
          }

          const zoom =
            viewportRef.current.zoom;

          const dx =
            (moveEvent.clientX -
              drag.startMouseX) /
            zoom;

          const dy =
            (moveEvent.clientY -
              drag.startMouseY) /
            zoom;

          setCards((previous) =>
            previous.map(
              (item) =>
                item.id === drag.id
                  ? {
                      ...item,

                      x: Math.max(
                        0,
                        drag.startCardX +
                          dx
                      ),

                      y: Math.max(
                        0,
                        drag.startCardY +
                          dy
                      ),
                    }
                  : item
            )
          );
        };

        const onUp = () => {
          dragState.current =
            null;

          isInteractingRef.current =
            false;

          setIsInteracting(false);

          window.removeEventListener(
            "mousemove",
            onMove
          );

          window.removeEventListener(
            "mouseup",
            onUp
          );

          onLayoutChange?.(
            cardsRef.current
          );
        };

        window.addEventListener(
          "mousemove",
          onMove
        );

        window.addEventListener(
          "mouseup",
          onUp
        );
      },
      [
        bringToFront,
        onLayoutChange,
        isPresentationMode,
      ]
    );

  /* =======================================================
     RESIZE
  ======================================================= */

  const resizeState =
    useRef<{
      id: string;
      dir: ResizeDir;
      startMouseX: number;
      startMouseY: number;
      startX: number;
      startY: number;
      startW: number;
      startH: number;
    } | null>(null);

  const onResizeMouseDown =
    useCallback(
      (
        event: React.MouseEvent,
        id: string,
        dir: ResizeDir
      ) => {
        if (isPresentationMode) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();

        bringToFront(id);

        const card =
          cardsRef.current.find(
            (item) =>
              item.id === id
          );

        if (!card) {
          return;
        }

        isInteractingRef.current =
          true;

        setIsInteracting(true);

        resizeState.current = {
          id,
          dir,

          startMouseX:
            event.clientX,

          startMouseY:
            event.clientY,

          startX: card.x,
          startY: card.y,

          startW: card.width,
          startH: card.height,
        };

        const onMove = (
          moveEvent: MouseEvent
        ) => {
          const resize =
            resizeState.current;

          if (!resize) {
            return;
          }

          const zoom =
            viewportRef.current.zoom;

          const dx =
            (moveEvent.clientX -
              resize.startMouseX) /
            zoom;

          const dy =
            (moveEvent.clientY -
              resize.startMouseY) /
            zoom;

          setCards((previous) =>
            previous.map(
              (item) => {
                if (
                  item.id !==
                  resize.id
                ) {
                  return item;
                }

                let x =
                  resize.startX;

                let y =
                  resize.startY;

                let width =
                  resize.startW;

                let height =
                  resize.startH;

                if (
                  resize.dir.includes(
                    "e"
                  )
                ) {
                  width =
                    Math.max(
                      CARD_MIN_WIDTH,
                      resize.startW +
                        dx
                    );
                }

                if (
                  resize.dir.includes(
                    "w"
                  )
                ) {
                  const newWidth =
                    Math.max(
                      CARD_MIN_WIDTH,
                      resize.startW -
                        dx
                    );

                  x =
                    resize.startX +
                    (resize.startW -
                      newWidth);

                  width =
                    newWidth;
                }

                if (
                  resize.dir.includes(
                    "s"
                  )
                ) {
                  height =
                    Math.max(
                      CARD_MIN_HEIGHT,
                      resize.startH +
                        dy
                    );
                }

                if (
                  resize.dir.includes(
                    "n"
                  )
                ) {
                  const newHeight =
                    Math.max(
                      CARD_MIN_HEIGHT,
                      resize.startH -
                        dy
                    );

                  y =
                    resize.startY +
                    (resize.startH -
                      newHeight);

                  height =
                    newHeight;
                }

                return {
                  ...item,
                  x,
                  y,
                  width,
                  height,
                };
              }
            )
          );
        };

        const onUp = () => {
          resizeState.current =
            null;

          isInteractingRef.current =
            false;

          setIsInteracting(false);

          window.removeEventListener(
            "mousemove",
            onMove
          );

          window.removeEventListener(
            "mouseup",
            onUp
          );

          onLayoutChange?.(
            cardsRef.current
          );
        };

        window.addEventListener(
          "mousemove",
          onMove
        );

        window.addEventListener(
          "mouseup",
          onUp
        );
      },
      [
        bringToFront,
        onLayoutChange,
        isPresentationMode,
      ]
    );

  /* =======================================================
     ZOOM CONTROLS
  ======================================================= */

  const zoomAtCenter =
    useCallback(
      (delta: number) => {
        const container =
          containerRef.current;

        if (!container) {
          return;
        }

        const {
          width,
          height,
        } =
          container.getBoundingClientRect();

        zoomToward(
          width / 2,
          height / 2,

          clampZoom(
            viewportRef.current.zoom +
              delta
          )
        );
      },
      [zoomToward]
    );

  const zoomIn =
    useCallback(
      () =>
        zoomAtCenter(
          ZOOM_STEP
        ),
      [zoomAtCenter]
    );

  const zoomOut =
    useCallback(
      () =>
        zoomAtCenter(
          -ZOOM_STEP
        ),
      [zoomAtCenter]
    );

  const resetView =
    useCallback(() => {
      setViewport({
        x: 0,
        y: 0,
        zoom: 1,
      });
    }, []);

  /* =======================================================
     RESIZE HANDLES
  ======================================================= */

  const renderHandles =
    useCallback(
      (card: CardState) => {
        const directions: ResizeDir[] =
          [
            "n",
            "s",
            "e",
            "w",
            "ne",
            "nw",
            "se",
            "sw",
          ];

        const half =
          HANDLE_SIZE / 2;

        const getPositionStyle = (
          dir: ResizeDir
        ): React.CSSProperties => {
          const base: React.CSSProperties =
            {
              position:
                "absolute",

              zIndex: 10,

              cursor:
                RESIZE_CURSORS[
                  dir
                ],
            };

          if (dir === "nw") {
            return {
              ...base,

              top: -half,
              left: -half,

              width:
                HANDLE_SIZE,

              height:
                HANDLE_SIZE,
            };
          }

          if (dir === "ne") {
            return {
              ...base,

              top: -half,
              right: -half,

              width:
                HANDLE_SIZE,

              height:
                HANDLE_SIZE,
            };
          }

          if (dir === "sw") {
            return {
              ...base,

              bottom: -half,
              left: -half,

              width:
                HANDLE_SIZE,

              height:
                HANDLE_SIZE,
            };
          }

          if (dir === "se") {
            return {
              ...base,

              bottom: -half,
              right: -half,

              width:
                HANDLE_SIZE,

              height:
                HANDLE_SIZE,
            };
          }

          if (dir === "n") {
            return {
              ...base,

              top: -half,
              left: HANDLE_SIZE,
              right: HANDLE_SIZE,

              height:
                HANDLE_SIZE,
            };
          }

          if (dir === "s") {
            return {
              ...base,

              bottom: -half,
              left: HANDLE_SIZE,
              right: HANDLE_SIZE,

              height:
                HANDLE_SIZE,
            };
          }

          if (dir === "w") {
            return {
              ...base,

              top: HANDLE_SIZE,
              bottom: HANDLE_SIZE,
              left: -half,

              width:
                HANDLE_SIZE,
            };
          }

          if (dir === "e") {
            return {
              ...base,

              top: HANDLE_SIZE,
              bottom: HANDLE_SIZE,
              right: -half,

              width:
                HANDLE_SIZE,
            };
          }

          return base;
        };

        return directions.map(
          (direction) => (
            <div
              key={direction}
              style={getPositionStyle(
                direction
              )}
              onMouseDown={(event) =>
                onResizeMouseDown(
                  event,
                  card.id,
                  direction
                )
              }
              className="group"
            >
              {[
                "nw",
                "ne",
                "sw",
                "se",
              ].includes(
                direction
              ) && (
                <div
                  style={{
                    position:
                      "absolute",

                    inset: 1,

                    borderRadius: 2,

                    background:
                      "rgba(99,102,241,0)",

                    transition:
                      "background 0.15s",
                  }}
                  className="group-hover:!bg-indigo-500"
                />
              )}
            </div>
          )
        );
      },
      [onResizeMouseDown]
    );

  /* =======================================================
     EMPTY STATE
  ======================================================= */

  if (activeCharts.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-400 text-sm select-none">
        <div className="text-center space-y-2">
          <div className="text-4xl opacity-30">
            ⬚
          </div>

          <p>
            No charts yet — use AI or
            tools to generate
          </p>
        </div>
      </div>
    );
  }

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* ===================================================
          CANVAS
      =================================================== */}

      <div
        ref={containerRef}
        className={`
          w-full
          h-full
          overflow-hidden
          select-none
          cursor-default
          transition-colors
          duration-200

          ${
            isPresentationMode
              ? "bg-white"
              : "bg-[#f8f8fc]"
          }

          bg-[image:radial-gradient(circle_at_1px_1px,_rgba(139,92,246,0.15)_1.5px,_transparent_0)]
        `}
        style={{
          backgroundSize:
            `${28 * viewport.zoom}px ${28 * viewport.zoom}px`,

          backgroundPosition:
            `${viewport.x}px ${viewport.y}px`,
        }}
        onMouseDown={
          onContainerMouseDown
        }
      >
        {/* =================================================
            WORLD
        ================================================= */}

        <div
          style={{
            position:
              "absolute",

            top: 0,
            left: 0,

            width: 0,
            height: 0,

            transform:
              `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,

            transformOrigin:
              "0 0",

            transition:
              isInteracting
                ? "none"
                : "transform 0.12s cubic-bezier(0.25, 0.46, 0.45, 0.94)",

            willChange:
              "transform",

            /*
             * Disable pointer events while zooming/
             * interacting to prevent unnecessary events.
             */
            pointerEvents:
              isZooming ||
              isInteracting
                ? "none"
                : "auto",
          }}
        >
          {/* =================================================
              CHART CARDS
          ================================================= */}

          {cards.map((card) => {
            const resolvedChart =
              resolvedChartsMap.get(
                card.id
              );

            if (!resolvedChart) {
              return null;
            }

            const isVisible =
              visibleCardIds ===
                null ||
              visibleCardIds.has(
                card.id
              );

            return (
              <div
                key={card.id}
                style={{
                  position:
                    "absolute",

                  transform:
                    `translate(${card.x}px, ${card.y}px)`,

                  width:
                    card.width,

                  height:
                    card.height,

                  zIndex:
                    card.zIndex,
                }}
                className="group/card"
                onMouseDown={() =>
                  bringToFront(
                    card.id
                  )
                }
              >
                {/* =========================================
                    CARD
                ========================================= */}

                <div
                  style={{
                    width:
                      "100%",

                    height:
                      "100%",

                    background:
                      "white",

                    borderRadius:
                      16,

                    border:
                      "1.5px solid rgba(99,102,241,0.12)",

                    boxShadow:
                      "0 4px 6px -1px rgba(0,0,0,0.06), 0 10px 30px -5px rgba(99,102,241,0.08)",

                    display:
                      "flex",

                    flexDirection:
                      "column",

                    overflow:
                      "hidden",

                    transition:
                      "box-shadow 0.2s, border-color 0.2s",

                    position:
                      "relative",
                  }}
                  className="
                    group-hover/card:!border-indigo-300
                    group-hover/card:!shadow-xl
                  "
                >
                  {/* =======================================
                      TOOLBAR
                  ======================================= */}

                  {!isPresentationMode && (
                    <div
                      style={{
                        display:
                          "flex",

                        alignItems:
                          "center",

                        justifyContent:
                          "space-between",

                        padding:
                          "10px 14px 8px",

                        borderBottom:
                          "1px solid rgba(0,0,0,0.05)",

                        flexShrink:
                          0,

                        background:
                          "linear-gradient(to bottom, rgba(248,248,252,0.9), rgba(255,255,255,0))",
                      }}
                    >
                      {/* Drag handle */}

                      <div
                        onMouseDown={(
                          event
                        ) =>
                          onDragMouseDown(
                            event,
                            card.id
                          )
                        }
                        style={{
                          display:
                            "flex",

                          alignItems:
                            "center",

                          gap: 5,

                          cursor:
                            "grab",

                          padding:
                            "3px 8px",

                          borderRadius:
                            6,

                          userSelect:
                            "none",

                          fontSize:
                            11,

                          fontWeight:
                            600,

                          letterSpacing:
                            "0.04em",

                          color:
                            "#9ca3af",

                          background:
                            "transparent",

                          transition:
                            "background 0.15s, color 0.15s",
                        }}
                        className="
                          hover:!bg-indigo-50
                          hover:!text-indigo-500
                          active:cursor-grabbing
                        "
                        title="Drag to move"
                      >
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 12 12"
                          fill="currentColor"
                        >
                          <circle
                            cx="3"
                            cy="3"
                            r="1.2"
                          />

                          <circle
                            cx="9"
                            cy="3"
                            r="1.2"
                          />

                          <circle
                            cx="3"
                            cy="6"
                            r="1.2"
                          />

                          <circle
                            cx="9"
                            cy="6"
                            r="1.2"
                          />

                          <circle
                            cx="3"
                            cy="9"
                            r="1.2"
                          />

                          <circle
                            cx="9"
                            cy="9"
                            r="1.2"
                          />
                        </svg>

                        MOVE
                      </div>

                      {/* Card controls */}

                      <div
                        style={{
                          display:
                            "flex",

                          alignItems:
                            "center",

                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            fontSize:
                              10,

                            color:
                              "#d1d5db",

                            fontVariantNumeric:
                              "tabular-nums",

                            letterSpacing:
                              "0.02em",
                          }}
                        >
                          {Math.round(
                            card.width
                          )}{" "}
                          ×{" "}
                          {Math.round(
                            card.height
                          )}
                        </span>

                        {onRemove && (
                          <button
                            onClick={(
                              event
                            ) => {
                              event.stopPropagation();

                              const currentIndex =
                                chartIndexMap.get(card.id);

                              // Prefer the real backend ID. For legacy charts,
                              // preserve the parent's existing index-based API.
                              onRemove(
                                resolvedChart.id ??
                                  currentIndex ??
                                  card.id
                              );

                              setCards(
                                (
                                  previous
                                ) =>
                                  previous.filter(
                                    (item) =>
                                      item.id !==
                                      card.id
                                  )
                              );
                            }}
                            style={{
                              fontSize:
                                11,

                              fontWeight:
                                600,

                              color:
                                "#f87171",

                              background:
                                "transparent",

                              border:
                                "none",

                              borderRadius:
                                5,

                              padding:
                                "2px 6px",

                              cursor:
                                "pointer",

                              transition:
                                "background 0.15s, color 0.15s",

                              letterSpacing:
                                "0.03em",
                            }}
                            className="
                              hover:!bg-red-50
                              hover:!text-red-600
                            "
                            title="Remove chart"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* =======================================
                      CHART RENDERING
                  ======================================= */}

                  <ChartCard
                    chart={resolvedChart}
                    data={data}
                    isVisible={isVisible}
                  />

                  {/* =======================================
                      SE RESIZE GRIP
                  ======================================= */}

                  {!isPresentationMode && (
                    <div
                      onMouseDown={(
                        event
                      ) =>
                        onResizeMouseDown(
                          event,
                          card.id,
                          "se"
                        )
                      }
                      style={{
                        position:
                          "absolute",

                        bottom: 6,
                        right: 6,

                        width: 14,
                        height: 14,

                        opacity: 0,

                        transition:
                          "opacity 0.2s",

                        cursor:
                          "nwse-resize",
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

                {/* =========================================
                    RESIZE HANDLES
                ========================================= */}

                {!isPresentationMode && (
                  <div
                    style={{
                      position:
                        "absolute",

                      inset:
                        -HANDLE_SIZE /
                        2,

                      pointerEvents:
                        "none",
                    }}
                  >
                    {renderHandles(
                      card
                    )}
                  </div>
                )}

                {/* =========================================
                    HOVER RING
                ========================================= */}

                <div
                  style={{
                    position:
                      "absolute",

                    inset: -2,

                    borderRadius:
                      18,

                    border:
                      "2px solid transparent",

                    pointerEvents:
                      "none",

                    transition:
                      "border-color 0.2s",
                  }}
                  className="group-hover/card:!border-indigo-300"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* ===================================================
          ZOOM TOOLBAR
      =================================================== */}

      <div
        className="
          absolute
          bottom-4
          left-4
          z-[99]
          flex
          items-center
          gap-1
          bg-white/90
          backdrop-blur-md
          px-2
          py-1.5
          rounded-xl
          border
          border-indigo-100
          shadow-lg
          select-none
        "
      >
        {/* Zoom out */}

        <button
          onClick={
            zoomOut
          }
          disabled={
            viewport.zoom <=
            MIN_ZOOM
          }
          className="
            w-8
            h-8
            flex
            items-center
            justify-center
            text-gray-600
            rounded-lg
            transition-all
            hover:bg-indigo-50
            hover:text-indigo-600
            active:scale-95
            disabled:opacity-30
            disabled:pointer-events-none
          "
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
            <line
              x1="5"
              y1="12"
              x2="19"
              y2="12"
            />
          </svg>
        </button>

        {/* Zoom percentage */}

        <button
          onClick={
            resetView
          }
          className="
            px-2
            min-w-[56px]
            text-center
            font-bold
            text-[11px]
            font-mono
            tracking-tight
            text-indigo-950
            hover:bg-indigo-50
            py-1
            rounded-md
            transition-colors
          "
          title="Reset view (100%)"
        >
          {Math.round(
            viewport.zoom *
              100
          )}
          %
        </button>

        {/* Zoom in */}

        <button
          onClick={
            zoomIn
          }
          disabled={
            viewport.zoom >=
            MAX_ZOOM
          }
          className="
            w-8
            h-8
            flex
            items-center
            justify-center
            text-gray-600
            rounded-lg
            transition-all
            hover:bg-indigo-50
            hover:text-indigo-600
            active:scale-95
            disabled:opacity-30
            disabled:pointer-events-none
          "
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
            <line
              x1="12"
              y1="5"
              x2="12"
              y2="19"
            />

            <line
              x1="5"
              y1="12"
              x2="19"
              y2="12"
            />
          </svg>
        </button>

        <div className="w-px h-5 bg-indigo-100 mx-1" />

        {/* Fit view */}

        <button
          onClick={
            fitView
          }
          className="
            w-8
            h-8
            flex
            items-center
            justify-center
            text-gray-600
            rounded-lg
            transition-all
            hover:bg-indigo-50
            hover:text-indigo-600
            active:scale-95
          "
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

      {/* ===================================================
          HINT BAR
      =================================================== */}

      <div
        className="
          absolute
          bottom-4
          right-4
          z-[99]
          flex
          items-center
          gap-2
          text-[10px]
          text-gray-400
          bg-white/70
          backdrop-blur-sm
          px-3
          py-1.5
          rounded-lg
          border
          border-gray-100
          select-none
          pointer-events-none
        "
      >
        <span>
          <kbd
            className="
              font-mono
              bg-gray-100
              text-gray-500
              px-1
              py-0.5
              rounded
              text-[9px]
            "
          >
            Ctrl
          </kbd>{" "}
          + scroll zoom
        </span>

        <span className="text-gray-200">
          ·
        </span>

        <span>
          <kbd
            className="
              font-mono
              bg-gray-100
              text-gray-500
              px-1
              py-0.5
              rounded
              text-[9px]
            "
          >
            Space
          </kbd>{" "}
          + drag pan
        </span>

        <span className="text-gray-200">
          ·
        </span>

        <span>
          Middle-click drag pan
        </span>
      </div>
    </div>
  );
}