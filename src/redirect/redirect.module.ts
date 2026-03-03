import { Module } from '@nestjs/common';
import { RedirectController } from './redirect.controller';
import { ShortenerModule } from '../shortener/shortener.module';
import { AnalyticsModule } from '../analytics/analytics.module';

@Module({
  imports: [ShortenerModule, AnalyticsModule],
  controllers: [RedirectController],
})
export class RedirectModule {}
