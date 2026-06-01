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
} from "../charts/ChartShared";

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

  // 1. Establish the explicit primary and secondary data arrays
  const hasBackendAggregation = !!chart.aggregated_data;
  const dataSource = chart.aggregated_data ?? data;

  if (!dataSource || dataSource.length === 0) {
    return <EmptyState message="No visible dataset row matrix loaded." />;
  }

  switch (chart.type) {

    /* ── Pie / Donut ─────────────────────────────────────────────── */
    case "pie_chart":
    case "donut_chart": {
      const features = chart.features ?? {};
      const useDonutHole = features.donut_hole === true || chart.type === "donut_chart";
      
      const topN = features.group_top_n ?? 6; 
      const fallbackLabel = features.fallback_label ?? "Other";

      let pieData: any[] = [];

      // 2. FIXED PATHWAY: If the new optimized backend already built the data, use it cleanly!
      if (hasBackendAggregation) {
        pieData = dataSource;
      } else {
        // Fallback calculation for legacy raw arrays
        const sortedData = [...dataSource].sort((a, b) => 
          Number(b[valKey] ?? 0) - Number(a[valKey] ?? 0)
        );

        const topRecords = sortedData.slice(0, topN);
        const trailingRecords = sortedData.slice(topN);

        const remainingSum = trailingRecords.reduce(
          (sum, row) => sum + Number(row[valKey] ?? 0), 
          0
        );

        pieData = remainingSum > 0
          ? [...topRecords, { [catKey]: fallbackLabel, [valKey]: remainingSum }]
          : topRecords;
      }

      return (
        <div className="w-full flex flex-col items-center p-2">
          {chart.title && (
            <h4 className="text-xs font-bold text-gray-500 mb-4 self-start uppercase tracking-wider">
              {chart.title}
            </h4>
          )}
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={pieData}
                dataKey={valKey}
                nameKey={catKey}
                cx="50%"
                cy="50%"
                outerRadius={85}
                innerRadius={useDonutHole ? 55 : 0}
                paddingAngle={useDonutHole ? 2 : 0}
                labelLine={pieData.length <= 6}
                label={pieData.length <= 6 ? <PieLabel /> : false}
              >
                {/* 3. FIXED: Map explicit structural string keys to help Recharts render unique legend colors */}
                {pieData.map((entry, i) => {
                  const sliceValue = entry[catKey] ?? `unknown-${i}`;
                  return (
                    <Cell 
                      key={`cell-${sliceValue}-${i}`} 
                      fill={COLORS[i % COLORS.length]} 
                      stroke="#fff"
                      strokeWidth={1}
                    />
                  );
                })}
              </Pie>
              <Tooltip content={<PremiumTooltip />} />
              <Legend 
                wrapperStyle={{ fontSize: 11, paddingTop: 10 }} 
                layout="horizontal"
                align="center"
                verticalAlign="bottom"
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );
    }

    /* ── Treemap ─────────────────────────────────────────────────── */
    case "treemap": {
      const treemapData = dataSource.map((d) => ({
        name: d[catKey],
        size: Number(d[valKey] ?? 0),
      }));

      return (
        <div className="w-full">
          {chart.title && (
            <h4 className="text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
              {chart.title}
            </h4>
          )}
          <ResponsiveContainer width="100%" height={260}>
            <Treemap
              data={treemapData}
              dataKey="size"
              content={<TreemapContent />}
            />
          </ResponsiveContainer>
        </div>
      );
    }

    default:
      return <EmptyState message={`PieRenderer: unknown type "${chart.type}"`} />;
  }
}