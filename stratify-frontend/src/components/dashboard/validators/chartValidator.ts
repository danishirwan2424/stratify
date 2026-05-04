import { inspectDataColumns } from "./dataInspector";
import { autoDetectChart } from "../../../utils/chartAuto";

export function validateChartConfig(
  chart: any,
  data: Record<string, any>[]
) {
  if (!data.length) return chart;

  const { columns, numericCols, textCols } =
    inspectDataColumns(data);

  const hasColumn = (field?: string) =>
    !!field && columns.includes(field);

  let fixedChart;

  switch (chart.type) {
    case "stacked_bar":
    case "grouped_bar":
      fixedChart = {
        ...chart,
        x: hasColumn(chart.x)
          ? chart.x
          : textCols[0] ?? columns[0],

        y: numericCols.includes(chart.y)
          ? chart.y
          : numericCols[0],

        y2: numericCols.includes(chart.y2)
          ? chart.y2
          : numericCols[1] ?? numericCols[0],
      };
      break;

    case "scatter_chart":
    case "bubble_chart":
      fixedChart = {
        ...chart,
        x: numericCols.includes(chart.x)
          ? chart.x
          : numericCols[0],

        y: numericCols.includes(chart.y)
          ? chart.y
          : numericCols[1] ?? numericCols[0],

        z:
          chart.type === "bubble_chart"
            ? numericCols.includes(chart.z)
              ? chart.z
              : numericCols[2] ?? numericCols[0]
            : undefined,
      };
      break;

    case "pie_chart":
    case "donut_chart":
    case "treemap":
      fixedChart = {
        ...chart,
        category: hasColumn(chart.category)
          ? chart.category
          : textCols[0] ?? columns[0],

        value: numericCols.includes(chart.value)
          ? chart.value
          : numericCols[0],
      };
      break;

    default:
      fixedChart = {
        ...chart,
        x: hasColumn(chart.x)
          ? chart.x
          : textCols[0] ?? columns[0],

        y: numericCols.includes(chart.y)
          ? chart.y
          : numericCols[0],
      };
      break;
  }

  /* ----------------------------------------
     FINAL SAFETY FALLBACK
  ---------------------------------------- */

  const invalid =
    !fixedChart ||
    (
      !fixedChart.x &&
      !fixedChart.category
    ) ||
    (
      !fixedChart.y &&
      !fixedChart.value
    );

  if (invalid) {
    console.warn(
      "[ChartValidator] Config unrecoverable, auto-regenerating chart"
    );

    return autoDetectChart(data).best;
  }

  return fixedChart;
}