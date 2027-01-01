import { IsEmail, IsString, IsOptional, IsEnum } from 'class-validator';
import { TechnicianSpecialty } from '../technician.entity';

export class CreateTechnicianDto {
  @IsString()
  name: string;

  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEnum(TechnicianSpecialty)
  specialty?: TechnicianSpecialty;
}
