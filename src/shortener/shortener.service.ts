import { Injectable, Logger, ConflictException, NotFoundException } from '@nestjs/common';
import { Base62Service } from './base62.service';
import { DynamoDBService } from '../storage/dynamodb.service';
import { CacheService } from '../cache/cache.service';
import { AppConfigService } from '../config/config.service';
import { MetricsService } from '../observability/metrics.service';
import { Traced } from '../common/decorators/traced.decorator';
import { CreateUrlDto } from './dto/create-url.dto';
import { UrlRecord } from '../storage/schemas/url-record.interface';

@Injectable()
export class ShortenerService {
  private readonly logger = new Logger(ShortenerService.name);

  constructor(
    private readonly base62: Base62Service,
    private readonly storage: DynamoDBService,
    private readonly cache: CacheService,
    private readonly config: AppConfigService,
    private readonly metrics: MetricsService,
  ) {}

  @Traced('shortener.create')
  async createShortUrl(
    dto: CreateUrlDto,
    userId?: string,
  ): Promise<{ shortCode: string; shortUrl: string; record: UrlRecord }> {
    let shortCode: string;

    if (dto.customCode) {
      const existing = await this.storage.getUrl(dto.customCode);
      if (existing) {
        throw new ConflictException(`Code '${dto.customCode}' is already taken`);
      }
      shortCode = dto.customCode;
    } else {
      const counter = await this.storage.incrementCounter();
      shortCode = this.base62.encode(counter, this.config.shortCodeLength);
    }

    const now = new Date();
    const expiresAt = dto.expiresAt
      ? new Date(dto.expiresAt)
      : new Date(now.getTime() + this.config.defaultExpiryDays * 86400 * 1000);

    const record: UrlRecord = {
      shortCode,
      originalUrl: dto.originalUrl,
      userId: userId ?? 'anonymous',
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      isActive: true,
      clickCount: 0,
      title: dto.title,
      ttl: Math.floor(expiresAt.getTime() / 1000),
    };

    await this.storage.putUrl(record);
    await this.cache.set(shortCode, record);

    this.metrics.emitUrlCreated();
    this.logger.log(`Short URL created: ${shortCode} → ${dto.originalUrl}`);

    return {
      shortCode,
      shortUrl: `${this.config.baseUrl}/${shortCode}`,
      record,
    };
  }

  @Traced('shortener.resolve')
  async resolveShortCode(shortCode: string): Promise<string> {
    const record = await this.cache.getOrFetch(shortCode, () => this.storage.getUrl(shortCode));

    if (!record) throw new NotFoundException(`Short code not found: ${shortCode}`);
    if (!record.isActive) throw new NotFoundException('Short URL has been deactivated');
    if (record.expiresAt && new Date(record.expiresAt) < new Date()) {
      throw new NotFoundException('Short URL has expired');
    }

    return record.originalUrl;
  }

  @Traced('shortener.deactivate')
  async deactivate(shortCode: string): Promise<void> {
    const record = await this.storage.getUrl(shortCode);
    if (!record) throw new NotFoundException(`Short code not found: ${shortCode}`);

    await this.storage.deactivateUrl(shortCode);
    await this.cache.invalidate(shortCode);
    this.logger.log(`Short URL deactivated: ${shortCode}`);
  }

  async getUrlDetails(shortCode: string): Promise<UrlRecord> {
    const record = await this.storage.getUrl(shortCode);
    if (!record) throw new NotFoundException(`Short code not found: ${shortCode}`);
    return record;
  }
}
