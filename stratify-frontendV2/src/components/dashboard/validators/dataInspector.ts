export function inspectDataColumns(data: Record<string, any>[]) {
  if (!data.length) {
    return {
      columns: [],
      numericCols: [],
      textCols: [],
    };
  }

  const columns = Object.keys(data[0]);

  const isNumericColumn = (col: string) => {
    const sample = data.slice(0, 15);

    const validCount = sample.filter((row) => {
      const val = row[col];
      return val !== null && val !== "" && !isNaN(Number(val));
    }).length;

    return validCount / sample.length >= 0.6;
  };

  const numericCols = columns.filter(isNumericColumn);
  const textCols = columns.filter((col) => !numericCols.includes(col));

  return {
    columns,
    numericCols,
    textCols,
  };
}