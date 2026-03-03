import { Module } from '@nestjs/common';
import { RedisService } from './redis.service';
import { CacheService } from './cache.service';

@Module({
  providers: [RedisService, CacheService],
  exports: [CacheService, RedisService],
})
export class CacheModule {}
