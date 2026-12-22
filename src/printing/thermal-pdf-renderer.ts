import { buffer } from 'node:stream/consumers';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type { PrintTicketTrackingInfo } from './interfaces/print-ticket-result.interface';

const pointsPerMillimeter = 72 / 25.4;
const pageWidth = 80 * pointsPerMillimeter;
const horizontalMargin = 12;
const topMargin = 12;
const bottomMargin = 12;
const fontSize = 7.5;
const lineHeight = 9.4;
const qrSize = 92;
const qrGap = 8;
const qrCaptionHeight = 34;
const minimumPageHeight = 240;

function ticketLines(content: string): string[] {
  const normalized = content.replace(/\r\n?/g, '\n').trimEnd();
  return normalized ? normalized.split('\n') : [''];
}

function calculateThermalPageHeight(lineCount: number): number {
  const contentHeight = Math.max(1, lineCount) * lineHeight;
  return Math.max(
    minimumPageHeight,
    topMargin + contentHeight + qrGap + qrSize + qrCaptionHeight + bottomMargin,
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
  const qrBuffer = await QRCode.toBuffer(tracking.url, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 220,
  });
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

  const qrTop = topMargin + lines.length * lineHeight + qrGap;
  document.image(qrBuffer, (pageWidth - qrSize) / 2, qrTop, {
    width: qrSize,
    height: qrSize,
  });
  document
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .text(
      'CONSULTA EL ESTADO DE TU ORDEN',
      horizontalMargin,
      qrTop + qrSize + 4,
      {
        align: 'center',
        width: usableWidth,
      },
    )
    .font('Helvetica')
    .fontSize(6.5)
    .text(
      `Estado actual: ${tracking.statusLabelEs}`,
      horizontalMargin,
      qrTop + qrSize + 15,
      { align: 'center', width: usableWidth },
    );

  document.end();
  return completed;
}
