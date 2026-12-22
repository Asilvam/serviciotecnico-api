import { ConfigService } from '@nestjs/config';
import type { Namespace, Socket } from 'socket.io';
import { PrintGateway } from './print.gateway';
import { PrintJobsService } from './print-jobs.service';
import type { PrintTicketResult } from './interfaces/print-ticket-result.interface';

function createSocket(
  id: string,
  printerId: string,
  token = 'secure-print-token',
  thermalEscpos = false,
) {
  const emit = jest.fn(
    (
      _event: string,
      payload: PrintTicketResult,
      callback: (
        error: Error | null,
        response: { accepted: boolean; jobId: string },
      ) => void,
    ) => {
      callback(null, { accepted: true, jobId: payload.jobId });
    },
  );
  const timeout = jest.fn().mockReturnValue({ emit });
  const disconnect = jest.fn();
  const socket = {
    id,
    handshake: {
      auth: {
        token,
        agentId: `agent-${id}`,
        printerId,
        thermalEscpos,
      },
    },
    timeout,
    disconnect,
  } as unknown as Socket;
  return { socket, emit, disconnect, timeout };
}

const ticket: PrintTicketResult = {
  type: 'service_order_ticket',
  jobId: 'job-1',
  printerId: 'reception-80mm',
  printerProfile: 'thermal_escpos',
  orderId: '67d0f4a5f99f719467f91a07',
  orderNumber: 'OT-0001',
  mimeType: 'text/plain',
  content: 'Ticket',
  width: 40,
  paperWidthMm: 80,
  generatedAt: new Date().toISOString(),
  tracking: {
    url: 'https://st.example.com/tracking/token',
    status: 'pending',
    statusLabelEs: 'PENDIENTE',
  },
  summary: {
    status: 'pending',
    statusLabelEs: 'PENDIENTE',
    priority: 'medium',
    priorityLabelEs: 'MEDIA',
    deviceType: 'Notebook',
    deviceBrand: 'Lenovo',
    problemDescription: 'No enciende',
    laborCost: 0,
    partsCost: 0,
    totalCost: 0,
    items: [],
  },
};

