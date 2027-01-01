import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { applyApiPrefix } from './config/api-prefix';
import { AppModule } from './app.module';

function buildCorsOrigins(configService: ConfigService): string[] {
  return configService
    .getOrThrow<string>('CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  const prefix = configService.get<string>('API_PREFIX');

  applyApiPrefix(app, prefix);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.enableCors({
    origin: buildCorsOrigins(configService),
    credentials: true,
  });

  await app.listen(configService.getOrThrow<number>('PORT'), '0.0.0.0');
}
void bootstrap();
