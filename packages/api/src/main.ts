import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get(ConfigService);
  const isProduction = config.get<string>('NODE_ENV') === 'production';

  app.useLogger(['log', 'error', 'warn', 'debug']);
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  app.getHttpAdapter().getInstance().set('trust proxy', config.get<string>('TRUST_PROXY') === 'true' ? 1 : false);

  app.enableCors({
    origin: (config.get('CORS_ORIGIN') || 'http://localhost:7100,http://localhost:5163').split(','),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // Production APIs emit strict security headers and do not host Swagger UI.
  app.use(helmet(isProduction ? {} : { contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }));

  if (!isProduction) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('CEWERS API')
      .setDescription('Conflict Early Warning & Early Response System — Benue South')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = config.get<number>('API_PORT', 4000);
  await app.listen(port, '0.0.0.0');
  Logger.log(`CEWERS API listening on port ${port} (${isProduction ? 'production' : 'development'})`, 'Bootstrap');
}

bootstrap();
