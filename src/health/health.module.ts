import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { StorageModule } from '../storage/storage.module';
import { CacheModule } from '../cache/cache.module';

@Module({
  imports: [StorageModule, CacheModule],
  controllers: [HealthController],
})
export class HealthModule {}
