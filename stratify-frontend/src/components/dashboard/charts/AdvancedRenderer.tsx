import { useMemo } from "react";
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

import {
  COLORS,
  commonAxisStyle,
  gridProps,
  chartMargin,
  PremiumTooltip,
  EmptyState,
} from "../charts/ChartShared";

import type { ChartProps } from "../types/dashboard.types";

/* =========================================================
   PERFORMANCE SETTINGS
========================================================= */

/**
 * Maximum number of visual points sent to Recharts.
 *
 * This does NOT modify the original dataset.
 * It only limits how many elements the browser
 * has to render.
 */
const MAX_VISUAL_POINTS = 800;

/**
 * Maximum number of outlier dots rendered
 * in a box plot.
 *
 * A dataset may contain thousands of outliers,
 * but rendering thousands of SVG circles is unnecessary.
 */
const MAX_OUTLIERS_TO_RENDER = 150;

/**
 * Recharts animation becomes expensive with
 * large datasets.
 */
const ANIMATION_THRESHOLD = 300;

/* =========================================================
   HELPER: SAMPLE DATA
========================================================= */

/**
 * Evenly samples a large dataset.
 *
 * Example:
 *
 * 10,000 rows
 *      ↓
 * 800 visual rows
 *
 * Original data is untouched.
 */
function sampleData<T>(
  data: T[],
  maxPoints: number
): T[] {
  if (data.length <= maxPoints) {
    return data;
  }

  if (maxPoints <= 1) {
    return data.length
      ? [data[0]]
      : [];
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
    const index =
      Math.round(i * step);

    result.push(
      data[index]
    );
  }

  return result;
}

/* =========================================================
   HELPER: SAFE NUMBER
========================================================= */

function toNumber(
  value: unknown
): number | null {
  const number =
    Number(value);

  if (
    !Number.isFinite(number)
  ) {
    return null;
  }

  return number;
}

/* =========================================================
   HISTOGRAM
========================================================= */

