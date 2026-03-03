import { Module } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { AnalyticsWorker } from './analytics.worker';
import { GeoService } from './geo.service';
import { DeviceService } from './device.service';
import { StorageModule } from '../storage/storage.module';
import { QueueModule } from '../queue/queue.module';

@Module({
  imports: [StorageModule, QueueModule],
  providers: [AnalyticsService, AnalyticsWorker, GeoService, DeviceService],
  exports: [AnalyticsService, AnalyticsWorker],
})
export class AnalyticsModule {}
