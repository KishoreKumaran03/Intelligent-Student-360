/**
 * Table downloads for Reports & Data: CSV (opens in Excel) and PDF (A4 landscape, header row repeated
 * on every page, page numbers). Columns are { label, value(row), width? } where width is in millimetres.
 */

const safeName = name => String(name).replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '-').toLowerCase() || 'report';

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCsv(columns, rows) {
  const cell = value => {
    const text = value === null || value === undefined ? '' : String(value);
    // Quote when needed, and stop spreadsheet formula injection from text that starts with = + - @.
    const guarded = /^[=+\-@]/.test(text) && !/^-?\d/.test(text) ? `'${text}` : text;
    return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
  };
  return [columns.map(column => cell(column.label)).join(','), ...rows.map(row => columns.map(column => cell(column.value(row))).join(','))].join('\r\n');
}

export function downloadCsv(title, columns, rows) {
  // The byte-order mark makes Excel read the file as UTF-8 (names with accents, the · separator).
  download(new Blob(['﻿', toCsv(columns, rows)], { type: 'text/csv;charset=utf-8' }), `${safeName(title)}-${new Date().toISOString().slice(0, 10)}.csv`);
}

export async function downloadPdf({ title, subtitle = '', columns, rows, notes = [] }) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const page = { width: doc.internal.pageSize.getWidth(), height: doc.internal.pageSize.getHeight(), margin: 12 };
  const usable = page.width - page.margin * 2;
  const fixed = columns.reduce((sum, column) => sum + (column.width || 0), 0);
  const flexible = columns.filter(column => !column.width).length;
  const widths = columns.map(column => column.width || Math.max(16, (usable - fixed) / (flexible || 1)));
  const scale = Math.min(1, usable / widths.reduce((sum, width) => sum + width, 0));
  const colWidths = widths.map(width => width * scale);
  const lineHeight = 4.2;
  let y = page.margin;

  const ascii = text => String(text ?? '').replace(/[·•]/g, '-').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/≥/g, '>=').replace(/≤/g, '<=');
  const header = () => {
    doc.setFillColor(23, 54, 93);
    doc.rect(page.margin, y, usable, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    let x = page.margin + 1.5;
    columns.forEach((column, index) => { doc.text(doc.splitTextToSize(ascii(column.label), colWidths[index] - 2)[0], x, y + 4.7); x += colWidths[index]; });
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'normal');
    y += 8.5;
  };

  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(16, 24, 40);
  doc.text(ascii(title), page.margin, y + 5); y += 10;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90, 100, 120);
  for (const line of [subtitle, `Generated ${new Date().toLocaleString('en-IN')} - ${rows.length} row${rows.length === 1 ? '' : 's'}`, ...notes].filter(Boolean)) {
    for (const part of doc.splitTextToSize(ascii(line), usable)) { doc.text(part, page.margin, y); y += 4.5; }
  }
  y += 2;
  header();
  doc.setFontSize(8);
  rows.forEach((row, rowIndex) => {
    const cells = columns.map((column, index) => doc.splitTextToSize(ascii(column.value(row)), colWidths[index] - 2.5));
    const height = Math.max(...cells.map(lines => lines.length)) * lineHeight + 2;
    if (y + height > page.height - page.margin - 6) { doc.addPage(); y = page.margin; header(); doc.setFontSize(8); }
    if (rowIndex % 2 === 1) { doc.setFillColor(244, 246, 250); doc.rect(page.margin, y - 1, usable, height, 'F'); }
    let x = page.margin + 1.5;
    cells.forEach((lines, index) => { doc.text(lines, x, y + 2.8); x += colWidths[index]; });
    y += height;
  });
  if (!rows.length) { doc.setTextColor(120, 120, 120); doc.text('No records match the current filters.', page.margin, y + 4); }
  const pages = doc.getNumberOfPages();
  for (let index = 1; index <= pages; index += 1) {
    doc.setPage(index); doc.setFontSize(7.5); doc.setTextColor(140, 148, 165);
    doc.text(`Intelligent Student 360 - ${ascii(title)}`, page.margin, page.height - 6);
    doc.text(`Page ${index} of ${pages}`, page.width - page.margin, page.height - 6, { align: 'right' });
  }
  doc.save(`${safeName(title)}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
