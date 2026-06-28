// 📁 utils/excelReader.ts

/**
 * Safely finds a key inside an object matching case-insensitively and ignoring outer spaces.
 */
export function getFlexibleKey(row: Record<string, any>, targetKey: string): string {
  if (!row || !targetKey) return "";
  if (targetKey in row) return targetKey; // Direct match catch

  const cleanTarget = targetKey.trim().toLowerCase();
  const foundKey = Object.keys(row).find(
    (k) => k.trim().toLowerCase() === cleanTarget
  );
  
  return foundKey || targetKey;
}

/**
 * Parses numeric data out of dirty text values (handles "$1,250.50", "45%", etc.)
 */
export function safeParseNumber(value: any): number {
  if (typeof value === "number") return value;
  if (value === null || value === undefined) return 0;

  // Strip dollar signs, commas, percentages, and spaces
  const cleanString = String(value).replace(/[$,%\s]/g, "");
  const parsed = parseFloat(cleanString);
  
  return isNaN(parsed) ? 0 : parsed;
}