import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/config.module';
import { ObservabilityModule } from './observability/observability.module';
import { StorageModule } from './storage/storage.module';
import { QueueModule } from './queue/queue.module';
import { CacheModule } from './cache/cache.module';
import { ShortenerModule } from './shortener/shortener.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { RedirectModule } from './redirect/redirect.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    AppConfigModule,
    ObservabilityModule,
    StorageModule,
    QueueModule,
    CacheModule,
    ShortenerModule,
    AnalyticsModule,
    RedirectModule,
    HealthModule,
  ],
})
export class AppModule {}
