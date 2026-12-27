export type PrintJobStatus =
  | 'queued'
  | 'printing'
  | 'sent_to_printer'
  | 'sent_to_printer_with_warning'
  | 'failed'
  | 'unknown';

export type PrinterProfile = 'thermal_escpos' | 'system_pdf';
export type SystemPaperSize = 'A4' | 'LETTER';
export const MAX_SYSTEM_PDF_BYTES = 750 * 1024;
export const MAX_THERMAL_ESCPOS_BYTES = 128 * 1024;

export interface PrintTicketTrackingInfo {
  url: string;
  status: string;
  statusLabelEs: string;
}

export interface PrintDocumentSummary {
  createdAt?: string;
  status: string;
  statusLabelEs: string;
  priority: string;
  priorityLabelEs: string;
  customerName?: string;
  technicianName?: string;
  deviceType: string;
  deviceBrand: string;
  deviceModel?: string;
  serialNumber?: string;
  problemDescription: string;
  diagnosis?: string;
  workDone?: string;
  laborCost: number;
  partsCost: number;
  totalCost: number;
  finalServiceAmount?: number | null;
  estimatedDelivery?: string;
  deliveredAt?: string;
  items: Array<{
    productName: string;
    quantity: number;
    unitPrice: number;
  }>;
}

interface PrintDocumentJob {
  type: 'service_order_ticket';
  jobId: string;
  printerId: string;
  orderId: string;
  orderNumber: string;
  generatedAt: string;
}

interface ThermalPrintTicket extends PrintDocumentJob {
  printerProfile: 'thermal_escpos';
  mimeType: 'text/plain';
  business?: { name: string; phone: string };
  content: string;
  width: number;
  paperWidthMm: number;
  tracking: PrintTicketTrackingInfo;
  summary: PrintDocumentSummary;
}

interface EscposPrintTicket extends PrintDocumentJob {
  printerProfile: 'thermal_escpos';
  mimeType: 'application/vnd.escpos';
  bytes: Buffer;
}

interface PdfPrintTicket extends PrintDocumentJob {
  printerProfile: 'system_pdf';
  paperSize: SystemPaperSize;
  mimeType: 'application/pdf';
  pdf: Buffer;
}

interface ThermalPdfPrintTicket extends PrintDocumentJob {
  printerProfile: 'thermal_escpos';
  mimeType: 'application/pdf';
  pdf: Buffer;
}

export type PrintTicketResult =
  | ThermalPrintTicket
  | EscposPrintTicket
  | PdfPrintTicket
  | ThermalPdfPrintTicket;

export interface PrintTicketAcknowledgement {
  accepted: boolean;
  jobId: string;
  message?: string;
}

export interface PrintDispatchResult {
  jobId: string;
  printerId: string;
  printerProfile: PrinterProfile;
  orderId: string;
  orderNumber: string;
  status: PrintJobStatus;
  queuedAt: string;
}

export interface PrintJobResult extends PrintDispatchResult {
  startedAt?: string;
  completedAt?: string;
  errorCode?: string;
  errorMessage?: string;
  warnings?: string[];
}
