import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  configureApp(app);

  const configService = app.get(ConfigService);
  const port = Number(configService.get<string>('PORT', '3000'));

  await app.listen(port);
  Logger.log(`Gestion API listening on http://localhost:${port}/api`, 'Bootstrap');
  Logger.log(`Swagger docs available at http://localhost:${port}/api/docs`, 'Bootstrap');
}

void bootstrap();
