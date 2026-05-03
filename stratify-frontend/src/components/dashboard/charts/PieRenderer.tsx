import {
  PieChart, Pie, Cell,
  Tooltip, Legend,
  ResponsiveContainer,
  Treemap,
} from "recharts";

import type { ChartProps } from "./ChartShared";

import {
  COLORS,
  PremiumTooltip, EmptyState,
} from "../charts/ChartShared"

/* ------------------------------------------------------------------
   Pie slice outer label
------------------------------------------------------------------ */

function PieLabel({ cx, cy, midAngle, outerRadius, name }: any) {
  const RADIAN = Math.PI / 180;
  const r = outerRadius + 18;
  const x = cx + r * Math.cos(-midAngle * RADIAN);
  const y = cy + r * Math.sin(-midAngle * RADIAN);
  return (
    <text
      x={x}
      y={y}
      fill="#374151"
      textAnchor={x > cx ? "start" : "end"}
      dominantBaseline="central"
      fontSize={10}
    >
      {name}
    </text>
  );
}

/* ------------------------------------------------------------------
   Treemap cell content
------------------------------------------------------------------ */

function TreemapContent({ x, y, width, height, name, value, index }: any) {
  if (width < 30 || height < 20) return null;
  return (
    <g>
      <rect
        x={x + 1}
        y={y + 1}
        width={width - 2}
        height={height - 2}
        fill={COLORS[index % COLORS.length]}
        rx={4}
      />
      {width > 50 && height > 30 && (
        <>
          <text x={x + 8} y={y + 16} fill="#fff" fontSize={11} fontWeight={600}>
            {String(name).length > 14 ? String(name).slice(0, 13) + "…" : name}
          </text>
          {height > 44 && (
            <text x={x + 8} y={y + 30} fill="rgba(255,255,255,0.75)" fontSize={10}>
              {typeof value === "number" ? value.toLocaleString() : value}
            </text>
          )}
        </>
      )}
    </g>
  );
}

/* ------------------------------------------------------------------
   PieRenderer
------------------------------------------------------------------ */

export default function PieRenderer({ chart, data }: ChartProps) {
  const catKey = chart.category ?? chart.x ?? "";
  const valKey = chart.value ?? chart.y ?? "";

  switch (chart.type) {

    /* ── Pie / Donut ─────────────────────────────────────────────── */
    case "pie_chart":
    case "donut_chart": {
      const isDonut = chart.type === "donut_chart";

      const sortedData = [...data]
        .sort((a, b) => Number(b[valKey]) - Number(a[valKey]))
        .slice(0, 8);

      const remaining = data
        .slice(8)
        .reduce((sum, row) => sum + Number(row[valKey] ?? 0), 0);

      const pieData =
        remaining > 0
          ? [...sortedData, { [catKey]: "Other", [valKey]: remaining }]
          : sortedData;

      return (
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie
              data={pieData}
              dataKey={valKey}
              nameKey={catKey}
              cx="50%"
              cy="50%"
              outerRadius={90}
              innerRadius={isDonut ? 42 : 0}
              paddingAngle={isDonut ? 3 : 1}
              labelLine={pieData.length <= 6}
              label={pieData.length <= 6 ? <PieLabel /> : false}
            >
              {pieData.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip content={<PremiumTooltip />} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
          </PieChart>
        </ResponsiveContainer>
      );
    }

    /* ── Treemap ─────────────────────────────────────────────────── */
    case "treemap": {
      const treemapData = data.map((d) => ({
        name: d[catKey],
        size: Number(d[valKey] ?? 0),
      }));

      return (
        <ResponsiveContainer width="100%" height={260}>
          <Treemap
            data={treemapData}
            dataKey="size"
            content={<TreemapContent />}
          />
        </ResponsiveContainer>
      );
    }

    default:
      return <EmptyState message={`PieRenderer: unknown type "${chart.type}"`} />;
  }
}