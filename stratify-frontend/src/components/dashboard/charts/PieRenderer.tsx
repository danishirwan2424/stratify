import { useMemo } from "react";
import { Pie, Doughnut } from "react-chartjs-2";

import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
} from "chart.js";

import type { ChartProps } from "../types/dashboard.types";
import { COLORS, EmptyState } from "./ChartShared";

ChartJS.register(
  ArcElement,
  Tooltip,
  Legend
);

/* =========================================================
   PERFORMANCE SETTINGS
========================================================= */

/**
 * Maximum number of visible pie/donut slices.
 *
 * Pie charts become difficult to read when there are
 * too many categories, so we keep the largest categories
 * and combine the rest into "Other Categories".
 */
const MAX_VISIBLE_SLICES = 6;

/**
 * Disable Chart.js animation for large datasets.
 *
 * The raw dataset may contain thousands of rows, but
 * the actual pie chart will only contain a few slices.
 */
const ANIMATION_THRESHOLD = 300;

/* =========================================================
   PIE RENDERER
========================================================= */

export default function PieRenderer({
  chart,
  data: fallbackData,
}: ChartProps) {

  /* =======================================================
     CHART CONFIGURATION
  ======================================================= */

  const catKey =
    chart?.x ??
    "x";

  const valKey =
    chart?.y ??
    "y";

  /* =======================================================
     DATA RESOLUTION
  ======================================================= */

  /**
   * Priority:
   *
   * 1. chart.data
   * 2. chart.aggregated_data
   * 3. fallback data
   */
  const rawData =
    useMemo(() => {
      if (
        chart?.data &&
        Array.isArray(
          chart.data
        ) &&
        chart.data.length > 0
      ) {
        return chart.data;
      }

      if (
        chart?.aggregated_data &&
        Array.isArray(
          chart.aggregated_data
        ) &&
        chart.aggregated_data.length > 0
      ) {
        return chart.aggregated_data;
      }

      return fallbackData;
    }, [
      chart?.data,
      chart?.aggregated_data,
      fallbackData,
    ]);

  /* =======================================================
     GUARDS
  ======================================================= */

  if (
    !rawData ||
    !Array.isArray(rawData) ||
    rawData.length === 0
  ) {
    return (
      <EmptyState
        message="No data available for this chart."
      />
    );
  }

  if (
    chart.type !==
      "pie_chart" &&
    chart.type !==
      "donut_chart"
  ) {
    return (
      <EmptyState
        message={`PieRenderer: unexpected type "${chart?.type}"`}
      />
    );
  }

  /* =======================================================
     AGGREGATE DATA
  ======================================================= */

  /**
   * Convert potentially thousands of raw rows into
   * category totals.
   *
   * This is O(n).
   *
   * Example:
   *
   * 50,000 rows
   *       ↓
   * Map aggregation
   *       ↓
   * 25 categories
   */
  const entries =
    useMemo(() => {

      const aggregated =
        new Map<
          string,
          number
        >();

      for (
        const item of rawData
      ) {

        const label =
          String(
            item?.[
              catKey
            ] ??
              "Unknown"
          );

        const numericValue =
          Number(
            item?.[
              valKey
            ]
          );

        /*
         * Ignore invalid values.
         */
        if (
          !Number.isFinite(
            numericValue
          )
        ) {
          continue;
        }

        /*
         * Ignore zero/negative values.
         *
         * Pie/donut charts represent
         * proportions, so negative values
         * are not useful here.
         */
        if (
          numericValue <=
          0
        ) {
          continue;
        }

        const current =
          aggregated.get(
            label
          ) ?? 0;

        aggregated.set(
          label,
          current +
            numericValue
        );
      }

      /*
       * Convert Map → array.
       */
      let result =
        Array.from(
          aggregated.entries()
        )
          .map(
            ([
              label,
              value,
            ]) => ({
              label,
              value,
            })
          )
          .sort(
            (a, b) =>
              b.value -
              a.value
          );

      /* ===================================================
         TOP CATEGORIES + OTHER
      =================================================== */

      if (
        result.length >
        MAX_VISIBLE_SLICES
      ) {

        const topCategories =
          result.slice(
            0,
            MAX_VISIBLE_SLICES -
              1
          );

        const otherSum =
          result
            .slice(
              MAX_VISIBLE_SLICES -
                1
            )
            .reduce(
              (
                sum,
                entry
              ) =>
                sum +
                entry.value,
              0
            );

        result = [
          ...topCategories,
          {
            label:
              "Other Categories",
            value:
              otherSum,
          },
        ];
      }

      return result;

    }, [
      rawData,
      catKey,
      valKey,
    ]);

  /* =======================================================
     EMPTY RESULT CHECK
  ======================================================= */

  if (
    entries.length ===
    0
  ) {
    return (
      <EmptyState
        message="All values are zero, negative, or missing."
      />
    );
  }

  /* =======================================================
     TOTAL
  ======================================================= */

  /**
   * Calculate the total ONCE.
   *
   * The old implementation calculated the total
   * every time the tooltip callback was triggered.
   */
  const total =
    useMemo(() => {
      return entries.reduce(
        (
          sum,
          entry
        ) =>
          sum +
          entry.value,
        0
      );
    }, [
      entries,
    ]);

  /* =======================================================
     CHART DATA
  ======================================================= */

  const chartData =
    useMemo(() => {

      return {
        labels:
          entries.map(
            (entry) =>
              entry.label
          ),

        datasets: [
          {
            data:
              entries.map(
                (entry) =>
                  entry.value
              ),

            backgroundColor:
              COLORS.slice(
                0,
                entries.length
              ),

            borderColor:
              "#ffffff",

            borderWidth: 2,

            /*
             * We have already converted the data
             * into Chart.js format.
             */
            parsing: false,

            /*
             * Data is already sorted/normalized.
             */
            normalized: true,
          },
        ],
      };

    }, [
      entries,
    ]);

  /* =======================================================
     CHART OPTIONS
  ======================================================= */

  const chartOptions =
    useMemo(() => {

      const isLargeDataset =
        rawData.length >
        ANIMATION_THRESHOLD;

      return {
        responsive: true,

        maintainAspectRatio:
          false,

        /*
         * Chart.js animation is disabled for
         * large input datasets.
         *
         * The actual rendered chart still only
         * contains up to 6 slices.
         */
        animation:
          isLargeDataset
            ? false
            : {
                duration: 400,
              },

        plugins: {

          legend: {
            display:
              entries.length <=
              MAX_VISIBLE_SLICES,

            position:
              "bottom" as const,

            labels: {
              font: {
                size: 11,
              },

              padding: 12,

              boxWidth: 12,

              boxHeight: 12,
            },
          },

          tooltip: {
            enabled: true,

            backgroundColor:
              "rgba(17, 24, 39, 0.92)",

            titleFont: {
              size: 13,

              weight:
                "bold" as const,
            },

            bodyFont: {
              size: 12,
            },

            padding: 10,

            cornerRadius: 6,

            displayColors:
              true,

            callbacks: {

              label:
                (context: any) => {

                  const label =
                    context.label ??
                    "";

                  const value =
                    Number(
                      context.parsed ??
                        0
                    );

                  const percentage =
                    total >
                    0
                      ? (
                          (value /
                            total) *
                          100
                        ).toFixed(
                          1
                        )
                      : "0";

                  return ` ${label}: ${value.toLocaleString()} (${percentage}%)`;
                },
            },
          },
        },

        layout: {
          padding: 8,
        },
      };

    }, [
      rawData.length,
      entries.length,
      total,
    ]);

  /* =======================================================
     DONUT / PIE
  ======================================================= */

  const isDonut =
    chart.type ===
    "donut_chart";

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className="w-full h-full min-h-0">

      {isDonut ? (
        <Doughnut
          data={
            chartData
          }
          options={
            chartOptions
          }
        />
      ) : (
        <Pie
          data={
            chartData
          }
          options={
            chartOptions
          }
        />
      )}

    </div>
  );
}