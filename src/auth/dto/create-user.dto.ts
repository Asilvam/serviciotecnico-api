import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsMongoId,
  IsString,
  MinLength,
} from 'class-validator';
import { UserRole } from '../user.entity';

export class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsMongoId()
  technicianId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
