export function groupByCategory(
  data: Record<string, any>[],
  categoryKey: string,
  valueKey: string,
  method: "avg" | "sum" = "avg"
) {
  const grouped: Record<string, number[]> = {};

  for (const row of data) {
    const category = row[categoryKey];
    const value = Number(row[valueKey]);

    if (!category || isNaN(value)) continue;

    if (!grouped[category]) {
      grouped[category] = [];
    }

    grouped[category].push(value);
  }

  return Object.entries(grouped).map(
    ([category, values]) => ({
      [categoryKey]: category,
      [valueKey]:
        method === "sum"
          ? values.reduce((a, b) => a + b, 0)
          : values.reduce((a, b) => a + b, 0) /
            values.length,
    })
  );
}