import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, NextFunction, Request, Response, urlencoded } from 'express';

export function configureApp(app: INestApplication): void {
  const configService = app.get(ConfigService);
  const corsOrigin = configService.get<string>('CORS_ORIGIN', 'http://localhost:5173');

  const jsonParser = json({ limit: '6mb' });
  const urlencodedParser = urlencoded({ extended: true, limit: '6mb' });

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.body !== undefined || req.readableEnded || !req.readable) {
      return next();
    }
    return jsonParser(req, res, next);
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.body !== undefined || req.readableEnded || !req.readable) {
      return next();
    }
    return urlencodedParser(req, res, next);
  });

  app.setGlobalPrefix('api');

  app.enableCors({
    origin: corsOrigin.split(',').map((origin) => origin.trim()),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerEnabled =
    process.env.NODE_ENV !== 'production' ||
    configService.get<string>('SWAGGER_ENABLED') === 'true';

  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Gestion API')
      .setDescription(
        'API de gestion des entrées/sorties de trésorerie, rapports PDF et import JSON.',
      )
      .setVersion('0.1.0')
      .addCookieAuth('access_token')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }
}
