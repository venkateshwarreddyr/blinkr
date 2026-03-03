import { Global, Module } from '@nestjs/common';
import { LoggingService } from './logging.service';
import { MetricsService } from './metrics.service';

@Global()
@Module({
  providers: [LoggingService, MetricsService],
  exports: [LoggingService, MetricsService],
})
export class ObservabilityModule {}
