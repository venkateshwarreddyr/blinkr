import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService) {}

  get appMode(): 'api' | 'worker' | 'all' {
    return this.config.get<string>('APP_MODE', 'api') as 'api' | 'worker' | 'all';
  }

  get port(): number {
    return this.config.get<number>('PORT', 8000);
  }

  get host(): string {
    return this.config.get<string>('HOST', '0.0.0.0');
  }

  get awsRegion(): string {
    return this.config.get<string>('AWS_REGION', 'us-east-1');
  }

  get dynamodbUrlsTable(): string {
    return this.config.get<string>('DYNAMODB_URLS_TABLE', 'url-shortener-urls');
  }

  get dynamodbAnalyticsTable(): string {
    return this.config.get<string>('DYNAMODB_ANALYTICS_TABLE', 'url-shortener-analytics');
  }

  get sqsAnalyticsQueueUrl(): string {
    return this.config.getOrThrow<string>('SQS_ANALYTICS_QUEUE_URL');
  }

  get redisNodes(): string[] {
    const raw = this.config.get<string>('REDIS_NODES', 'localhost:6379');
    return raw.split(',').map((n) => n.trim());
  }

  get hashRingReplicas(): number {
    return this.config.get<number>('HASH_RING_REPLICAS', 150);
  }

  get l1CacheMaxSize(): number {
    return this.config.get<number>('L1_CACHE_MAX_SIZE', 10000);
  }

  get l1CacheTtlSeconds(): number {
    return this.config.get<number>('L1_CACHE_TTL_SECONDS', 300);
  }

  get l2CacheTtlSeconds(): number {
    return this.config.get<number>('L2_CACHE_TTL_SECONDS', 3600);
  }

  get baseUrl(): string {
    return this.config.get<string>('BASE_URL', 'https://short.example.com');
  }

  get shortCodeLength(): number {
    return this.config.get<number>('SHORT_CODE_LENGTH', 7);
  }

  get defaultExpiryDays(): number {
    return this.config.get<number>('DEFAULT_EXPIRY_DAYS', 365);
  }

  get otlpEndpoint(): string {
    return this.config.get<string>('OTLP_ENDPOINT', 'http://localhost:4318');
  }

  get serviceName(): string {
    return this.config.get<string>('SERVICE_NAME', 'url-shortener');
  }

  get serviceVersion(): string {
    return this.config.get<string>('SERVICE_VERSION', '1.0.0');
  }

  get environment(): string {
    return this.config.get<string>('ENVIRONMENT', 'development');
  }

  get useLocalstack(): boolean {
    return this.config.get<boolean>('USE_LOCALSTACK', false);
  }

  get localstackEndpoint(): string {
    return this.config.get<string>('LOCALSTACK_ENDPOINT', 'http://localhost:4566');
  }
}
