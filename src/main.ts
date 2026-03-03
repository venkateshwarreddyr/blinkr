import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { AppConfigService } from './config/config.service';
import { LoggingService } from './observability/logging.service';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { RequestLoggingInterceptor } from './common/interceptors/request-logging.interceptor';
import { AnalyticsWorker } from './analytics/analytics.worker';
import { initTracing, shutdownTracing } from './observability/tracing.service';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  initTracing({
    serviceName: process.env.SERVICE_NAME || 'url-shortener',
    serviceVersion: process.env.SERVICE_VERSION || '1.0.0',
    environment: process.env.ENVIRONMENT || 'development',
    otlpEndpoint: process.env.OTLP_ENDPOINT || 'http://localhost:4318',
  });

  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(LoggingService));
  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new RequestLoggingInterceptor());

  const config = app.get(AppConfigService);

  if (config.appMode === 'worker') {
    logger.log('Starting in worker mode (SQS analytics consumer only)');
    const worker = app.get(AnalyticsWorker);
    await worker.start();
  } else if (config.appMode === 'all') {
    logger.log('Starting in all mode (API + analytics worker)');
    const worker = app.get(AnalyticsWorker);
    void worker.start();
    await app.listen(config.port, config.host);
    logger.log(`URL Shortener listening on ${config.host}:${config.port}`);
  } else {
    await app.listen(config.port, config.host);
    logger.log(`URL Shortener API listening on ${config.host}:${config.port}`);
  }

  const shutdown = async () => {
    logger.log('Graceful shutdown initiated...');
    await shutdownTracing();
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap();
