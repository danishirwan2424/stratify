export function groupByCategory(
  data: Record<string, any>[],
  categoryKey: string,
  valueKey: string,
  method: "avg" | "sum" = "avg"
) {
  const grouped: Record<string, { sum: number; count: number }> = {};

  for (const row of data) {
    const category = row[categoryKey];
    const value = Number(row[valueKey]);

    if (category === undefined || category === null || category === "" || isNaN(value)) continue;

    const bucket = grouped[category];
    if (bucket) {
      bucket.sum += value;
      bucket.count += 1;
    } else {
      grouped[category] = { sum: value, count: 1 };
    }
  }

  return Object.entries(grouped).map(([category, { sum, count }]) => ({
    [categoryKey]: category,
    [valueKey]: method === "sum" ? sum : sum / count,
  }));
}