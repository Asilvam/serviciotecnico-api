import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { PrintGateway } from './print.gateway';

@Controller('printing')
@UseGuards(AuthGuard('jwt'))
export class PrinterStatusController {
  constructor(
    private readonly gateway: PrintGateway,
    private readonly config: ConfigService,
  ) {}

  @Get('status')
  @Header('Cache-Control', 'no-store')
  getStatus() {
    const printerId = this.config.get<string>(
      'DEFAULT_PRINTER_ID',
      'default-printer',
    );
    return this.gateway.getPrinterStatus(printerId);
  }
}
