import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { ShortenerController } from '../../src/shortener/shortener.controller';
import { ShortenerService } from '../../src/shortener/shortener.service';
import { AnalyticsService } from '../../src/analytics/analytics.service';
import { AppConfigService } from '../../src/config/config.service';
import { UrlRecord } from '../../src/storage/schemas/url-record.interface';

const sampleRecord: UrlRecord = {
  shortCode: 'abc1234',
  originalUrl: 'https://example.com',
  userId: 'anonymous',
  createdAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2027-01-01T00:00:00.000Z',
  isActive: true,
  clickCount: 0,
  ttl: 9999999999,
};

const mockShortenerService = {
  createShortUrl: jest.fn().mockResolvedValue({
    shortCode: 'abc1234',
    shortUrl: 'https://short.example.com/abc1234',
    record: sampleRecord,
  }),
  getUrlDetails: jest.fn().mockResolvedValue(sampleRecord),
  deactivate: jest.fn().mockResolvedValue(undefined),
};

const mockAnalyticsService = {
  getStats: jest.fn().mockResolvedValue({
    totalClicks: 0,
    clicksByDate: {},
    clicksByCountry: {},
    clicksByDevice: {},
    clicksByBrowser: {},
    topReferrers: [],
  }),
};

const mockConfig = {
  baseUrl: 'https://short.example.com',
};

describe('ShortenerController (integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ShortenerController],
      providers: [
        { provide: ShortenerService, useValue: mockShortenerService },
        { provide: AnalyticsService, useValue: mockAnalyticsService },
        { provide: AppConfigService, useValue: mockConfig },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockShortenerService.createShortUrl.mockResolvedValue({
      shortCode: 'abc1234',
      shortUrl: 'https://short.example.com/abc1234',
      record: sampleRecord,
    });
    mockShortenerService.getUrlDetails.mockResolvedValue(sampleRecord);
  });

  describe('POST /api/v1/urls', () => {
    it('creates a short URL and returns 201', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/urls')
        .send({ originalUrl: 'https://example.com' })
        .expect(201);

      expect(response.body.shortCode).toBe('abc1234');
      expect(response.body.shortUrl).toBe('https://short.example.com/abc1234');
      expect(response.body.originalUrl).toBe('https://example.com');
      expect(response.body.isActive).toBe(true);
    });

    it('rejects invalid URL with 400', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/urls')
        .send({ originalUrl: 'not-a-url' })
        .expect(400);
    });

    it('rejects missing originalUrl with 400', async () => {
      await request(app.getHttpServer()).post('/api/v1/urls').send({}).expect(400);
    });
  });

  describe('GET /api/v1/urls/:code', () => {
    it('returns URL metadata', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/urls/abc1234')
        .expect(200);

      expect(response.body.shortCode).toBe('abc1234');
      expect(response.body.originalUrl).toBe('https://example.com');
    });
  });

  describe('GET /api/v1/urls/:code/analytics', () => {
    it('returns analytics stats', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/urls/abc1234/analytics')
        .expect(200);

      expect(response.body.totalClicks).toBe(0);
      expect(response.body.clicksByDate).toEqual({});
    });
  });

  describe('DELETE /api/v1/urls/:code', () => {
    it('deactivates URL and returns 204', async () => {
      await request(app.getHttpServer()).delete('/api/v1/urls/abc1234').expect(204);

      expect(mockShortenerService.deactivate).toHaveBeenCalledWith('abc1234');
    });
  });
});
