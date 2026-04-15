import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

type Props = {
  chart: any;
  data: any[];
};



export default function ChartRenderer({ chart, data }: Props) {
  if (!chart) return null;

  // 🔥 SINGLE STANDARD FORMAT
  const { type, x, y } = chart;

  const COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444"];

  switch (type) {
    case "bar_chart":
      return (
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={data}>
            <XAxis dataKey={x} />
            <YAxis />
            <Tooltip />
            <Bar dataKey={y} />
          </BarChart>
        </ResponsiveContainer>
      );

    case "line_chart":
      return (
        <ResponsiveContainer width="100%" height={250}>
          <LineChart data={data}>
            <XAxis dataKey={x} />
            <YAxis />
            <Tooltip />
            <Line dataKey={y} />
          </LineChart>
        </ResponsiveContainer>
      );

    case "pie_chart":
      return (
        <ResponsiveContainer width="100%" height={250}>
          <PieChart>
            <Pie data={data} dataKey={y} nameKey={x}>
              {data.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      );

    case "scatter_chart":
      return (
        <ResponsiveContainer width="100%" height={250}>
          <ScatterChart>
            <XAxis dataKey={x} />
            <YAxis dataKey={y} />
            <Tooltip />
            <Scatter data={data} />
          </ScatterChart>
        </ResponsiveContainer>
      );

    default:
      return (
        <div className="text-xs text-gray-400">
          Unsupported chart type: {type}
        </div>
      );
  }
}