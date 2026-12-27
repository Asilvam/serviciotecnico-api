import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ServiceOrderStatus } from '../service-order.entity';

export class ListServiceOrdersDto {
  @IsIn(['work', 'history'])
  view: 'work' | 'history' = 'work';

  @IsOptional()
  @Matches(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/)
  month?: string;

  @IsOptional()
  @IsEnum(ServiceOrderStatus)
  status?: ServiceOrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class PageServiceOrdersDto extends ListServiceOrdersDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page = 1;
}