function Histogram({
  chart,
  data,
}: ChartProps) {
  const field =
    chart.x ??
    chart.y ??
    "";

  const histogram = useMemo(() => {
    /*
     * First pass:
     * collect valid numeric values.
     */
    const values: number[] = [];

    for (const row of data) {
      const value =
        toNumber(row[field]);

      if (value !== null) {
        values.push(value);
      }
    }

    if (values.length === 0) {
      return null;
    }

    let min =
      Infinity;

    let max =
      -Infinity;

    /*
     * Find min/max without Math.min(...values)
     *
     * This avoids spreading thousands/millions
     * of values into a function call.
     */
    for (const value of values) {
      if (value < min) {
        min = value;
      }

      if (value > max) {
        max = value;
      }
    }

    /*
     * Keep the number of bins small.
     */
    const binCount =
      Math.min(
        20,
        Math.max(
          1,
          Math.ceil(
            Math.sqrt(
              values.length
            )
          )
        )
      );

    const binSize =
      (max - min) /
        binCount || 1;

    /*
     * IMPORTANT:
     *
     * Instead of doing:
     *
     * bins.map(
     *   () => values.filter(...)
     * )
     *
     * we assign each value to a bin
     * in ONE pass.
     *
     * O(n) instead of approximately O(n × bins)
     */
    const counts =
      new Array(
        binCount
      ).fill(0);

    for (const value of values) {
      let index =
        Math.floor(
          (value - min) /
            binSize
        );

      /*
       * Make sure max value goes
       * into the final bin.
       */
      if (
        index >=
        binCount
      ) {
        index =
          binCount - 1;
      }

      if (index < 0) {
        index = 0;
      }

      counts[index]++;
    }

    const bins =
      counts.map(
        (count, index) => {
          const lo =
            min +
            index *
              binSize;

          const hi =
            lo + binSize;

          return {
            range: `${lo.toFixed(
              1
            )}–${hi.toFixed(
              1
            )}`,
            count,
          };
        }
      );

    return bins;
  }, [
    data,
    field,
  ]);

  if (!histogram) {
    return (
      <EmptyState
        message="No numeric data for histogram"
      />
    );
  }

  return (
    <ResponsiveContainer
      width="100%"
      height={260}
    >
      <BarChart
        data={histogram}
        margin={chartMargin}
      >
        <CartesianGrid
          {...gridProps}
        />

        <XAxis
          dataKey="range"
          {...commonAxisStyle}
          interval="preserveStartEnd"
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
          dataKey="count"
          fill={COLORS[0]}
          radius={[
            4,
            4,
            0,
            0,
          ]}
          isAnimationActive={
            data.length <=
            ANIMATION_THRESHOLD
          }
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* =========================================================
   BOX PLOT TYPES
========================================================= */

type BoxStats = {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  outliers: number[];
};

/* =========================================================
   BOX STATISTICS
========================================================= */

function computeBox(
  values: number[]
): BoxStats {
  if (values.length === 0) {
    return {
      min: 0,
      q1: 0,
      median: 0,
      q3: 0,
      max: 0,
      outliers: [],
    };
  }

  /*
   * Sorting is required for quartiles.
   */
  const sorted =
    [...values].sort(
      (a, b) =>
        a - b
    );

  const getPercentile =
    (p: number) => {
      const index =
        p *
        (sorted.length - 1);

      const lower =
        Math.floor(index);

      const upper =
        Math.ceil(index);

      if (
        lower === upper
      ) {
        return sorted[
          lower
        ];
      }

      const weight =
        index - lower;

      return (
        sorted[lower] +
        weight *
          (
            sorted[upper] -
            sorted[lower]
          )
      );
    };

  const q1 =
    getPercentile(0.25);

  const median =
    getPercentile(0.5);

  const q3 =
    getPercentile(0.75);

  const iqr =
    q3 - q1;

  const fenceLo =
    q1 - 1.5 * iqr;

  const fenceHi =
    q3 + 1.5 * iqr;

  let min =
    Infinity;

  let max =
    -Infinity;

  const outliers: number[] =
    [];

  /*
   * Single pass after sorting.
   */
  for (const value of sorted) {
    if (
      value <
        fenceLo ||
      value >
        fenceHi
    ) {
      outliers.push(
        value
      );
    } else {
      if (
        value < min
      ) {
        min = value;
      }

      if (
        value > max
      ) {
        max = value;
      }
    }
  }

  /*
   * If everything is classified as
   * an outlier, fall back to dataset range.
   */
  if (
    min === Infinity
  ) {
    min =
      sorted[0];

    max =
      sorted[
        sorted.length - 1
      ];
  }

  return {
    min,
    q1,
    median,
    q3,
    max,
    outliers,
  };
}

/* =========================================================
   BOX PLOT
========================================================= */

function BoxPlot({
  chart,
  data,
}: ChartProps) {
  const catKey =
    chart.x ?? "";

  const valKey =
    chart.y ?? "";

  /*
   * IMPORTANT PERFORMANCE CHANGE
   *
   * Instead of:
   *
   * groups.map(...)
   *
   * and then:
   *
   * data.filter(...)
   *
   * for every group,
   *
   * we group everything in ONE pass.
   */
  const groupedValues =
    useMemo(() => {
      const groups =
        new Map<
          string,
          number[]
        >();

      for (const row of data) {
        const category =
          row[catKey];

        const value =
          toNumber(
            row[valKey]
          );

        if (
          category ===
            undefined ||
          category ===
            null ||
          value === null
        ) {
          continue;
        }

        const key =
          String(category);

        let values =
          groups.get(
            key
          );

        if (!values) {
          values = [];

          groups.set(
            key,
            values
          );
        }

        values.push(
          value
        );
      }

      return groups;
    }, [
      data,
      catKey,
      valKey,
    ]);

  const boxes =
    useMemo(() => {
      return Array.from(
        groupedValues.entries()
      ).map(
        ([group, values]) => ({
          group,
          stats:
            computeBox(
              values
            ),
        })
      );
    }, [
      groupedValues,
    ]);

  const allValues =
    useMemo(() => {
      const values: number[] =
        [];

      for (const valuesForGroup of groupedValues.values()) {
        values.push(
          ...valuesForGroup
        );
      }

      return values;
    }, [
      groupedValues,
    ]);

  if (
    boxes.length === 0 ||
    allValues.length === 0
  ) {
    return (
      <EmptyState
        message="No numeric data for box plot"
      />
    );
  }

  const globalMin =
    Math.min(
      ...allValues
    );

  const globalMax =
    Math.max(
      ...allValues
    );

  const range =
    globalMax -
      globalMin || 1;

  const plotTop = 10;
  const plotH = 180;
  const svgH = 230;

  /*
   * Prevent an enormous SVG when
   * there are hundreds/thousands
   * of categories.
   */
  const visibleBoxes =
    boxes.length >
    MAX_VISUAL_POINTS
      ? boxes.slice(
          0,
          MAX_VISUAL_POINTS
        )
      : boxes;

  const boxW =
    Math.min(
      40,
      Math.floor(
        320 /
          Math.max(
            visibleBoxes.length,
            1
          )
      )
    );

  const gutter =
    Math.max(
      boxW * 1.6,
      64
    );

  const svgW =
    gutter *
      visibleBoxes.length +
    60;

  const toY =
    (value: number) =>
      plotTop +
      plotH -
      (
        (
          value -
          globalMin
        ) /
        range
      ) *
        plotH;

  return (
    <div className="overflow-auto w-full">
      <svg
        width={svgW}
        height={svgH}
      >
        {visibleBoxes.map(
          (
            {
              group,
              stats,
            },
            index
          ) => {
            const cx =
              40 +
              index *
                gutter +
              gutter / 2;

            const hw =
              boxW / 2;

            const color =
              COLORS[
                index %
                  COLORS.length
              ];

            /*
             * Prevent thousands of
             * outlier SVG circles.
             */
            const visibleOutliers =
              stats.outliers.length >
              MAX_OUTLIERS_TO_RENDER
                ? sampleData(
                    stats.outliers,
                    MAX_OUTLIERS_TO_RENDER
                  )
                : stats.outliers;

            return (
              <g
                key={`${group}-${index}`}
              >
                {/* Whisker: min → Q1 */}
                <line
                  x1={cx}
                  y1={toY(
                    stats.min
                  )}
                  x2={cx}
                  y2={toY(
                    stats.q1
                  )}
                  stroke={
                    color
                  }
                  strokeWidth={
                    1.5
                  }
                  strokeDasharray="3 2"
                />

                {/* Whisker: Q3 → max */}
                <line
                  x1={cx}
                  y1={toY(
                    stats.q3
                  )}
                  x2={cx}
                  y2={toY(
                    stats.max
                  )}
                  stroke={
                    color
                  }
                  strokeWidth={
                    1.5
                  }
                  strokeDasharray="3 2"
                />

                {/* Min cap */}
                <line
                  x1={
                    cx -
                    hw /
                      2
                  }
                  y1={toY(
                    stats.min
                  )}
                  x2={
                    cx +
                    hw /
                      2
                  }
                  y2={toY(
                    stats.min
                  )}
                  stroke={
                    color
                  }
                  strokeWidth={
                    1.5
                  }
                />

                {/* Max cap */}
                <line
                  x1={
                    cx -
                    hw /
                      2
                  }
                  y1={toY(
                    stats.max
                  )}
                  x2={
                    cx +
                    hw /
                      2
                  }
                  y2={toY(
                    stats.max
                  )}
                  stroke={
                    color
                  }
                  strokeWidth={
                    1.5
                  }
                />

                {/* IQR box */}
                <rect
                  x={
                    cx -
                    hw
                  }
                  y={toY(
                    stats.q3
                  )}
                  width={
                    boxW
                  }
                  height={Math.max(
                    1,
                    toY(
                      stats.q1
                    ) -
                      toY(
                        stats.q3
                      )
                  )}
                  fill={
                    color
                  }
                  fillOpacity={
                    0.18
                  }
                  stroke={
                    color
                  }
                  strokeWidth={
                    1.5
                  }
                  rx={3}
                />

                {/* Median */}
                <line
                  x1={
                    cx -
                    hw
                  }
                  y1={toY(
                    stats.median
                  )}
                  x2={
                    cx +
                    hw
                  }
                  y2={toY(
                    stats.median
                  )}
                  stroke={
                    color
                  }
                  strokeWidth={
                    2.5
                  }
                />

                {/* Outliers */}
                {visibleOutliers.map(
                  (
                    value,
                    outlierIndex
                  ) => (
                    <circle
                      key={
                        outlierIndex
                      }
                      cx={cx}
                      cy={toY(
                        value
                      )}
                      r={3}
                      fill={
                        color
                      }
                      fillOpacity={
                        0.65
                      }
                    />
                  )
                )}

                {/* Group label */}
                <text
                  x={cx}
                  y={
                    svgH -
                    10
                  }
                  textAnchor="middle"
                  fontSize={
                    10
                  }
                  fill="#6b7280"
                >
                  {String(
                    group
                  ).slice(
                    0,
                    10
                  )}
                </text>
              </g>
            );
          }
        )}
      </svg>
    </div>
  );
}

/* =========================================================
   WATERFALL
========================================================= */

function WaterfallChart({
  chart,
  data,
}: ChartProps) {
  const x =
    chart.x ?? "";

  const y =
    chart.y ?? "";

  /*
   * Calculate the cumulative
   * waterfall using the COMPLETE
   * dataset first.
   *
   * We must NOT sample before
   * calculating running totals.
   */
  const waterfallData =
    useMemo(() => {
      let running = 0;

      return data.map(
        (row) => {
          const value =
            Number(
              row[y] ?? 0
            );

          const safeValue =
            Number.isFinite(
              value
            )
              ? value
              : 0;

          const base =
            running;

          running +=
            safeValue;

          return {
            name: row[x],
            base,
            value:
              safeValue,
            positive:
              safeValue >= 0,
          };
        }
      );
    }, [
      data,
      x,
      y,
    ]);

  /*
   * Only reduce the number of
   * visual bars.
   */
  const visualData =
    useMemo(() => {
      return sampleData(
        waterfallData,
        MAX_VISUAL_POINTS
      );
    }, [
      waterfallData,
    ]);

  return (
    <ResponsiveContainer
      width="100%"
      height={260}
    >
      <BarChart
        data={visualData}
        margin={chartMargin}
      >
        <CartesianGrid
          {...gridProps}
        />

        <XAxis
          dataKey="name"
          {...commonAxisStyle}
        />

        <YAxis
          {...commonAxisStyle}
        />

        <Tooltip
          content={({
            active,
            payload,
            label,
          }: any) => {
            if (
              !active ||
              !payload?.length
            ) {
              return null;
            }

            const entry =
              payload.find(
                (item: any) =>
                  item.dataKey ===
                  "value"
              );

            if (!entry) {
              return null;
            }

            return (
              <div className="bg-white border border-gray-200 shadow-xl rounded-xl px-3 py-2 text-xs">
                <p className="font-semibold text-gray-700 mb-1">
                  {label}
                </p>

                <span
                  className={
                    entry.value >=
                    0
                      ? "text-emerald-600 font-semibold"
                      : "text-red-500 font-semibold"
                  }
                >
                  {entry.value >=
                  0
                    ? "+"
                    : ""}
                  {entry.value.toLocaleString()}
                </span>
              </div>
            );
          }}
        />

        {/* Invisible base */}
        <Bar
          dataKey="base"
          stackId="wf"
          fill="transparent"
          isAnimationActive={false}
        />

        {/* Actual value */}
        <Bar
          dataKey="value"
          stackId="wf"
          radius={[
            4,
            4,
            0,
            0,
          ]}
          maxBarSize={48}
          isAnimationActive={
            data.length <=
            ANIMATION_THRESHOLD
          }
        >
          {visualData.map(
            (
              entry,
              index
            ) => (
              <Cell
                key={index}
                fill={
                  entry.positive
                    ? COLORS[1]
                    : COLORS[3]
                }
              />
            )
          )}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* =========================================================
   ADVANCED RENDERER ROUTER
========================================================= */

export default function AdvancedRenderer({
  chart,
  data,
}: ChartProps) {
  if (
    !chart ||
    !data
  ) {
    return null;
  }

  switch (
    chart.type
  ) {
    case "histogram":
      return (
        <Histogram
          chart={chart}
          data={data}
        />
      );

    case "box_plot":
      return (
        <BoxPlot
          chart={chart}
          data={data}
        />
      );

    case "waterfall_chart":
      return (
        <WaterfallChart
          chart={chart}
          data={data}
        />
      );

    default:
      return (
        <EmptyState
          message={`AdvancedRenderer: unknown type "${chart.type}"`}
        />
      );
  }
}