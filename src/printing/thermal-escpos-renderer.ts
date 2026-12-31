import type { ThermalLine } from './thermal-ticket-formatter';

function asciiText(value: string): string {
  return value
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\t\n\r -~]/g, '?');
}

export function generateThermalEscpos(lines: ThermalLine[]): Buffer {
  const chunks = [Buffer.from([0x1b, 0x40])];
  for (const { text, style, centered } of lines) {
    const value = asciiText(text);
    // GS !: doble alto, y doble ancho solo si cabe en la linea.
    const size =
      style === 'title' && value.length <= 20
        ? 0x11
        : style === 'title' || style === 'total'
          ? 0x01
          : 0;
    chunks.push(
      Buffer.from([
        0x1b,
        0x61,
        centered ? 1 : 0,
        0x1b,
        0x45,
        style ? 1 : 0,
        0x1d,
        0x21,
        size,
      ]),
      Buffer.from(value + '\n', 'ascii'),
    );
  }
  // Avanzar hasta la cuchilla y restablecer la alineación.
  chunks.push(Buffer.from([0x1b, 0x61, 0, 0x0a, 0x0a, 0x1d, 0x56, 0x41, 0]));
  return Buffer.concat(chunks);
}
