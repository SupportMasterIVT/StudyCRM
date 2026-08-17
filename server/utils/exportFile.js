import Papa from 'papaparse';
import * as XLSX from 'xlsx';

// Chunk 29 — one shared formatter for every export type, so CSV/Excel generation isn't
// duplicated per export. `columns` is an ordered [{ key, label }] list so the two
// formats can never drift on column naming/order, mirrored from parseLeadFile.js's own
// Papa/XLSX usage on the import side.

function toRows(rows, columns) {
  return rows.map((row) => {
    const out = {};
    for (const { key, label } of columns) out[label] = row[key] ?? '';
    return out;
  });
}

export function toCSV(rows, columns) {
  return Papa.unparse(toRows(rows, columns));
}

export function toExcel(rows, columns) {
  const sheet = XLSX.utils.json_to_sheet(toRows(rows, columns));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Export');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

// Sends the formatted file as a real download — shared response-header handling so
// every export controller doesn't repeat the Content-Type/Content-Disposition dance.
export function sendExport(res, filenameBase, format, rows, columns) {
  if (format === 'xlsx') {
    const buffer = toExcel(rows, columns);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.xlsx"`);
    return res.send(buffer);
  }
  const csv = toCSV(rows, columns);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.csv"`);
  return res.send(csv);
}
