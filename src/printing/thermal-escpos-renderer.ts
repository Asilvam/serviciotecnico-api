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

function qrStoreCommand(value: string): Buffer {
  const data = Buffer.from(value, 'utf8');
  const commandLength = data.length + 3;
  if (commandLength > 0xffff) {
    throw new Error('La URL de seguimiento es demasiado larga para el ticket.');
  }
  return Buffer.concat([
    Buffer.from([
      0x1d,
      0x28,
      0x6b,
      commandLength & 0xff,
      (commandLength >> 8) & 0xff,
      0x31,
      0x50,
      0x30,
    ]),
    data,
  ]);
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
    Buffer.from('Consulta estado:\n', 'ascii'),
    Buffer.from([0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]),
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x06]),
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31]),
    qrStoreCommand(tracking.url),
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30]),
    Buffer.from(`\nEstado actual: ${status}\n\n\n`, 'ascii'),
    Buffer.from([0x1b, 0x61, 0x00]),
    // Advance the last printed line to the cutter before cutting. Immediate
    // cutting can leave the ticket footer attached to the next receipt.
    Buffer.from([0x1d, 0x56, 0x41, 0x00]),
  ]);
}
