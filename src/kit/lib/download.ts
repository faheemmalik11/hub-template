import { asPlainText } from "./csv-safe";

export function downloadTextFile(fileName: string, content: string, mimeType = "text/csv") {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function toCsv(rows: string[][]): string {
  return rows
    .map((row) => row.map((cell) => `"${asPlainText(cell).replace(/"/g, '""')}"`).join(";"))
    .join("\r\n");
}
