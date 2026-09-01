import { useMemo } from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

import type { ChartProps } from "../types/dashboard.types";
import { groupByCategory } from "../../../utils/chartDataTransform";

import {
  COLORS,
  commonAxisStyle,
  gridProps,
  chartMargin,
  PremiumTooltip,
  EmptyState,
} from "./ChartShared";

/* =========================================================
   PERFORMANCE SETTINGS
========================================================= */

/**
 * Maximum number of visual points sent to Recharts.
 *
 * The original dataset is NOT modified.
 * This only controls how many points are drawn.
 */
const MAX_CHART_POINTS = 800;

/**
 * Above this number of rows, line/area charts
 * should stop rendering individual dots.
 */
const LARGE_DATASET_THRESHOLD = 300;

/**
 * Scatter/bubble charts are more expensive because
 * every row becomes a visual point.
 *
 * Keep their visual dataset smaller.
 */
const MAX_SCATTER_POINTS = 600;

/* =========================================================
   HELPER: EVENLY SAMPLE DATA
========================================================= */

/**
 * Reduces a large dataset to a smaller visual dataset
 * while preserving the overall distribution.
 *
 * Example:
 *
 * 10,000 rows
 *      ↓
 * 800 visual points
 *
 * The original `data` remains untouched.
 */
function sampleData<T>(
  data: T[],
  maxPoints: number
): T[] {
  if (data.length <= maxPoints) {
    return data;
  }

  if (maxPoints <= 1) {
    return [data[0]];
  }

  const result: T[] = [];

  const step =
    (data.length - 1) /
    (maxPoints - 1);

  for (
    let i = 0;
    i < maxPoints;
    i++
  ) {
    const index = Math.round(
      i * step
    );

    result.push(
      data[index]
    );
  }

  return result;
}

/* =========================================================
   HELPER: CHECK NUMERIC DATA
========================================================= */

function isNumericValue(
  value: unknown
): boolean {
  if (
    typeof value === "number" &&
    Number.isFinite(value)
  ) {
    return true;
  }

  if (
    typeof value === "string" &&
    value.trim() !== ""
  ) {
    const parsed =
      Number(value);

    return Number.isFinite(
      parsed
    );
  }

  return false;
}

/* =========================================================
   MAIN RENDERER
========================================================= */

