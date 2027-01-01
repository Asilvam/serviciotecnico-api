import { IsIn, IsOptional } from 'class-validator';
import type { PrinterProfile } from '../interfaces/print-ticket-result.interface';

const PRINTER_PROFILES: PrinterProfile[] = ['thermal_escpos', 'system_pdf'];

export class PrintServiceOrderDto {
  @IsOptional()
  @IsIn(PRINTER_PROFILES)
  printerProfile?: PrinterProfile;
}
