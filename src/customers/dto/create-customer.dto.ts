import { formatCustomerName } from '../../common/customer-name.util';
import { IsEmail, IsString, IsOptional, IsNotEmpty } from 'class-validator';
import { Transform } from 'class-transformer';
import {
  IsChileanRut,
  normalizeChileanRut,
} from '../../common/chilean-rut.util';

export class CreateCustomerDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? formatCustomerName(value) : value,
  )
  @IsString()
  @IsNotEmpty()
  name: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsEmail()
  email?: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.trim()
        ? normalizeChileanRut(value)
        : undefined
      : value,
  )
  @IsOptional()
  @IsChileanRut()
  rut?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  address?: string;
}
