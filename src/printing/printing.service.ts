import { ServiceBusinessService } from '../service-business/service-business.module';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  PrinterProfile,
  PrintDispatchResult,
  PrintTicketResult,
  SystemPaperSize,
} from './interfaces/print-ticket-result.interface';
import {
  MAX_SYSTEM_PDF_BYTES,
  MAX_THERMAL_ESCPOS_BYTES,
} from './interfaces/print-ticket-result.interface';
import { generateThermalEscpos } from './thermal-escpos-renderer';
import { generateThermalPdf } from './thermal-pdf-renderer';
import { generateSystemPdf } from './system-pdf-renderer';
import { ThermalTicketFormatter } from './thermal-ticket-formatter';
import type { ThermalTicketInput } from './thermal-ticket-formatter';
import { PrintDispatchException, PrintGateway } from './print.gateway';
import { PrintJobsService } from './print-jobs.service';
import { STATUS_LABELS, PRIORITY_LABELS } from './print-labels';

function toIsoInstant(value?: Date | string): string | undefined {
  if (!value) {
    return undefined;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function toCalendarDate(value?: Date | string): string | undefined {
  if (!value) {
    return undefined;
  }
  if (typeof value === 'string') {
    const calendarDate = /^(\d{4}-\d{2}-\d{2})/.exec(value)?.[1];
    if (calendarDate) {
      return calendarDate;
    }
  }
  return toIsoInstant(value)?.slice(0, 10);
}

@Injectable()
export class PrintingService {
  private readonly logger = new Logger(PrintingService.name);

  constructor(
    private readonly thermalTicketFormatter: ThermalTicketFormatter,
    private readonly printGateway: PrintGateway,
    private readonly printJobsService: PrintJobsService,
    private readonly configService: ConfigService,
    private readonly businessService: ServiceBusinessService,
  ) {}

  async generateAndDispatch(
    payload: ThermalTicketInput,
    requestedProfile?: PrinterProfile,
  ): Promise<PrintDispatchResult> {
    const printerId = this.configService.get<string>(
      'DEFAULT_PRINTER_ID',
      'default-printer',
    );
    const configuredProfile = this.configService.get<string>(
      'PRINT_PROFILE',
      'thermal_escpos',
    );
    const printerProfile: PrinterProfile =
      requestedProfile ??
      (configuredProfile === 'system_pdf' ? 'system_pdf' : 'thermal_escpos');
    if (!this.printGateway.isPrinterConnected(printerId)) {
      throw new ServiceUnavailableException(
        'La impresora no esta disponible. Verifica que el agente este conectado.',
      );
    }

    const activeJob = await this.printJobsService.findActive(
      payload.orderId,
      printerId,
      printerProfile,
    );
    if (activeJob) {
      this.logger.warn(
        `print.active_job_reused jobId=${activeJob.jobId} orderId=${payload.orderId} printerId=${printerId} profile=${printerProfile}`,
      );
      return this.printJobsService.toDispatchResult(activeJob);
    }

    const job = await this.printJobsService.create({
      printerId,
      printerProfile,
      orderId: payload.orderId,
      orderNumber: payload.orderNumber,
    });
    let ticket: PrintTicketResult;
    try {
      const business = await this.businessService.getDetails();
      ticket = await this.generateTicket(
        {
          ...payload,
          business:
            printerProfile === 'system_pdf'
              ? { ...business, name: business.name.replace(/\n/g, ' ') }
              : business,
        },
        job.jobId,
        printerId,
        printerProfile,
      );
    } catch (error) {
      await this.printJobsService.markFailed(
        job.jobId,
        printerId,
        'TICKET_GENERATION_FAILED',
        error instanceof Error
          ? error.message
          : 'No fue posible generar el documento de impresion.',
      );
      throw error;
    }

    try {
      await this.printGateway.dispatchToPrinter(printerId, ticket);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'El agente no pudo recibir el trabajo.';
      if (error instanceof PrintDispatchException && error.outcomeUncertain) {
        await this.printJobsService.markUnknown(
          job.jobId,
          printerId,
          'AGENT_ACK_TIMEOUT',
          message,
        );
        this.logger.warn(
          `print.unknown jobId=${job.jobId} orderId=${ticket.orderId} printerId=${printerId} profile=${printerProfile}`,
        );
        return this.printJobsService.toDispatchResult(
          await this.printJobsService.findOne(job.jobId),
        );
      }
      await this.printJobsService.markFailed(
        job.jobId,
        printerId,
        'AGENT_UNAVAILABLE',
        message,
      );
      throw error;
    }

    this.logger.log(
      `print.queued jobId=${job.jobId} orderId=${ticket.orderId} printerId=${printerId} profile=${printerProfile}`,
    );
    return this.printJobsService.toDispatchResult(job);
  }

  private async generateTicket(
    payload: ThermalTicketInput,
    jobId: string,
    printerId: string,
    printerProfile: PrinterProfile,
  ): Promise<PrintTicketResult> {
    const trackingBaseUrl = this.configService
      .get<string>('PUBLIC_TRACKING_BASE_URL', 'http://localhost:5173')
      .replace(/\/+$/, '');

    const statusLabelEs = STATUS_LABELS[payload.status] ?? payload.status;
    const tracking = {
      url: `${trackingBaseUrl}/tracking/${payload.trackingToken}`,
      status: payload.status,
      statusLabelEs,
    };
    const job = {
      type: 'service_order_ticket' as const,
      jobId,
      printerId,
      orderId: payload.orderId,
      orderNumber: payload.orderNumber,
      generatedAt: new Date().toISOString(),
    };
    const summary = {
      createdAt: toIsoInstant(payload.createdAt),
      status: payload.status,
      statusLabelEs,
      priority: payload.priority,
      priorityLabelEs: PRIORITY_LABELS[payload.priority] ?? payload.priority,
      customerName: payload.customerName,
      technicianName: payload.technicianName,
      deviceType: payload.deviceType,
      deviceBrand: payload.deviceBrand,
      deviceModel: payload.deviceModel,
      serialNumber: payload.serialNumber,
      problemDescription: payload.problemDescription,
      diagnosis: payload.diagnosis,
      workDone: payload.workDone,
      laborCost: payload.laborCost ?? 0,
      partsCost: payload.partsCost ?? 0,
      totalCost: payload.totalCost ?? 0,
      finalServiceAmount: payload.finalServiceAmount,
      estimatedDelivery: toCalendarDate(payload.estimatedDelivery),
      deliveredAt: toIsoInstant(payload.deliveredAt),
      items: payload.items.map((item) => ({ ...item })),
    };

    if (printerProfile === 'system_pdf') {
      const configuredPaperSize = this.configService.get<string>(
        'SYSTEM_PAPER_SIZE',
        'LETTER',
      );
      const paperSize: SystemPaperSize =
        configuredPaperSize.toUpperCase() === 'LETTER' ? 'LETTER' : 'A4';
      const pdf = await generateSystemPdf({
        ...job,
        paperSize,
        business: payload.business,
        summary,
        trackingUrl: tracking.url,
      });
      if (pdf.length > MAX_SYSTEM_PDF_BYTES) {
        throw new Error(
          'El PDF de la orden supera el tamaño permitido para impresión.',
        );
      }
      return {
        ...job,
        printerProfile,
        paperSize,
        mimeType: 'application/pdf',
        pdf,
      };
    }

    const lines = this.thermalTicketFormatter.format(payload);
    if (this.printGateway.supportsThermalEscpos(printerId)) {
      const bytes = generateThermalEscpos(lines);
      if (bytes.length > MAX_THERMAL_ESCPOS_BYTES) {
        throw new Error(
          'El ticket térmico supera el tamaño permitido para impresión.',
        );
      }
      return {
        ...job,
        printerProfile,
        mimeType: 'application/vnd.escpos',
        bytes,
      };
    }

    if (this.printGateway.supportsThermalPdf(printerId)) {
      const pdf = await generateThermalPdf(payload.orderNumber, lines);
      if (pdf.length > MAX_SYSTEM_PDF_BYTES) {
        throw new Error(
          'El PDF del ticket térmico supera el tamaño permitido para impresión.',
        );
      }
      return { ...job, printerProfile, mimeType: 'application/pdf', pdf };
    }

    return {
      ...job,
      printerProfile,
      mimeType: 'text/plain',
      business: payload.business,
      content: lines
        .map(({ text, centered }) =>
          centered
            ? ' '.repeat(
                Math.max(
                  0,
                  Math.floor(
                    (this.thermalTicketFormatter.getWidth() - text.length) / 2,
                  ),
                ),
              ) + text
            : text,
        )
        .join('\n'),
      width: this.thermalTicketFormatter.getWidth(),
      paperWidthMm: this.thermalTicketFormatter.getPaperWidthMm(),
      tracking,
      summary,
    };
  }
}
