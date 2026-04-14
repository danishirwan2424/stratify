type Dataset = any[];

// 🔥 Auto detect BEST chart
export function autoDetectChart(data: Dataset) {
  if (!data || data.length === 0) {
    return { type: "bar_chart", title: "Empty Data" };
  }

  const sample = data[0];
  const keys = Object.keys(sample);

  const numeric = keys.filter((k) => typeof sample[k] === "number");
  const categorical = keys.filter((k) => typeof sample[k] === "string");

  const time = keys.find((k) =>
    k.toLowerCase().includes("date") ||
    k.toLowerCase().includes("time") ||
    k.toLowerCase().includes("month") ||
    k.toLowerCase().includes("year")
  );

  if (time && numeric.length > 0) {
    return {
      type: "line_chart",
      x: time,
      y: numeric[0],
      title: `${numeric[0]} over ${time}`,
    };
  }

  if (categorical.length > 0 && numeric.length > 0) {
    return {
      type: "bar_chart",
      x: categorical[0],
      y: numeric[0],
      title: `${numeric[0]} by ${categorical[0]}`,
    };
  }

  if (numeric.length >= 2) {
    return {
      type: "scatter_chart",
      x: numeric[0],
      y: numeric[1],
      title: `${numeric[0]} vs ${numeric[1]}`,
    };
  }

  if (categorical.length > 0) {
    return {
      type: "pie_chart",
      category: categorical[0],
      title: `${categorical[0]} Distribution`,
    };
  }

  return {
    type: "bar_chart",
    x: keys[0],
    y: keys[1],
    title: "Auto Chart",
  };
}

// 🔥 Manual chart but auto X/Y
export function autoChartConfig(type: string, data: Dataset) {
  if (!data || data.length === 0) return { type };

  const sample = data[0];
  const keys = Object.keys(sample);

  const numeric = keys.filter((k) => typeof sample[k] === "number");
  const categorical = keys.filter((k) => typeof sample[k] === "string");

  const x = categorical[0] || keys[0];
  const y = numeric[0] || keys[1];

  switch (type) {
    case "bar_chart":
      return { type, x, y, title: `${y} by ${x}` };

    case "line_chart":
      return { type, x, y, title: `${y} over ${x}` };

    case "pie_chart":
      return { type, category: x, value: y, title: `${y} distribution` };

    case "scatter_chart":
      return {
        type,
        x: numeric[0],
        y: numeric[1] || numeric[0],
        title: `${numeric[0]} vs ${numeric[1] || numeric[0]}`,
      };

    case "area_chart":
      return { type, x, y, title: `${y} trend` };

    case "stacked_bar":
      return {
        type,
        x,
        y: numeric[0],
        y2: numeric[1],
        title: "Comparison",
      };

    default:
      return { type };
  }
}