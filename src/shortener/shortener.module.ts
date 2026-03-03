import { Module } from '@nestjs/common';
import { ShortenerService } from './shortener.service';
import { ShortenerController } from './shortener.controller';
import { Base62Service } from './base62.service';
import { StorageModule } from '../storage/storage.module';
import { CacheModule } from '../cache/cache.module';
import { AnalyticsModule } from '../analytics/analytics.module';

@Module({
  imports: [StorageModule, CacheModule, AnalyticsModule],
  controllers: [ShortenerController],
  providers: [ShortenerService, Base62Service],
  exports: [ShortenerService],
})
export class ShortenerModule {}
