import { buffer } from 'node:stream/consumers';
import PDFDocument from 'pdfkit';
import type { ThermalLine } from './thermal-ticket-formatter';

const pointsPerMillimeter = 72 / 25.4;
const pageWidth = 80 * pointsPerMillimeter;
const horizontalMargin = 12;
const topMargin = 12;
const bottomMargin = 12;
const fontSize = 7.5;
const lineHeight = 9.4;
const height = (line: ThermalLine) =>
  line.style === 'title' ? 17 : line.style === 'total' ? 12 : lineHeight;

export async function generateThermalPdf(
  orderNumber: string,
  lines: ThermalLine[],
): Promise<Buffer> {
  const pageHeight =
    topMargin +
    lines.reduce((sum, line) => sum + height(line), 0) +
    bottomMargin;
  const usableWidth = pageWidth - horizontalMargin * 2;
  const document = new PDFDocument({
    size: [pageWidth, pageHeight],
    margins: {
      top: topMargin,
      right: horizontalMargin,
      bottom: bottomMargin,
      left: horizontalMargin,
    },
    info: {
      Title: `Ticket de servicio ${orderNumber}`,
      Subject: 'Ticket térmico de orden de servicio',
    },
  });
  const completed = buffer(document);

  document
    .rect(0, 0, pageWidth, pageHeight)
    .fill('#ffffff')
    .fillColor('#000000');

  let y = topMargin;
  for (const line of lines) {
    const size =
      line.style === 'title' ? 13 : line.style === 'total' ? 8.4 : fontSize;
    document
      .font(line.style ? 'Courier-Bold' : 'Courier')
      .fontSize(Math.min(size, usableWidth / (0.6 * line.text.length)));
    const offset = line.centered
      ? (usableWidth - document.widthOfString(line.text)) / 2
      : 0;
    document.text(line.text, horizontalMargin + offset, y, {
      lineBreak: false,
    });
    y += height(line);
  }
  document.end();
  return completed;
}
