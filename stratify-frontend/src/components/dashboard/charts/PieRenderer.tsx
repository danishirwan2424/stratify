import {
  PieChart, Pie, Cell,
  Tooltip, Legend,
  ResponsiveContainer,
} from "recharts";

import type { ChartProps } from "./ChartShared";

import {
  COLORS,
  PremiumTooltip, EmptyState,
} from "../charts/ChartShared";

/* ------------------------------------------------------------------
   Pie slice outer label
------------------------------------------------------------------ */
function PieLabel({ cx, cy, midAngle, outerRadius, payload, catKey }: any) {
  const RADIAN = Math.PI / 180;
  const r = outerRadius + 18;
  const x = cx + r * Math.cos(-midAngle * RADIAN);
  const y = cy + r * Math.sin(-midAngle * RADIAN);
  
  // Directly pull from the payload row using the strict category key
  const displayName = payload?.[catKey] ?? payload?.payload?.[catKey] ?? "";

  return (
    <text
      x={x}
      y={y}
      fill="#374151"
      textAnchor={x > cx ? "start" : "end"}
      dominantBaseline="central"
      fontSize={10}
    >
      {displayName}
    </text>
  );
}

/* ------------------------------------------------------------------
   PieRenderer
------------------------------------------------------------------ */
export default function PieRenderer({ chart, data }: ChartProps) {
  const catKey = chart.x ?? "x";
  const valKey = chart.y ?? "y";

  // STRICT RULE: If it's a pie chart, we MUST use the clean backend aggregated data.
  // Otherwise, fallback to the raw data only if it's a legacy structure.
  const pieData = chart.aggregated_data;

  if (!pieData || pieData.length === 0) {
    return <EmptyState message="Waiting for aggregated data payload from backend..." />;
  }

  switch (chart.type) {
    case "pie_chart": {
      const features = chart.features ?? {};
      const useDonutHole = features.donut_hole === true;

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
                data={pieData} // 🔥 Now uses exclusively clean aggregated records!
                dataKey={valKey}
                nameKey={catKey}
                cx="50%"
                cy="50%"
                outerRadius={85}
                innerRadius={useDonutHole ? 55 : 0}
                paddingAngle={useDonutHole ? 2 : 0}
                labelLine={pieData.length <= 6}
                label={(props) => <PieLabel {...props} catKey={catKey} />}
              >
                {pieData.map((entry, i) => {
                  const uniqueSliceValue = entry[catKey] ?? `slice-${i}`;
                  return (
                    <Cell 
                      key={`cell-${uniqueSliceValue}-${i}`} 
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

    default:
      return <EmptyState message={`PieRenderer: unknown type "${chart.type}"`} />;
  }
}