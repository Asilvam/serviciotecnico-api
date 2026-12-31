import { Injectable } from '@nestjs/common';
import { STATUS_LABELS, PRIORITY_LABELS } from './print-labels';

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

@Injectable()
export class ThermalTicketFormatter {
  private readonly width = 40;
  private readonly paperWidthMm = 80;

  format(input: ThermalTicketInput): string {
    const lines: string[] = [];

    const businessName = input.business?.name ?? 'SERVICIO TECNICO';
    for (const nameLine of businessName.split(/\r?\n/)) {
      lines.push(...this.wrap(nameLine).map((line) => this.center(line)));
    }
    if (input.business?.phone) {
      lines.push(this.center(`Tel: ${input.business.phone}`));
    }
    lines.push(this.center('ORDEN DE SERVICIO'));
    lines.push(this.separator());
    lines.push(`Orden: ${input.orderNumber}`);
    lines.push(`ID: ${input.orderId}`);
    lines.push(`Fecha: ${this.formatDate(input.createdAt)}`);
    lines.push(`Estado: ${STATUS_LABELS[input.status] ?? input.status}`);
    lines.push(
      `Prioridad: ${PRIORITY_LABELS[input.priority] ?? input.priority}`,
    );
    lines.push(this.separator());

    lines.push('CLIENTE');
    lines.push(`- ${input.customerName ?? 'N/A'}`);

    lines.push('TECNICO');
    lines.push(`- ${input.technicianName ?? 'Sin asignar'}`);
    lines.push(this.separator());

    lines.push('EQUIPO');
    lines.push(`${input.deviceType} / ${input.deviceBrand}`);
    if (input.deviceModel) {
      lines.push(`Modelo: ${input.deviceModel}`);
    }
    if (input.serialNumber) {
      lines.push(`Serie: ${input.serialNumber}`);
    }
    lines.push(this.separator());

    lines.push('FALLA REPORTADA');
    lines.push(...this.wrap(input.problemDescription));

    if (input.diagnosis) {
      lines.push(this.separator());
      lines.push('DIAGNOSTICO');
      lines.push(...this.wrap(input.diagnosis));
    }

    if (input.workDone) {
      lines.push(this.separator());
      lines.push('TRABAJO REALIZADO');
      lines.push(...this.wrap(input.workDone));
    }

    lines.push(this.separator());
    lines.push('ITEMS');
    if (!input.items.length) {
      lines.push('Sin items');
    } else {
      for (const item of input.items) {
        lines.push(...this.wrap(`${item.quantity} x ${item.productName}`));
        lines.push(this.right(`$${this.currency(item.unitPrice)} c/u`));
      }
    }

    lines.push(this.separator());
    lines.push(
      this.row('Mano de obra', `$${this.currency(input.laborCost ?? 0)}`),
    );
    lines.push(this.row('Items', `$${this.currency(input.partsCost ?? 0)}`));
    lines.push(this.row('Subtotal', `$${this.currency(input.totalCost ?? 0)}`));
    const amount = input.finalServiceAmount;
    lines.push(
      this.row(
        'VALOR FINAL',
        amount == null ? 'Sin definir' : `$${this.currency(amount)}`,
      ),
    );

    if (input.estimatedDelivery) {
      lines.push(
        `Entrega estimada: ${this.formatCalendarDate(input.estimatedDelivery)}`,
      );
    }
    if (input.deliveredAt) {
      lines.push(`Entregado: ${this.formatDate(input.deliveredAt)}`);
    }

    lines.push(this.separator());
    lines.push(this.center('Gracias por su preferencia'));
    lines.push('\n\n');

    return lines.join('\n');
  }

  getWidth(): number {
    return this.width;
  }

  getPaperWidthMm(): number {
    return this.paperWidthMm;
  }

  private separator(char = '-'): string {
    return char.repeat(this.width);
  }

  private center(text: string): string {
    const value = this.trim(text);
    if (value.length >= this.width) {
      return value;
    }
    const left = Math.floor((this.width - value.length) / 2);
    return `${' '.repeat(left)}${value}`;
  }

  private right(text: string): string {
    const value = this.trim(text);
    if (value.length >= this.width) {
      return value;
    }
    return `${' '.repeat(this.width - value.length)}${value}`;
  }

  private row(left: string, right: string): string {
    const leftValue = this.trim(left);
    const rightValue = this.trim(right);
    if (leftValue.length + rightValue.length + 1 > this.width) {
      return `${leftValue}\n${this.right(rightValue)}`;
    }
    const spaces = this.width - leftValue.length - rightValue.length;
    return `${leftValue}${' '.repeat(spaces)}${rightValue}`;
  }

  private wrap(text: string): string[] {
    const value = this.trim(text);
    if (!value) {
      return [''];
    }

    const words = value.split(/\s+/);
    const result: string[] = [];
    let current = '';

    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length <= this.width) {
        current = next;
        continue;
      }
      if (current) {
        result.push(current);
      }
      current = word;
    }

    if (current) {
      result.push(current);
    }

    return result;
  }

  private trim(value?: string): string {
    return (value ?? '').replace(/\s+/g, ' ').trim();
  }

  private formatDate(date?: Date | string): string {
    if (!date) {
      return 'N/A';
    }
    return new Date(date).toLocaleString('es-CL', {
      dateStyle: 'short',
      timeStyle: 'short',
      hour12: false,
      timeZone: 'America/Santiago',
    });
  }

  private formatCalendarDate(date: Date | string): string {
    return new Date(date).toLocaleDateString('es-CL', {
      dateStyle: 'short',
      timeZone: 'UTC',
    });
  }

  private currency(value: number): string {
    return Math.round(value).toString();
  }
}
