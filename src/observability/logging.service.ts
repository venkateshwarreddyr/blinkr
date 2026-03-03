import { Injectable, LoggerService } from '@nestjs/common';
import pino from 'pino';
import { trace, context } from '@opentelemetry/api';

@Injectable()
export class LoggingService implements LoggerService {
  private readonly logger: pino.Logger;

  constructor() {
    this.logger = pino({
      level: process.env.LOG_LEVEL || 'info',
      transport:
        process.env.ENVIRONMENT === 'development'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
      mixin: () => {
        const span = trace.getSpan(context.active());
        if (span) {
          const ctx = span.spanContext();
          return { trace_id: ctx.traceId, span_id: ctx.spanId };
        }
        return {};
      },
    });
  }

  log(message: string, ...optionalParams: unknown[]) {
    this.logger.info({ context: optionalParams[0] }, message);
  }

  error(message: string, ...optionalParams: unknown[]) {
    this.logger.error({ stack: optionalParams[0], context: optionalParams[1] }, message);
  }

  warn(message: string, ...optionalParams: unknown[]) {
    this.logger.warn({ context: optionalParams[0] }, message);
  }

  debug(message: string, ...optionalParams: unknown[]) {
    this.logger.debug({ context: optionalParams[0] }, message);
  }

  verbose(message: string, ...optionalParams: unknown[]) {
    this.logger.trace({ context: optionalParams[0] }, message);
  }
}
