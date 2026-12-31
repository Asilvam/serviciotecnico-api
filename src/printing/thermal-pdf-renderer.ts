import { buffer } from 'node:stream/consumers';
import PDFDocument from 'pdfkit';
import type { PrintTicketTrackingInfo } from './interfaces/print-ticket-result.interface';

const pointsPerMillimeter = 72 / 25.4;
const pageWidth = 80 * pointsPerMillimeter;
const horizontalMargin = 12;
const topMargin = 12;
const bottomMargin = 12;
const fontSize = 7.5;
const lineHeight = 9.4;
const minimumPageHeight = 240;

function ticketLines(content: string): string[] {
  const normalized = content.replace(/\r\n?/g, '\n').trimEnd();
  return normalized ? normalized.split('\n') : [''];
}

function calculateThermalPageHeight(lineCount: number): number {
  const contentHeight = Math.max(1, lineCount) * lineHeight;
  return Math.max(
    minimumPageHeight,
    topMargin + contentHeight + lineHeight * 2 + bottomMargin,
  );
}

export async function generateThermalPdf(
  orderNumber: string,
  content: string,
  tracking: PrintTicketTrackingInfo,
): Promise<Buffer> {
  const lines = ticketLines(content);
  const pageHeight = calculateThermalPageHeight(lines.length);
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
    .fillColor('#000000')
    .font('Courier')
    .fontSize(fontSize);

  lines.forEach((line, index) => {
    document.text(line, horizontalMargin, topMargin + index * lineHeight, {
      width: usableWidth,
      lineBreak: false,
    });
  });

  document
    .font('Helvetica')
    .fontSize(6.5)
    .text(
      `Estado actual: ${tracking.statusLabelEs}`,
      horizontalMargin,
      topMargin + (lines.length + 1) * lineHeight,
      { align: 'center', width: usableWidth },
    );

  document.end();
  return completed;
}
