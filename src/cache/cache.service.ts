import { Injectable, Logger } from '@nestjs/common';
import { LruCache } from './lru-cache';
import { RedisService } from './redis.service';
import { AppConfigService } from '../config/config.service';
import { MetricsService } from '../observability/metrics.service';
import { UrlRecord } from '../storage/schemas/url-record.interface';

@Injectable()
export class CacheService {
  private readonly l1: LruCache<UrlRecord>;
  private readonly logger = new Logger(CacheService.name);

  constructor(
    private readonly redis: RedisService,
    private readonly config: AppConfigService,
    private readonly metrics: MetricsService,
  ) {
    this.l1 = new LruCache<UrlRecord>(config.l1CacheMaxSize, config.l1CacheTtlSeconds * 1000);
  }

  async getOrFetch(
    key: string,
    loader: () => Promise<UrlRecord | null>,
  ): Promise<UrlRecord | null> {
    // L1: in-process Map (~microseconds)
    const l1Hit = this.l1.get(key);
    if (l1Hit) {
      this.metrics.emitCacheHit('L1');
      return l1Hit;
    }

    // L2: Redis via consistent hash (~0.3ms)
    const l2Raw = await this.redis.get(key);
    if (l2Raw) {
      this.metrics.emitCacheHit('L2');
      const record = JSON.parse(l2Raw) as UrlRecord;
      this.l1.set(key, record);
      return record;
    }

    // Full miss: DynamoDB (~3ms)
    this.metrics.emitCacheMiss();
    const record = await loader();
    if (record) {
      await this.populateBothLayers(key, record);
    }
    return record;
  }

  async set(key: string, record: UrlRecord): Promise<void> {
    await this.populateBothLayers(key, record);
  }

  async invalidate(key: string): Promise<void> {
    this.l1.delete(key);
    await this.redis.delete(key);
    this.logger.debug(`Cache invalidated: ${key}`);
  }

  private async populateBothLayers(key: string, record: UrlRecord): Promise<void> {
    this.l1.set(key, record);
    await this.redis.set(key, JSON.stringify(record));
  }
}
