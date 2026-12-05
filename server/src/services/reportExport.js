import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

const isNumeric = (c) => c.type === 'money' || c.type === 'number';

function format(value, column) {
  if (value === null || value === undefined || value === '') return '';
  if (column.type === 'money') return Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (column.type === 'number') return Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });
  return String(value);
}

function totals(report) {
  const out = {};
  report.columns.filter((c) => c.sum).forEach((c) => {
    out[c.key] = report.rows.reduce((s, r) => s + Number(r[c.key] || 0), 0);
  });
  return out;
}

export async function sendExcel(res, report, filename) {
  const cols = report.columns;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Hawassa University Fleet Management';
  wb.created = new Date();
  const ws = wb.addWorksheet(report.title.slice(0, 31));
  ws.columns = cols.map((c) => ({ key: c.key, width: Math.max(c.width || 12, 10) }));

  ws.mergeCells(1, 1, 1, cols.length);
  ws.getCell(1, 1).value = `Hawassa University - ${report.title}`;
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: 'FF1E3A8A' } };
  ws.mergeCells(2, 1, 2, cols.length);
  ws.getCell(2, 1).value = report.subtitle;
  ws.getCell(2, 1).font = { color: { argb: 'FF64748B' } };

  let rowNo = 3;
  report.summary.forEach((s) => {
    const row = ws.getRow(rowNo);
    row.getCell(1).value = s.label;
    row.getCell(1).font = { bold: true };
    row.getCell(2).value = s.value;
    if (s.type === 'money') row.getCell(2).numFmt = '#,##0.00';
    if (s.type === 'number') row.getCell(2).numFmt = '#,##0.##';
    rowNo += 1;
  });

  rowNo += 1;
  const headerRow = ws.getRow(rowNo);
  cols.forEach((c, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.alignment = { horizontal: isNumeric(c) ? 'right' : 'left', vertical: 'middle' };
  });
  headerRow.height = 20;
  const headerNo = rowNo;

  report.rows.forEach((r) => {
    rowNo += 1;
    const row = ws.getRow(rowNo);
    cols.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      cell.value = r[c.key] === undefined ? null : r[c.key];
      if (c.type === 'money') cell.numFmt = '#,##0.00';
      if (c.type === 'number') cell.numFmt = '#,##0.##';
    });
  });

  const sums = totals(report);
  if (Object.keys(sums).length) {
    rowNo += 1;
    const row = ws.getRow(rowNo);
    row.getCell(1).value = 'TOTAL';
    cols.forEach((c, i) => {
      if (sums[c.key] !== undefined) {
        row.getCell(i + 1).value = sums[c.key];
        row.getCell(i + 1).numFmt = c.type === 'money' ? '#,##0.00' : '#,##0.##';
      }
    });
    row.font = { bold: true };
    row.eachCell((cell) => { cell.border = { top: { style: 'thin' } }; });
  }

  ws.autoFilter = { from: { row: headerNo, column: 1 }, to: { row: headerNo, column: cols.length } };
  ws.views = [{ state: 'frozen', ySplit: headerNo }];

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}

export function sendPdf(res, report, filename, generatedBy) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36, bufferPages: true });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`);
  doc.pipe(res);

  const cols = report.columns;
  const W = doc.page.width - 72;
  const ROW_H = 18;
  const totalWeight = cols.reduce((s, c) => s + (c.width || 12), 0);
  const widths = cols.map((c) => ((c.width || 12) / totalWeight) * W);

  doc.font('Helvetica-Bold').fontSize(16).fillColor('#1E3A8A').text(`Hawassa University - ${report.title}`, 36, 36);
  doc.font('Helvetica').fontSize(9).fillColor('#64748B')
    .text(`${report.subtitle}   |   Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} by ${generatedBy}`);
  doc.moveDown(0.6);

  doc.font('Helvetica').fontSize(10).fillColor('#0F172A');
  report.summary.forEach((s) => {
    doc.text(`${s.label}: ${format(s.value, { type: s.type })}`);
  });

  const drawHeader = (y) => {
    doc.rect(36, y, W, ROW_H).fill('#1E3A8A');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
    let x = 36;
    cols.forEach((c, i) => {
      doc.text(c.header, x + 3, y + 5, { width: widths[i] - 6, height: ROW_H - 6, ellipsis: true, lineBreak: false, align: isNumeric(c) ? 'right' : 'left' });
      x += widths[i];
    });
    return y + ROW_H;
  };

  const drawRow = (y, values, shade, bold) => {
    if (shade) doc.rect(36, y, W, ROW_H).fill('#F1F5F9');
    doc.fillColor('#0F172A').font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    let x = 36;
    cols.forEach((c, i) => {
      doc.text(values[i], x + 3, y + 5, { width: widths[i] - 6, height: ROW_H - 6, ellipsis: true, lineBreak: false, align: isNumeric(c) ? 'right' : 'left' });
      x += widths[i];
    });
    return y + ROW_H;
  };

  let y = drawHeader(doc.y + 8);
  report.rows.forEach((r, idx) => {
    if (y + ROW_H > doc.page.height - 56) {
      doc.addPage();
      y = drawHeader(36);
    }
    y = drawRow(y, cols.map((c) => format(r[c.key], c)), idx % 2 === 0, false);
  });

  const sums = totals(report);
  if (Object.keys(sums).length) {
    if (y + ROW_H > doc.page.height - 56) {
      doc.addPage();
      y = 36;
    }
    drawRow(y, cols.map((c, i) => (i === 0 ? 'TOTAL' : sums[c.key] !== undefined ? format(sums[c.key], c) : '')), false, true);
  }

  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i += 1) {
    doc.switchToPage(pages.start + i);
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(8).fillColor('#64748B')
      .text(`Page ${i + 1} of ${pages.count}`, 36, doc.page.height - 28, { width: W, align: 'right', lineBreak: false });
  }
  doc.end();
}