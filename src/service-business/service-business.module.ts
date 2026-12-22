import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Transform } from 'class-transformer';
import { IsString, Length, Matches, MaxLength } from 'class-validator';
import { ObjectId } from 'mongodb';
import { Column, Entity, MongoRepository, ObjectIdColumn } from 'typeorm';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../auth/user.entity';

export type ServiceBusinessDetails = { name: string; phone: string };

@Entity('service_business')
class ServiceBusiness implements ServiceBusinessDetails {
  @ObjectIdColumn()
  _id: ObjectId;

  @Column()
  name: string;

  @Column()
  phone: string;
}

function trimText({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() : value;
}

class UpdateServiceBusinessDto implements ServiceBusinessDetails {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .trim()
          .split(/\r\n|\n/u)
          .map((line) => line.trim())
          .join('\n')
      : value,
  )
  @IsString()
  @Length(1, 100)
  @Matches(
    /^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+(?:\n[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+){0,2}$/u,
    {
      message:
        'El nombre comercial admite hasta tres líneas sin líneas vacías.',
    },
  )
  name: string;

  @Transform(trimText)
  @IsString()
  @MaxLength(32)
  @Matches(/^(?:\+?(?=[\d ().-]{1,32}$)(?=.*\d)[\d ().-]+)?$/)
  phone: string;
}

const settingsId = new ObjectId('000000000000000000000001');

@Injectable()
export class ServiceBusinessService {
  constructor(
    @InjectRepository(ServiceBusiness)
    private readonly repository: MongoRepository<ServiceBusiness>,
  ) {}

  async getDetails(): Promise<ServiceBusinessDetails> {
    const settings = await this.repository.findOneBy({ _id: settingsId });
    return {
      name: settings?.name ?? 'Servicio Técnico',
      phone: settings?.phone ?? '',
    };
  }

  async save({
    name,
    phone,
  }: ServiceBusinessDetails): Promise<ServiceBusinessDetails> {
    await this.repository.updateOne(
      { _id: settingsId },
      { $set: { name, phone } },
      { upsert: true },
    );
    return { name, phone };
  }
}

@Controller('service-business')
class ServiceBusinessController {
  constructor(private readonly service: ServiceBusinessService) {}

  @Get('name')
  async getName() {
    const { name } = await this.service.getDetails();
    return { name };
  }

  @Get()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  getDetails() {
    return this.service.getDetails();
  }

  @Patch()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  save(@Body() details: UpdateServiceBusinessDto) {
    return this.service.save(details);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([ServiceBusiness])],
  controllers: [ServiceBusinessController],
  providers: [ServiceBusinessService],
  exports: [ServiceBusinessService],
})
export class ServiceBusinessModule {}
