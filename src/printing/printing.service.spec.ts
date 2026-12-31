import { inflateSync } from 'node:zlib';
import type { PrintTicketResult } from './interfaces/print-ticket-result.interface';
import { ServiceBusinessService } from '../service-business/service-business.module';
import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { PrintingService } from './printing.service';
import { ThermalTicketFormatter } from './thermal-ticket-formatter';
import { PrintJobsService } from './print-jobs.service';
import { PrintDispatchException, type PrintGateway } from './print.gateway';
import type { PrintJobResult } from './interfaces/print-ticket-result.interface';

const thermalInput = {
  orderId: '67d0f4a5f99f719467f91a07',
  orderNumber: 'OT-0001',
  trackingToken: 'signed-token',
  status: 'in_progress',
  priority: 'medium',
  customerId: '67d0f4a5f99f719467f91a02',
  deviceType: 'Notebook',
  deviceBrand: 'Lenovo',
  problemDescription: 'No enciende',
  items: [],
};

const businessService = {
  getDetails: () =>
    Promise.resolve({ name: 'Taller Central', phone: '+56 9 1234 5678' }),
} as ServiceBusinessService;

describe('PrintingService', () => {
  const queuedJob: PrintJobResult = {
    jobId: 'job-1',
    printerId: 'reception-80mm',
    printerProfile: 'thermal_escpos',
    orderId: thermalInput.orderId,
    orderNumber: thermalInput.orderNumber,
    status: 'queued',
    queuedAt: '2026-07-30T12:00:00.000Z',
  };

  function createPrintJobsMock(result: PrintJobResult = queuedJob) {
    return {
      create: jest.fn().mockResolvedValue(queuedJob),
      findActive: jest.fn().mockResolvedValue(undefined),
      markFailed: jest.fn().mockResolvedValue(undefined),
      markUnknown: jest.fn().mockResolvedValue(undefined),
      findOne: jest.fn().mockResolvedValue(result),
      toDispatchResult: jest.fn().mockReturnValue(result),
    } as unknown as PrintJobsService;
  }

  it('rejects the request before creating a job when the agent is offline', async () => {
    const gateway = {
      isPrinterConnected: jest.fn().mockReturnValue(false),
      dispatchToPrinter: jest.fn(),
    } as unknown as PrintGateway;
    const jobs = createPrintJobsMock();
    const service = new PrintingService(
      new ThermalTicketFormatter(),
      gateway,
      jobs,
      new ConfigService({ DEFAULT_PRINTER_ID: 'reception-80mm' }),
      businessService,
    );
    const createSpy = jest.spyOn(jobs, 'create');

    await expect(service.generateAndDispatch(thermalInput)).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('dispatches a correlated job with public tracking information', async () => {
    const dispatchToPrinter = jest.fn().mockResolvedValue({
      accepted: true,
      jobId: 'acknowledged-job',
    });
    const gateway = {
      isPrinterConnected: jest.fn().mockReturnValue(true),
      supportsThermalEscpos: jest.fn().mockReturnValue(false),
      supportsThermalPdf: jest.fn().mockReturnValue(false),
      dispatchToPrinter,
    } as unknown as PrintGateway;
    const jobs = createPrintJobsMock();
    const service = new PrintingService(
      new ThermalTicketFormatter(),
      gateway,
      jobs,
      new ConfigService({
        DEFAULT_PRINTER_ID: 'reception-80mm',
        PUBLIC_TRACKING_BASE_URL: 'https://st.example.com/',
      }),
      businessService,
    );

    const result = await service.generateAndDispatch(thermalInput);

    expect(result).toEqual(
      expect.objectContaining({
        printerId: 'reception-80mm',
        status: 'queued',
      }),
    );
    expect(dispatchToPrinter).toHaveBeenCalledWith(
      'reception-80mm',
      expect.objectContaining({
        type: 'service_order_ticket',
        jobId: result.jobId,
        printerProfile: 'thermal_escpos',
        business: { name: 'Taller Central', phone: '+56 9 1234 5678' },
        content: expect.stringMatching(
          /Taller Central[\s\S]*Tel: \+56 9 1234 5678[\s\S]*ORDEN DE SERVICIO/,
        ) as object,
        tracking: {
          url: 'https://st.example.com/tracking/signed-token',
          status: 'in_progress',
          statusLabelEs: 'EN PROCESO',
        },
      }),
    );
  });

  it('centers each commercial name line in the ESC/POS ticket', async () => {
    jest.spyOn(businessService, 'getDetails').mockResolvedValueOnce({
      name: 'Space X\nServicio Técnico Celulares\nQuintero',
      phone: '+56 9 1234 5678',
    });
    const dispatchToPrinter = jest
      .fn<Promise<unknown>, [string, PrintTicketResult]>()
      .mockResolvedValue({ accepted: true, jobId: queuedJob.jobId });
    const gateway = {
      isPrinterConnected: () => true,
      supportsThermalEscpos: () => true,
      dispatchToPrinter,
    } as unknown as PrintGateway;
    const service = new PrintingService(
      new ThermalTicketFormatter(),
      gateway,
      createPrintJobsMock(),
      new ConfigService({ PUBLIC_TRACKING_BASE_URL: 'https://st.example.com' }),
      businessService,
    );

    await service.generateAndDispatch({
      ...thermalInput,
      customerName: 'José Muñoz',
    });

    const ticket = dispatchToPrinter.mock.calls[0][1];
    if (ticket.mimeType !== 'application/vnd.escpos') {
      throw new Error('Expected an ESC/POS ticket');
    }
    expect(ticket.jobId).toBe(queuedJob.jobId);
    expect(ticket).not.toHaveProperty('content');
    expect(ticket).not.toHaveProperty('summary');
    expect(ticket.bytes.subarray(0, 2)).toEqual(Buffer.from([0x1b, 0x40]));
    const raw = ticket.bytes.toString('ascii');
    const centered = '\x1ba\x01';
    const bold = '\x1bE\x01';
    const large = '\x1d!\x11';
    const normal = '\x1bE\x00\x1d!\x00';
    expect(raw).toContain(
      centered +
        bold +
        large +
        'Space X\n' +
        centered +
        normal +
        'Servicio Tecnico Celulares\n' +
        centered +
        normal +
        'Quintero\n',
    );
    expect(raw).toContain(centered + bold + large + thermalInput.orderNumber);
    expect(raw).not.toContain(thermalInput.orderId);
    expect(raw).not.toMatch(/Prioridad|Sin items|Subtotal|Mano de obra|\$0/);
    expect(raw).toContain('Por definir');
    expect(raw.match(/EN PROCESO/g)).toHaveLength(1);
    expect(raw).toContain('Gracias por su preferencia');
    expect(ticket.bytes.toString('ascii')).toContain('Jose Munoz');
    expect(ticket.bytes.toString('ascii')).toContain('Tel: +56 9 1234 5678');
    expect(ticket.bytes.toString('ascii')).not.toContain(
      'https://st.example.com/tracking/signed-token',
    );
    expect(ticket.bytes.includes(Buffer.from([0x1d, 0x28, 0x6b]))).toBe(false);
    expect(ticket.bytes.toString('ascii')).not.toContain('Consulta estado:');
    expect(ticket.bytes.subarray(-4)).toEqual(
      Buffer.from([0x1d, 0x56, 0x41, 0x00]),
    );
  });

  it('sends a prepared 80 mm PDF to a compatible CUPS agent', async () => {
    const dispatchToPrinter = jest
      .fn<Promise<unknown>, [string, PrintTicketResult]>()
      .mockResolvedValue({ accepted: true, jobId: queuedJob.jobId });
    const gateway = {
      isPrinterConnected: () => true,
      supportsThermalEscpos: () => false,
      supportsThermalPdf: () => true,
      dispatchToPrinter,
    } as unknown as PrintGateway;
    const service = new PrintingService(
      new ThermalTicketFormatter(),
      gateway,
      createPrintJobsMock(),
      new ConfigService(),
      businessService,
    );

    await service.generateAndDispatch(thermalInput);

    const ticket = dispatchToPrinter.mock.calls[0][1];
    if (
      ticket.mimeType !== 'application/pdf' ||
      ticket.printerProfile !== 'thermal_escpos'
    ) {
      throw new Error('Expected a prepared thermal PDF');
    }
    expect(ticket.pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(ticket.pdf.toString('latin1')).not.toContain('/Subtype /Image');
    expect(ticket.pdf.toString('latin1')).toMatch(/MediaBox \[0 0 226\.77165/);
    expect(ticket).not.toHaveProperty('content');
    expect(ticket).not.toHaveProperty('tracking');
  });

  it('reuses an active job instead of dispatching a duplicate ticket', async () => {
    const dispatchToPrinter = jest.fn();
    const gateway = {
      isPrinterConnected: jest.fn().mockReturnValue(true),
      supportsThermalEscpos: jest.fn().mockReturnValue(false),
      supportsThermalPdf: jest.fn().mockReturnValue(false),
      dispatchToPrinter,
    } as unknown as PrintGateway;
    const jobs = createPrintJobsMock();
    const findActiveSpy = jest
      .spyOn(jobs, 'findActive')
      .mockResolvedValue(queuedJob);
    const createSpy = jest.spyOn(jobs, 'create');
    const service = new PrintingService(
      new ThermalTicketFormatter(),
      gateway,
      jobs,
      new ConfigService({ DEFAULT_PRINTER_ID: 'reception-80mm' }),
      businessService,
    );

    await expect(service.generateAndDispatch(thermalInput)).resolves.toEqual(
      expect.objectContaining({ jobId: queuedJob.jobId }),
    );
    expect(findActiveSpy).toHaveBeenCalledWith(
      queuedJob.orderId,
      queuedJob.printerId,
      queuedJob.printerProfile,
    );
    expect(createSpy).not.toHaveBeenCalled();
    expect(dispatchToPrinter).not.toHaveBeenCalled();
  });

  it('marks the job failed when ticket generation throws', async () => {
    const gateway = {
      isPrinterConnected: jest.fn().mockReturnValue(true),
      supportsThermalEscpos: jest.fn().mockReturnValue(false),
      supportsThermalPdf: jest.fn().mockReturnValue(false),
      dispatchToPrinter: jest.fn(),
    } as unknown as PrintGateway;
    const jobs = createPrintJobsMock();
    const markFailedSpy = jest.spyOn(jobs, 'markFailed');
    const formatter = {
      format: jest.fn(() => {
        throw new Error('Invalid ticket date');
      }),
      getWidth: jest.fn().mockReturnValue(40),
      getPaperWidthMm: jest.fn().mockReturnValue(80),
    } as unknown as ThermalTicketFormatter;
    const service = new PrintingService(
      formatter,
      gateway,
      jobs,
      new ConfigService({ DEFAULT_PRINTER_ID: 'reception-80mm' }),
      businessService,
    );

    await expect(service.generateAndDispatch(thermalInput)).rejects.toThrow(
      'Invalid ticket date',
    );
    expect(markFailedSpy).toHaveBeenCalledWith(
      queuedJob.jobId,
      queuedJob.printerId,
      'TICKET_GENERATION_FAILED',
      'Invalid ticket date',
    );
  });

  it('returns an unknown job instead of claiming failure after an acknowledgement timeout', async () => {
    const unknownJob: PrintJobResult = {
      ...queuedJob,
      status: 'unknown',
      errorCode: 'AGENT_ACK_TIMEOUT',
      errorMessage: 'Agent acknowledgement timeout',
    };
    const gateway = {
      isPrinterConnected: jest.fn().mockReturnValue(true),
      supportsThermalEscpos: jest.fn().mockReturnValue(false),
      supportsThermalPdf: jest.fn().mockReturnValue(false),
      dispatchToPrinter: jest
        .fn()
        .mockRejectedValue(
          new PrintDispatchException('Agent acknowledgement timeout', true),
        ),
    } as unknown as PrintGateway;
    const jobs = createPrintJobsMock(unknownJob);
    const markUnknownSpy = jest.spyOn(jobs, 'markUnknown');
    const service = new PrintingService(
      new ThermalTicketFormatter(),
      gateway,
      jobs,
      new ConfigService({ DEFAULT_PRINTER_ID: 'reception-80mm' }),
      businessService,
    );

    await expect(service.generateAndDispatch(thermalInput)).resolves.toEqual(
      expect.objectContaining({ status: 'unknown' }),
    );
    expect(markUnknownSpy).toHaveBeenCalledWith(
      queuedJob.jobId,
      queuedJob.printerId,
      'AGENT_ACK_TIMEOUT',
      'Agent acknowledgement timeout',
    );
  });

  it('dispatches a complete Letter PDF without sending structured order data', async () => {
    const dispatchToPrinter = jest.fn().mockResolvedValue({
      accepted: true,
      jobId: 'job-1',
    });
    const gateway = {
      isPrinterConnected: jest.fn().mockReturnValue(true),
      supportsThermalEscpos: jest.fn().mockReturnValue(false),
      supportsThermalPdf: jest.fn().mockReturnValue(false),
      dispatchToPrinter,
    } as unknown as PrintGateway;
    const systemJob: PrintJobResult = {
      ...queuedJob,
      printerId: 'default-printer',
      printerProfile: 'system_pdf',
    };
    const jobs = createPrintJobsMock(systemJob);
    jest.spyOn(jobs, 'create').mockResolvedValue(systemJob);
    jest.spyOn(jobs, 'toDispatchResult').mockReturnValue(systemJob);
    const service = new PrintingService(
      new ThermalTicketFormatter(),
      gateway,
      jobs,
      new ConfigService({
        DEFAULT_PRINTER_ID: 'default-printer',
        PRINT_PROFILE: 'thermal_escpos',
        PUBLIC_TRACKING_BASE_URL: 'https://st.example.com',
      }),
      businessService,
    );

    const result = await service.generateAndDispatch(
      {
        ...thermalInput,
        customerName: 'Cliente Ejemplo',
        diagnosis: 'Fuente de poder defectuosa',
        createdAt: '2026-08-02T09:39:43.000Z',
        estimatedDelivery: '2026-08-15',
        laborCost: 20000,
        partsCost: 15000,
        totalCost: 35000,
        finalServiceAmount: 40000,
        items: [
          { productName: 'Fuente de poder', quantity: 1, unitPrice: 15000 },
        ],
      },
      'system_pdf',
    );

    expect(result).toEqual(
      expect.objectContaining({
        printerId: 'default-printer',
        printerProfile: 'system_pdf',
      }),
    );
    expect(dispatchToPrinter).toHaveBeenCalledTimes(1);
    const [printerId, document] = dispatchToPrinter.mock.calls[0] as [
      string,
      PrintTicketResult,
    ];
    expect(printerId).toBe('default-printer');
    if (document.printerProfile !== 'system_pdf')
      throw new Error('Expected a PDF print job');
    expect(document.paperSize).toBe('LETTER');
    expect(document.mimeType).toBe('application/pdf');
    expect(document).not.toHaveProperty('summary');
    expect(document).not.toHaveProperty('content');
    expect(document.pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    const pdf = document.pdf.toString('latin1');
    expect(pdf).toContain('/MediaBox [0 0 612 792]');
    expect(pdf).toContain('/Subtype /Image');
    expect(pdf).toContain('https://st.example.com/tracking/signed-token');
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);

    const lines = Array.from(
      pdf.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g),
      ([, stream]) => {
        let content: string;
        try {
          content = inflateSync(Buffer.from(stream, 'latin1')).toString(
            'latin1',
          );
        } catch {
          return '';
        }
        return Array.from(content.matchAll(/\[(.*?)\] TJ/g), ([, tokens]) =>
          Array.from(tokens.matchAll(/<([a-f0-9]+)>/gi), ([, hex]) =>
            Buffer.from(hex, 'hex').toString('latin1'),
          ).join(''),
        ).join('\n');
      },
    ).join('\n');
    expect(lines).toContain('Valor final del servicio');
    expect(lines).toContain('40.000');
    expect(lines).toContain('Taller Central');
    expect(lines).toContain('Tel: +56 9 1234 5678');
    expect(lines).toContain('Cliente Ejemplo');
    expect(lines).toContain('Fuente de poder defectuosa');
  });
});

it.each([
  [undefined, 'Por definir'],
  [0, '$0'],
  [40000, '$40.000'],
] as const)(
  'prints the agreed thermal amount %p',
  (finalServiceAmount, expected) => {
    const text = new ThermalTicketFormatter().format({
      ...thermalInput,
      totalCost: 45000,
      finalServiceAmount,
    });
    expect(text.find((line) => line.text.startsWith('VALOR '))?.text).toContain(
      expected,
    );
  },
);

it('prints a compact completed repair with line totals and the agreed price', () => {
  const lines = new ThermalTicketFormatter().format({
    ...thermalInput,
    createdAt: '2026-12-31T02:38:00Z',
    estimatedDelivery: '2026-12-31',
    deliveredAt: '2027-01-02T15:00:00Z',
    status: 'delivered',
    serialNumber: 'ABC123',
    technicianName: 'Alex',
    diagnosis: 'Pantalla rota',
    workDone: 'Reemplazo',
    items: [{ productName: 'Protector', quantity: 2, unitPrice: 15000 }],
    laborCost: 15000,
    partsCost: 30000,
    totalCost: 45000,
    finalServiceAmount: 40000,
  });
  const ticket = lines.map((line) => line.text).join('\n');
  expect(ticket).toMatch(/Ingreso +30-12-2026 23:38/);
  expect(ticket).toMatch(/Entregado +02-01-2027/);
  expect(ticket).not.toContain('Entrega estimada');
  expect(ticket).toContain('Serie/IMEI: ABC123');
  expect(ticket).toMatch(/2 x Protector +\$30\.000/);
  expect(ticket).toMatch(/Subtotal +\$45\.000/);
  expect(lines.find((line) => line.style === 'total')?.text).toMatch(
    /VALOR FINAL +\$40\.000/,
  );
});

it('wraps long fields without losing the price or shifting the estimated day', () => {
  const lines = new ThermalTicketFormatter().format({
    ...thermalInput,
    estimatedDelivery: '2027-01-01',
    customerName: 'A'.repeat(90),
    items: [{ productName: 'X'.repeat(36), quantity: 1, unitPrice: 1200 }],
  });
  expect(lines.every((line) => line.text.length <= 40)).toBe(true);
  expect(lines.some((line) => line.text.trim() === '$1.200')).toBe(true);
  expect(lines.some((line) => line.text.endsWith('01-01-2027'))).toBe(true);
});
