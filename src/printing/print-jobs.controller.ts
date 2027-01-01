import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PrintJobsService } from './print-jobs.service';
import type { PrintJobResult } from './interfaces/print-ticket-result.interface';

@UseGuards(AuthGuard('jwt'))
@Controller('print-jobs')
export class PrintJobsController {
  constructor(private readonly printJobsService: PrintJobsService) {}

  @Get(':jobId')
  findOne(@Param('jobId') jobId: string): Promise<PrintJobResult> {
    return this.printJobsService.findOne(jobId);
  }
}
