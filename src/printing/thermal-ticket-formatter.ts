import { Injectable } from '@nestjs/common';
import { STATUS_LABELS } from './print-labels';

export interface ThermalTicketInput {
  business?: { name: string; phone: string };
  orderId: string;
  orderNumber: string;
  trackingToken: string;
  createdAt?: Date | string;
  status: string;
  priority: string;
  customerId: string;
  customerName?: string;
  technicianId?: string;
  technicianName?: string;
  deviceType: string;
  deviceBrand: string;
  deviceModel?: string;
  serialNumber?: string;
  problemDescription: string;
  diagnosis?: string;
  workDone?: string;
  laborCost?: number;
  partsCost?: number;
  totalCost?: number;
  finalServiceAmount?: number | null;
  estimatedDelivery?: Date | string;
  deliveredAt?: Date | string;
  items: Array<{
    productName: string;
    quantity: number;
    unitPrice: number;
  }>;
}

export interface ThermalLine {
  text: string;
  style?: 'bold' | 'title' | 'total';
  centered?: boolean;
}

@Injectable()
export class ThermalTicketFormatter {
  private readonly width = 40;
  private readonly paperWidthMm = 80;

  format(input: ThermalTicketInput): ThermalLine[] {
    const lines: ThermalLine[] = [];
    const add = (
      text: string,
      style?: ThermalLine['style'],
      centered = false,
    ) => {
      for (const part of this.wrap(text))
        lines.push({ text: part, style, centered });
    };
    const separator = (char = '-') => add(char.repeat(this.width));
    const row = (
      label: string,
      value: string,
      style?: ThermalLine['style'],
    ) => {
      const left = this.wrap(label);
      const last = left.pop() ?? '';
      for (const part of left) add(part);
      const gap = this.width - last.length - value.length;
      if (gap < 1) add(last);
      lines.push({
        text:
          gap < 1 ? value.padStart(this.width) : last + ' '.repeat(gap) + value,
        style,
      });
    };
    const names =
      input.business?.name.split(/\r?\n/).filter((line) => line.trim()) ?? [];
    add(names[0] ?? 'SERVICIO TECNICO', 'title', true);
    for (const line of names.slice(1)) add(line, undefined, true);
    if (input.business?.phone)
      add(`Tel: ${input.business.phone}`, undefined, true);
    separator('=');
    add('ORDEN DE SERVICIO', 'bold', true);
    add(input.orderNumber, 'title', true);
    separator('=');
    if (input.createdAt) row('Ingreso', this.formatDate(input.createdAt));
    row('Estado', STATUS_LABELS[input.status] ?? input.status);
    if (input.deliveredAt) row('Entregado', this.formatDate(input.deliveredAt));
    else if (input.estimatedDelivery)
      row('Entrega estimada', this.formatDate(input.estimatedDelivery, true));

    separator();
    add(`Cliente: ${input.customerName?.trim() || 'Cliente no disponible'}`);
    if (input.technicianName?.trim()) add(`Tecnico: ${input.technicianName}`);
    separator();
    add(
      [input.deviceBrand, input.deviceModel].filter(Boolean).join(' '),
      'bold',
    );
    add(input.deviceType);
    if (input.serialNumber?.trim()) add(`Serie/IMEI: ${input.serialNumber}`);

    for (const [label, value] of [
      ['FALLA REPORTADA', input.problemDescription],
      ['DIAGNOSTICO', input.diagnosis],
      ['TRABAJO REALIZADO', input.workDone],
    ] as const) {
      if (!value?.trim()) continue;
      separator();
      add(label, 'bold');
      add(value);
    }

    const labor = input.laborCost ?? 0;
    const parts = input.partsCost ?? 0;
    const subtotal = input.totalCost ?? labor + parts;
    if (input.items.length || labor || parts || subtotal) {
      separator();
      if (input.items.length) {
        add('REPUESTOS Y SERVICIOS', 'bold');
        for (const item of input.items) {
          row(
            `${item.quantity} x ${item.productName}`,
            this.currency(item.quantity * item.unitPrice),
          );
        }
      } else if (parts) {
        row('Repuestos y servicios', this.currency(parts));
      }
      if (labor) row('Mano de obra', this.currency(labor));
      if (subtotal) row('Subtotal', this.currency(subtotal));
    }

    separator('=');
    const amount = input.finalServiceAmount;
    if (amount == null) row('VALOR DEL SERVICIO', 'Por definir', 'bold');
    else row('VALOR FINAL', this.currency(amount), 'total');
    separator('=');
    add('Gracias por su preferencia', undefined, true);
    return lines;
  }

  getWidth(): number {
    return this.width;
  }

  getPaperWidthMm(): number {
    return this.paperWidthMm;
  }

  private wrap(text: string): string[] {
    const result: string[] = [];
    let current = '';
    for (let word of text.trim().split(/\s+/)) {
      if (current && current.length + 1 + word.length > this.width) {
        result.push(current);
        current = '';
      }
      while (word.length > this.width) {
        result.push(word.slice(0, this.width));
        word = word.slice(this.width);
      }
      current = current ? `${current} ${word}` : word;
    }
    if (current) result.push(current);
    return result;
  }

  private formatDate(date: Date | string, calendarOnly = false): string {
    return new Date(date)
      .toLocaleString('es-CL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        ...(!calendarOnly && {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }),
        timeZone: calendarOnly ? 'UTC' : 'America/Santiago',
      })
      .replace(',', '');
  }

  private currency(value: number): string {
    return '$' + Math.round(value).toLocaleString('es-CL');
  }
}
