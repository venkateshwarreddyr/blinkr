import { ConflictException, NotFoundException } from '@nestjs/common';
import { ShortenerService } from '../../src/shortener/shortener.service';
import { Base62Service } from '../../src/shortener/base62.service';
import { DynamoDBService } from '../../src/storage/dynamodb.service';
import { CacheService } from '../../src/cache/cache.service';
import { AppConfigService } from '../../src/config/config.service';
import { MetricsService } from '../../src/observability/metrics.service';
import { UrlRecord } from '../../src/storage/schemas/url-record.interface';

const mockStorage = {
  incrementCounter: jest.fn(),
  putUrl: jest.fn(),
  getUrl: jest.fn(),
  deactivateUrl: jest.fn(),
} as unknown as DynamoDBService;

const mockCache = {
  set: jest.fn(),
  getOrFetch: jest.fn(),
  invalidate: jest.fn(),
} as unknown as CacheService;

const mockConfig = {
  shortCodeLength: 7,
  defaultExpiryDays: 365,
  baseUrl: 'https://short.example.com',
} as AppConfigService;

const mockMetrics = {
  emitUrlCreated: jest.fn(),
} as unknown as MetricsService;

describe('ShortenerService', () => {
  let service: ShortenerService;
  const base62 = new Base62Service();

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ShortenerService(base62, mockStorage, mockCache, mockConfig, mockMetrics);
  });

  describe('createShortUrl', () => {
    it('creates a short URL from atomic counter', async () => {
      (mockStorage.incrementCounter as jest.Mock).mockResolvedValue(1n);
      (mockStorage.putUrl as jest.Mock).mockResolvedValue(undefined);
      (mockCache.set as jest.Mock).mockResolvedValue(undefined);

      const result = await service.createShortUrl({ originalUrl: 'https://example.com' });

      expect(result.shortCode).toBe('0000001');
      expect(result.shortUrl).toBe('https://short.example.com/0000001');
      expect(result.record.originalUrl).toBe('https://example.com');
      expect(result.record.isActive).toBe(true);
      expect(result.record.clickCount).toBe(0);
      expect(mockStorage.putUrl).toHaveBeenCalled();
      expect(mockCache.set).toHaveBeenCalled();
      expect(mockMetrics.emitUrlCreated).toHaveBeenCalled();
    });

    it('creates with custom code', async () => {
      (mockStorage.getUrl as jest.Mock).mockResolvedValue(null);
      (mockStorage.putUrl as jest.Mock).mockResolvedValue(undefined);
      (mockCache.set as jest.Mock).mockResolvedValue(undefined);

      const result = await service.createShortUrl({
        originalUrl: 'https://example.com',
        customCode: 'mycode',
      });

      expect(result.shortCode).toBe('mycode');
    });

    it('throws ConflictException for duplicate custom code', async () => {
      (mockStorage.getUrl as jest.Mock).mockResolvedValue({ shortCode: 'taken' } as UrlRecord);

      await expect(
        service.createShortUrl({ originalUrl: 'https://example.com', customCode: 'taken' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('resolveShortCode', () => {
    it('resolves an active short code', async () => {
      const record: UrlRecord = {
        shortCode: 'abc1234',
        originalUrl: 'https://example.com',
        userId: 'user-1',
        createdAt: '2026-01-01T00:00:00Z',
        expiresAt: '2099-01-01T00:00:00Z',
        isActive: true,
        clickCount: 5,
        ttl: 9999999999,
      };
      (mockCache.getOrFetch as jest.Mock).mockResolvedValue(record);

      const url = await service.resolveShortCode('abc1234');
      expect(url).toBe('https://example.com');
    });

    it('throws NotFoundException for missing code', async () => {
      (mockCache.getOrFetch as jest.Mock).mockResolvedValue(null);

      await expect(service.resolveShortCode('missing')).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException for deactivated URL', async () => {
      (mockCache.getOrFetch as jest.Mock).mockResolvedValue({
        shortCode: 'abc1234',
        originalUrl: 'https://example.com',
        isActive: false,
        expiresAt: '2099-01-01T00:00:00Z',
      } as UrlRecord);

      await expect(service.resolveShortCode('abc1234')).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException for expired URL', async () => {
      (mockCache.getOrFetch as jest.Mock).mockResolvedValue({
        shortCode: 'abc1234',
        originalUrl: 'https://example.com',
        isActive: true,
        expiresAt: '2020-01-01T00:00:00Z',
      } as UrlRecord);

      await expect(service.resolveShortCode('abc1234')).rejects.toThrow(NotFoundException);
    });
  });

  describe('deactivate', () => {
    it('deactivates an existing URL', async () => {
      (mockStorage.getUrl as jest.Mock).mockResolvedValue({ shortCode: 'abc1234' } as UrlRecord);
      (mockStorage.deactivateUrl as jest.Mock).mockResolvedValue(undefined);
      (mockCache.invalidate as jest.Mock).mockResolvedValue(undefined);

      await service.deactivate('abc1234');

      expect(mockStorage.deactivateUrl).toHaveBeenCalledWith('abc1234');
      expect(mockCache.invalidate).toHaveBeenCalledWith('abc1234');
    });

    it('throws NotFoundException for missing code', async () => {
      (mockStorage.getUrl as jest.Mock).mockResolvedValue(null);

      await expect(service.deactivate('missing')).rejects.toThrow(NotFoundException);
    });
  });
});