export default function BarRenderer({
  chart,
  data,
}: ChartProps) {
  const x = chart.x ?? "";
  const y = chart.y ?? "";
  const y2 = chart.y2;
  const z = chart.z;

  /* =======================================================
     GUARDS
  ======================================================= */

  if (!x || !y) {
    return (
      <EmptyState
        message={`Chart is missing axis config (x="${x}", y="${y}")`}
      />
    );
  }

  if (
    !data ||
    data.length === 0
  ) {
    return (
      <EmptyState
        message="No data to display."
      />
    );
  }

  /* =======================================================
     CHART TYPE
  ======================================================= */

  const isCategorical =
    typeof data[0]?.[x] ===
    "string";

  const isStacked =
    chart.type ===
      "stacked_bar_chart" ||
    chart.type ===
      "stacked_bar";

  const isLine =
    chart.type ===
    "line_chart";

  const isArea =
    chart.type ===
    "area_chart";

  const isScatter =
    chart.type ===
    "scatter_chart";

  const isBubble =
    chart.type ===
    "bubble_chart";

  /* =======================================================
     AGGREGATION
  ======================================================= */

  /**
   * Categorical bar charts are aggregated.
   *
   * Example:
   *
   * 20,000 sales records
   *       ↓
   * groupByCategory()
   *       ↓
   * 50 categories
   *
   * This is much cheaper for Recharts.
   */
  const shouldAggregate =
    isCategorical &&
    !isStacked &&
    !isScatter &&
    !isBubble;

  /* =======================================================
     NEEDED KEYS
  ======================================================= */

  const neededKeys =
    useMemo(() => {
      const keys =
        new Set<string>();

      keys.add(x);
      keys.add(y);

      if (y2) {
        keys.add(y2);
      }

      if (z) {
        keys.add(z);
      }

      return keys;
    }, [
      x,
      y,
      y2,
      z,
    ]);

  /* =======================================================
     PROCESSED DATA
  ======================================================= */

  const processedData =
    useMemo(() => {
      /*
       * Categorical charts:
       *
       * Aggregate instead of sending
       * thousands of duplicate categories
       * into Recharts.
       */
      if (shouldAggregate) {
        return groupByCategory(
          data,
          x,
          y,
          "avg"
        );
      }

      /*
       * Scatter / bubble:
       *
       * These are expensive because every
       * row becomes a visual point.
       */
      if (
        isScatter ||
        isBubble
      ) {
        const sampled =
          sampleData(
            data,
            MAX_SCATTER_POINTS
          );

        return sampled.map(
          (row) => {
            const obj: Record<
              string,
              unknown
            > = {};

            neededKeys.forEach(
              (key) => {
                obj[key] =
                  row[key];
              }
            );

            return obj;
          }
        );
      }

      /*
       * Line / area / normal bar:
       *
       * Keep the dataset small enough
       * for smooth SVG rendering.
       */
      const visualData =
        sampleData(
          data,
          MAX_CHART_POINTS
        );

      return visualData.map(
        (row) => {
          const obj: Record<
            string,
            unknown
          > = {};

          neededKeys.forEach(
            (key) => {
              obj[key] =
                row[key];
            }
          );

          return obj;
        }
      );
    }, [
      data,
      x,
      y,
      shouldAggregate,
      isScatter,
      isBubble,
      neededKeys,
    ]);

  /* =======================================================
     STACKED DATA
  ======================================================= */

  const stackMetrics =
    useMemo(
      () =>
        [
          y,
          y2,
        ].filter(
          Boolean
        ) as string[],
      [y, y2]
    );

  const normalizedData =
    useMemo(() => {
      if (!isStacked) {
        return null;
      }

      /*
       * Stacked charts can also become expensive
       * with thousands of rows.
       *
       * Reduce the visual dataset while
       * preserving the original data.
       */
      const visualData =
        sampleData(
          data,
          MAX_CHART_POINTS
        );

      return visualData.map(
        (row) => {
          const obj: Record<
            string,
            unknown
          > = {
            [x]: row[x],
          };

          stackMetrics.forEach(
            (metric) => {
              const value =
                Number(
                  row[metric]
                );

              obj[metric] =
                Number.isFinite(
                  value
                )
                  ? value
                  : 0;
            }
          );

          return obj;
        }
      );
    }, [
      isStacked,
      data,
      x,
      stackMetrics,
    ]);

  /* =======================================================
     LARGE DATASET FLAGS
  ======================================================= */

  const isLargeDataset =
    data.length >
    LARGE_DATASET_THRESHOLD;

  /*
   * Individual SVG dots are expensive.
   *
   * With 10,000 rows:
   *
   *   dot={{ r: 3 }}
   *
   * can create thousands of SVG elements.
   *
   * For large datasets we disable them.
   */
  const showLineDots =
    !isLargeDataset;

  /* =======================================================
     NUMERIC VALIDATION
  ======================================================= */

  const firstRow =
    data[0];

  const xIsNumeric =
    isNumericValue(
      firstRow?.[x]
    );

  const yIsNumeric =
    isNumericValue(
      firstRow?.[y]
    );

  /* =======================================================
     RENDER CHART
  ======================================================= */

  const renderChartBody =
    () => {
      switch (
        chart.type
      ) {
        /* =================================================
           BAR CHART
        ================================================= */

        case "bar_chart":
          return (
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <BarChart
                data={
                  processedData ??
                  []
                }
                margin={
                  chartMargin
                }
              >
                <CartesianGrid
                  {...gridProps}
                />

                <XAxis
                  dataKey={x}
                  {...commonAxisStyle}
                />

                <YAxis
                  {...commonAxisStyle}
                />

                <Tooltip
                  content={
                    <PremiumTooltip />
                  }
                />

                <Bar
                  dataKey={y}
                  fill={
                    COLORS[0]
                  }
                  radius={[
                    6,
                    6,
                    0,
                    0,
                  ]}
                  maxBarSize={
                    48
                  }
                />
              </BarChart>
            </ResponsiveContainer>
          );

        /* =================================================
           GROUPED BAR
        ================================================= */

        case "grouped_bar":
        case "grouped_bar_chart":
          return (
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <BarChart
                data={
                  processedData ??
                  []
                }
                margin={
                  chartMargin
                }
              >
                <CartesianGrid
                  {...gridProps}
                />

                <XAxis
                  dataKey={x}
                  {...commonAxisStyle}
                />

                <YAxis
                  {...commonAxisStyle}
                />

                <Tooltip
                  content={
                    <PremiumTooltip />
                  }
                />

                <Legend
                  wrapperStyle={{
                    fontSize: 11,
                  }}
                />

                <Bar
                  dataKey={y}
                  fill={
                    COLORS[0]
                  }
                  radius={[
                    4,
                    4,
                    0,
                    0,
                  ]}
                  maxBarSize={
                    32
                  }
                />

                {y2 && (
                  <Bar
                    dataKey={y2}
                    fill={
                      COLORS[1]
                    }
                    radius={[
                      4,
                      4,
                      0,
                      0,
                    ]}
                    maxBarSize={
                      32
                    }
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          );

        /* =================================================
           STACKED BAR
        ================================================= */

        case "stacked_bar":
        case "stacked_bar_chart":
          return (
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <BarChart
                data={
                  normalizedData ??
                  []
                }
                margin={
                  chartMargin
                }
              >
                <CartesianGrid
                  {...gridProps}
                />

                <XAxis
                  dataKey={x}
                  {...commonAxisStyle}
                />

                <YAxis
                  {...commonAxisStyle}
                />

                <Tooltip
                  content={
                    <PremiumTooltip />
                  }
                />

                <Legend
                  wrapperStyle={{
                    fontSize: 11,
                  }}
                />

                {stackMetrics.map(
                  (
                    metric,
                    index
                  ) => (
                    <Bar
                      key={`${metric}-${index}`}
                      dataKey={
                        metric
                      }
                      stackId="a"
                      fill={
                        COLORS[
                          index %
                            COLORS.length
                        ]
                      }
                    />
                  )
                )}
              </BarChart>
            </ResponsiveContainer>
          );

        /* =================================================
           LINE CHART
        ================================================= */

        case "line_chart":
          return (
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <LineChart
                data={
                  processedData ??
                  []
                }
                margin={
                  chartMargin
                }
              >
                <CartesianGrid
                  {...gridProps}
                />

                <XAxis
                  dataKey={x}
                  {...commonAxisStyle}
                />

                <YAxis
                  {...commonAxisStyle}
                />

                <Tooltip
                  content={
                    <PremiumTooltip />
                  }
                />

                {y2 && (
                  <Legend
                    wrapperStyle={{
                      fontSize: 11,
                    }}
                  />
                )}

                <Line
                  type="monotone"
                  dataKey={y}
                  stroke={
                    COLORS[0]
                  }
                  strokeWidth={2.5}
                  dot={
                    showLineDots
                      ? {
                          r: 3,
                          fill:
                            COLORS[0],
                        }
                      : false
                  }
                  activeDot={
                    showLineDots
                      ? {
                          r: 5,
                        }
                      : false
                  }
                  isAnimationActive={
                    data.length <=
                    LARGE_DATASET_THRESHOLD
                  }
                />

                {y2 && (
                  <Line
                    type="monotone"
                    dataKey={y2}
                    stroke={
                      COLORS[1]
                    }
                    strokeWidth={2.5}
                    dot={
                      showLineDots
                        ? {
                            r: 3,
                            fill:
                              COLORS[1],
                          }
                        : false
                    }
                    activeDot={
                      showLineDots
                        ? {
                            r: 5,
                          }
                        : false
                    }
                    isAnimationActive={
                      data.length <=
                      LARGE_DATASET_THRESHOLD
                    }
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          );

        /* =================================================
           AREA CHART
        ================================================= */

        case "area_chart":
          return (
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <AreaChart
                data={
                  processedData ??
                  []
                }
                margin={
                  chartMargin
                }
              >
                <defs>
                  <linearGradient
                    id="areaFill0"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="5%"
                      stopColor={
                        COLORS[0]
                      }
                      stopOpacity={
                        0.35
                      }
                    />

                    <stop
                      offset="95%"
                      stopColor={
                        COLORS[0]
                      }
                      stopOpacity={
                        0.03
                      }
                    />
                  </linearGradient>

                  <linearGradient
                    id="areaFill1"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="5%"
                      stopColor={
                        COLORS[1]
                      }
                      stopOpacity={
                        0.3
                      }
                    />

                    <stop
                      offset="95%"
                      stopColor={
                        COLORS[1]
                      }
                      stopOpacity={
                        0.03
                      }
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  {...gridProps}
                />

                <XAxis
                  dataKey={x}
                  {...commonAxisStyle}
                />

                <YAxis
                  {...commonAxisStyle}
                />

                <Tooltip
                  content={
                    <PremiumTooltip />
                  }
                />

                {y2 && (
                  <Legend
                    wrapperStyle={{
                      fontSize: 11,
                    }}
                  />
                )}

                <Area
                  type="monotone"
                  dataKey={y}
                  stroke={
                    COLORS[0]
                  }
                  strokeWidth={2.5}
                  fill="url(#areaFill0)"
                  dot={
                    showLineDots
                      ? {
                          r: 2,
                        }
                      : false
                  }
                  isAnimationActive={
                    data.length <=
                    LARGE_DATASET_THRESHOLD
                  }
                />

                {y2 && (
                  <Area
                    type="monotone"
                    dataKey={y2}
                    stroke={
                      COLORS[1]
                    }
                    strokeWidth={2}
                    fill="url(#areaFill1)"
                    dot={
                      showLineDots
                        ? {
                            r: 2,
                          }
                        : false
                    }
                    isAnimationActive={
                      data.length <=
                      LARGE_DATASET_THRESHOLD
                    }
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          );

        /* =================================================
           SCATTER CHART
        ================================================= */

        case "scatter_chart":
          return (
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <ScatterChart
                margin={
                  chartMargin
                }
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#f3f4f6"
                />

                <XAxis
                  dataKey={x}
                  name={x}
                  {...commonAxisStyle}
                  type="number"
                />

                <YAxis
                  dataKey={y}
                  name={y}
                  {...commonAxisStyle}
                  type="number"
                />

                <Tooltip
                  content={
                    <PremiumTooltip />
                  }
                  cursor={{
                    strokeDasharray:
                      "3 3",
                  }}
                />

                <Scatter
                  data={
                    processedData ??
                    []
                  }
                  fill={
                    COLORS[0]
                  }
                  fillOpacity={
                    0.75
                  }

                  /*
                   * Disable animation for
                   * large scatter datasets.
                   */
                  isAnimationActive={
                    data.length <=
                    LARGE_DATASET_THRESHOLD
                  }
                />
              </ScatterChart>
            </ResponsiveContainer>
          );

        /* =================================================
           BUBBLE CHART
        ================================================= */

        case "bubble_chart":
          return (
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <ScatterChart
                margin={
                  chartMargin
                }
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#f3f4f6"
                />

                <XAxis
                  dataKey={x}
                  name={x}
                  {...commonAxisStyle}
                  type="number"
                />

                <YAxis
                  dataKey={y}
                  name={y}
                  {...commonAxisStyle}
                  type="number"
                />

                <ZAxis
                  dataKey={
                    z ?? y
                  }
                  range={[
                    40,
                    400,
                  ]}
                />

                <Tooltip
                  content={
                    <PremiumTooltip />
                  }
                />

                <Scatter
                  data={
                    processedData ??
                    []
                  }
                  fill={
                    COLORS[0]
                  }
                  fillOpacity={
                    0.6
                  }
                  isAnimationActive={
                    data.length <=
                    LARGE_DATASET_THRESHOLD
                  }
                />
              </ScatterChart>
            </ResponsiveContainer>
          );

        /* =================================================
           UNKNOWN
        ================================================= */

        default:
          return (
            <EmptyState
              message={`BarRenderer: unknown type "${chart.type}"`}
            />
          );
      }
    };

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        minWidth: 0,
        minHeight: 0,
      }}
    >
      {renderChartBody()}
    </div>
  );
}