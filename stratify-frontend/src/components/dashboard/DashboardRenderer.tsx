import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";

type Chart = {
  type: string;
  title: string;
  x?: string;
  y?: string;
  category?: string;
  value?: string;
  metric?: string;
};

type Props = {
  charts: Chart[];
  data: any[];
};

export default function DashboardRenderer({ charts, data }: Props) {
  const COLORS = ["#000000", "#8884d8", "#82ca9d", "#ffc658"];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {charts.map((chart, index) => {
        return (
          <div
            key={index}
            className="bg-white border rounded-xl p-4 shadow-sm"
          >
            <h3 className="text-sm font-semibold mb-4">{chart.title}</h3>

            {/* LINE CHART */}
            {chart.type === "line_chart" && (
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={data}>
                  <XAxis dataKey={chart.x} />
                  <YAxis />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey={chart.y}
                    stroke="#000"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}

            {/* BAR CHART */}
            {chart.type === "bar_chart" && (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={data}>
                  <XAxis dataKey={chart.x} />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey={chart.y} fill="#000000" />
                </BarChart>
              </ResponsiveContainer>
            )}

            {/* PIE CHART */}
            {chart.type === "pie_chart" && (
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={data}
                    dataKey={chart.value}
                    nameKey={chart.category}
                    outerRadius={80}
                    fill="#000"
                  >
                    {data.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}

            {/* KPI CARD */}
            {chart.type === "kpi_card" && (
              <div className="flex flex-col items-center justify-center h-[200px]">
                <p className="text-3xl font-bold text-black">
                  {data?.reduce(
                    (sum, item) => sum + (item[chart.metric!] || 0),
                    0
                  )}
                </p>
                <p className="text-xs text-gray-500 mt-2">
                  Total {chart.metric}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}