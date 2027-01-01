import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsPositive,
  IsDateString,
  IsArray,
  ValidateNested,
  Min,
  IsMongoId,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ServiceOrderPriority } from '../service-order.entity';

export class ServiceOrderItemDto {
  @IsMongoId()
  productId: string;

  @IsString()
  productName: string;

  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  unitPrice: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  quantity?: number;
}

export class CreateServiceOrderDto {
  @IsMongoId()
  customerId: string;

  @IsOptional()
  @IsMongoId()
  technicianId?: string;

  @IsString()
  deviceType: string;

  @IsString()
  deviceBrand: string;

  @IsOptional()
  @IsString()
  deviceModel?: string;

  @IsOptional()
  @IsMongoId()
  deviceBrandId?: string | null;

  @IsOptional()
  @IsMongoId()
  deviceModelId?: string | null;

  @IsOptional()
  @IsString()
  serialNumber?: string;

  @IsString()
  problemDescription: string;

  @IsOptional()
  @IsEnum(ServiceOrderPriority)
  priority?: ServiceOrderPriority;

  @IsOptional()
  @IsDateString()
  estimatedDelivery?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceOrderItemDto)
  items?: ServiceOrderItemDto[];
}
