import type { PrintTicketTrackingInfo } from './interfaces/print-ticket-result.interface';

function asciiText(value: string): string {
  return value
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\t\n\r -~]/g, '?');
}

export function generateThermalEscpos(
  content: string,
  tracking: PrintTicketTrackingInfo,
): Buffer {
  const text = asciiText(content).trimEnd();
  const status = asciiText(tracking.statusLabelEs);
  return Buffer.concat([
    Buffer.from([0x1b, 0x40]),
    Buffer.from([0x1b, 0x61, 0x00]),
    Buffer.from(`${text}\n\n`, 'ascii'),
    Buffer.from([0x1b, 0x61, 0x01]),
    Buffer.from(`Estado actual: ${status}\n\n\n`, 'ascii'),
    Buffer.from([0x1b, 0x61, 0x00]),
    // Advance the last printed line to the cutter before cutting. Immediate
    // cutting can leave the ticket footer attached to the next receipt.
    Buffer.from([0x1d, 0x56, 0x41, 0x00]),
  ]);
}
