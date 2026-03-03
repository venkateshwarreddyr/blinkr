import { CacheService } from '../../src/cache/cache.service';
import { RedisService } from '../../src/cache/redis.service';
import { AppConfigService } from '../../src/config/config.service';
import { MetricsService } from '../../src/observability/metrics.service';
import { UrlRecord } from '../../src/storage/schemas/url-record.interface';

const mockRedis = {
  get: jest.fn(),
  set: jest.fn(),
  delete: jest.fn(),
} as unknown as RedisService;

const mockConfig = {
  l1CacheMaxSize: 100,
  l1CacheTtlSeconds: 60,
  l2CacheTtlSeconds: 300,
} as AppConfigService;

const mockMetrics = {
  emitCacheHit: jest.fn(),
  emitCacheMiss: jest.fn(),
} as unknown as MetricsService;

const sampleRecord: UrlRecord = {
  shortCode: 'abc1234',
  originalUrl: 'https://example.com',
  userId: 'user-1',
  createdAt: '2026-01-01T00:00:00Z',
  expiresAt: '2027-01-01T00:00:00Z',
  isActive: true,
  clickCount: 0,
  ttl: 9999999999,
};

describe('CacheService', () => {
  let service: CacheService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CacheService(mockRedis, mockConfig, mockMetrics);
  });

  it('returns L1 hit without calling Redis or loader', async () => {
    await service.set('abc1234', sampleRecord);

    const loader = jest.fn();
    const result = await service.getOrFetch('abc1234', loader);

    expect(result).toEqual(sampleRecord);
    expect(mockMetrics.emitCacheHit).toHaveBeenCalledWith('L1');
    expect(mockRedis.get).not.toHaveBeenCalled();
    expect(loader).not.toHaveBeenCalled();
  });

  it('falls through to Redis on L1 miss', async () => {
    (mockRedis.get as jest.Mock).mockResolvedValue(JSON.stringify(sampleRecord));

    const loader = jest.fn();
    const result = await service.getOrFetch('abc1234', loader);

    expect(result).toEqual(sampleRecord);
    expect(mockMetrics.emitCacheHit).toHaveBeenCalledWith('L2');
    expect(loader).not.toHaveBeenCalled();
  });

  it('calls loader on full miss and populates both layers', async () => {
    (mockRedis.get as jest.Mock).mockResolvedValue(null);
    const loader = jest.fn().mockResolvedValue(sampleRecord);

    const result = await service.getOrFetch('abc1234', loader);

    expect(result).toEqual(sampleRecord);
    expect(mockMetrics.emitCacheMiss).toHaveBeenCalled();
    expect(mockRedis.set).toHaveBeenCalled();
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('returns null on full miss with no DynamoDB record', async () => {
    (mockRedis.get as jest.Mock).mockResolvedValue(null);
    const loader = jest.fn().mockResolvedValue(null);

    const result = await service.getOrFetch('missing', loader);

    expect(result).toBeNull();
  });

  it('invalidates both L1 and Redis', async () => {
    await service.set('abc1234', sampleRecord);
    await service.invalidate('abc1234');

    (mockRedis.get as jest.Mock).mockResolvedValue(null);
    const loader = jest.fn().mockResolvedValue(null);
    await service.getOrFetch('abc1234', loader);

    expect(loader).toHaveBeenCalledTimes(1);
    expect(mockRedis.delete).toHaveBeenCalledWith('abc1234');
  });
});
