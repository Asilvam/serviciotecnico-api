import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { UserRole } from '../auth/user.entity';
import { AuditService } from './audit.service';
import type { AuditLog } from './audit-log.entity';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.ADMIN) // Sólo administradores pueden ver logs de auditoría
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  findAll(
    @Query('entity') entity: string | undefined,
    @Query('action') action: string | undefined,
    @Query('entityId') entityId: string | undefined,
    @Query('userId') userId: string | undefined,
    @Query('limit') limit: string | undefined,
  ): Promise<AuditLog[]> {
    return this.auditService.findLogs({
      entity,
      action,
      entityId,
      userId,
      limit: limit ? Number(limit) : undefined,
    });
  }
}