describe('PrintGateway', () => {
  function createGateway() {
    const sockets = new Map<string, Socket>();
    const gateway = new PrintGateway(
      new ConfigService({
        PRINT_TOKEN: 'secure-print-token',
        PRINT_ACK_TIMEOUT_MS: 100,
      }),
      {
        markPrinting: jest.fn().mockResolvedValue(undefined),
        markSentToPrinter: jest.fn().mockResolvedValue(undefined),
        markFailed: jest.fn().mockResolvedValue(undefined),
        markUnknown: jest.fn().mockResolvedValue(undefined),
        markActiveUnknownByPrinter: jest.fn().mockResolvedValue(undefined),
      } as unknown as PrintJobsService,
    );
    gateway.server = {
      sockets,
    } as unknown as Namespace;
    return { gateway, sockets };
  }

  it('dispatches only to the agent registered for the requested printer', async () => {
    const { gateway, sockets } = createGateway();
    const reception = createSocket('socket-1', 'reception-80mm');
    const workshop = createSocket('socket-2', 'workshop-80mm');
    sockets.set('socket-1', reception.socket);
    sockets.set('socket-2', workshop.socket);
    await gateway.handleConnection(reception.socket);
    await gateway.handleConnection(workshop.socket);

    await expect(
      gateway.dispatchToPrinter('reception-80mm', ticket),
    ).resolves.toEqual({ accepted: true, jobId: ticket.jobId });
    expect(reception.emit).toHaveBeenCalledTimes(1);
    expect(workshop.emit).not.toHaveBeenCalled();
  });

  it('dispatches thermal bytes only to agents that support ESC/POS payloads', async () => {
    const { gateway, sockets } = createGateway();
    const printerId = ticket.printerId;
    const legacy = createSocket('legacy', printerId);
    const updated = createSocket(
      'updated',
      printerId,
      'secure-print-token',
      true,
    );
    sockets.set(legacy.socket.id, legacy.socket);
    sockets.set(updated.socket.id, updated.socket);
    const escposTicket = {
      type: ticket.type,
      jobId: ticket.jobId,
      printerId,
      orderId: ticket.orderId,
      orderNumber: ticket.orderNumber,
      generatedAt: ticket.generatedAt,
      printerProfile: 'thermal_escpos',
      mimeType: 'application/vnd.escpos',
      bytes: Buffer.from([0x1b, 0x40]),
    } satisfies PrintTicketResult;

    await gateway.handleConnection(legacy.socket);
    expect(gateway.supportsThermalEscpos(printerId)).toBe(false);
    await expect(
      gateway.dispatchToPrinter(printerId, escposTicket),
    ).rejects.toThrow('no admite el ticket térmico');
    expect(legacy.emit).not.toHaveBeenCalled();

    await gateway.handleConnection(updated.socket);
    expect(gateway.supportsThermalEscpos(printerId)).toBe(true);
    await expect(
      gateway.dispatchToPrinter(printerId, escposTicket),
    ).resolves.toEqual({
      accepted: true,
      jobId: ticket.jobId,
    });
    expect(updated.emit).toHaveBeenCalledWith(
      'print_ticket',
      escposTicket,
      expect.any(Function),
    );
  });

  it('replaces the previous agent for the same printer', async () => {
    const { gateway, sockets } = createGateway();
    const previous = createSocket('socket-1', 'reception-80mm');
    const current = createSocket('socket-2', 'reception-80mm');
    sockets.set('socket-1', previous.socket);
    sockets.set('socket-2', current.socket);
    await gateway.handleConnection(previous.socket);
    await gateway.handleConnection(current.socket);
    await gateway.handleDisconnect(previous.socket);

    expect(previous.disconnect).toHaveBeenCalledWith(true);
    expect(gateway.isPrinterConnected('reception-80mm')).toBe(true);
  });

  it('asks the active agent for a fresh status on every separate read', async () => {
    const { gateway, sockets } = createGateway();
    const printerId = 'reception-80mm';
    const agent = createSocket('socket-1', printerId);
    const emitWithAck = jest
      .fn()
      .mockResolvedValueOnce('online')
      .mockResolvedValueOnce('offline')
      .mockRejectedValueOnce(new Error('Timeout'));
    agent.timeout.mockReturnValue({ emitWithAck });

    await expect(gateway.getPrinterStatus(printerId)).resolves.toEqual({
      agentConnected: false,
      status: 'unknown',
      validForMs: 45_000,
    });
    sockets.set(agent.socket.id, agent.socket);
    await gateway.handleConnection(agent.socket);

    await expect(gateway.getPrinterStatus(printerId)).resolves.toEqual({
      agentConnected: true,
      status: 'online',
      validForMs: 45_000,
    });
    await expect(gateway.getPrinterStatus(printerId)).resolves.toEqual({
      agentConnected: true,
      status: 'offline',
      validForMs: 45_000,
    });
    await expect(gateway.getPrinterStatus(printerId)).resolves.toEqual({
      agentConnected: true,
      status: 'unknown',
      validForMs: 45_000,
    });
    expect(emitWithAck).toHaveBeenCalledTimes(3);
    expect(emitWithAck).toHaveBeenCalledWith('check_printer_status');
  });

  it('discards a positive status response received after the agent was replaced', async () => {
    const { gateway, sockets } = createGateway();
    const printerId = 'reception-80mm';
    const previousAgent = createSocket('socket-1', printerId);
    const previous = previousAgent.socket;
    const current = createSocket('socket-2', printerId).socket;
    let reply: ((status: string) => void) | undefined;
    const emitWithAck = jest.fn(
      () =>
        new Promise<string>((resolve) => {
          reply = resolve;
        }),
    );
    previousAgent.timeout.mockReturnValue({ emitWithAck });
    sockets.set(previous.id, previous);
    sockets.set(current.id, current);
    await gateway.handleConnection(previous);

    const result = gateway.getPrinterStatus(printerId);
    const concurrentResult = gateway.getPrinterStatus(printerId);
    await gateway.handleConnection(current);
    reply?.('online');

    await expect(result).resolves.toEqual({
      agentConnected: true,
      status: 'unknown',
      validForMs: 45_000,
    });
    await expect(concurrentResult).resolves.toEqual({
      agentConnected: true,
      status: 'unknown',
      validForMs: 45_000,
    });
    expect(emitWithAck).toHaveBeenCalledTimes(1);
  });

  it('rejects agents with an invalid token', async () => {
    const { gateway, sockets } = createGateway();
    const unauthorized = createSocket(
      'socket-1',
      'reception-80mm',
      'wrong-token',
    );
    sockets.set('socket-1', unauthorized.socket);

    await gateway.handleConnection(unauthorized.socket);

    expect(unauthorized.disconnect).toHaveBeenCalledWith(true);
    expect(gateway.isPrinterConnected('reception-80mm')).toBe(false);
  });
});
