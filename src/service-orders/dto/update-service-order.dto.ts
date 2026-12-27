import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsInt,
  Min,
  Max,
  IsDateString,
  IsMongoId,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ServiceOrderStatus,
  ServiceOrderPriority,
} from '../service-order.entity';
import { ServiceOrderItemDto } from './create-service-order.dto';

export class UpdateServiceOrderDto {
  @ApiPropertyOptional({
    type: Number,
    example: 40000,
    nullable: true,
    minimum: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  finalServiceAmount?: number | null;

  @ApiPropertyOptional({ example: '67d0f4a5f99f719467f91a22' })
  @IsOptional()
  @IsMongoId()
  customerId?: string;

  @ApiPropertyOptional({ example: '67d0f4a5f99f719467f91a33' })
  @IsOptional()
  @IsMongoId()
  technicianId?: string | null;

  @ApiPropertyOptional({ example: 'Notebook' })
  @IsOptional()
  @IsString()
  deviceType?: string;

  @ApiPropertyOptional({ example: 'Apple' })
  @IsOptional()
  @IsString()
  deviceBrand?: string;

  @ApiPropertyOptional({ example: 'MacBook Pro 14' })
  @IsOptional()
  @IsString()
  deviceModel?: string | null;

  @ApiPropertyOptional({ description: 'Referencia opcional al catálogo local' })
  @IsOptional()
  @IsMongoId()
  deviceBrandId?: string | null;

  @ApiPropertyOptional({ description: 'Modelo de la marca seleccionada' })
  @IsOptional()
  @IsMongoId()
  deviceModelId?: string | null;

  @ApiPropertyOptional({ example: 'C02EXAMPLE' })
  @IsOptional()
  @IsString()
  serialNumber?: string | null;

  @ApiPropertyOptional({ example: 'No enciende' })
  @IsOptional()
  @IsString()
  problemDescription?: string;

  @ApiPropertyOptional({ example: 'Se diagnosticó falla en placa base' })
  @IsOptional()
  @IsString()
  diagnosis?: string | null;

  @ApiPropertyOptional({ example: 'Se reemplazó placa base' })
  @IsOptional()
  @IsString()
  workDone?: string | null;

  @ApiPropertyOptional({ enum: ServiceOrderStatus })
  @IsOptional()
  @IsEnum(ServiceOrderStatus)
  status?: ServiceOrderStatus;

  @ApiPropertyOptional({ enum: ServiceOrderPriority })
  @IsOptional()
  @IsEnum(ServiceOrderPriority)
  priority?: ServiceOrderPriority;

  @ApiPropertyOptional({ example: 15000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  laborCost?: number;

  @ApiPropertyOptional({ example: '2025-01-15T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  estimatedDelivery?: string | null;

  @ApiPropertyOptional({ type: [ServiceOrderItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceOrderItemDto)
  items?: ServiceOrderItemDto[];
}
