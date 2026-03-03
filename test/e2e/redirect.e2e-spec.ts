import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { RedirectController } from '../../src/redirect/redirect.controller';
import { ShortenerService } from '../../src/shortener/shortener.service';
import { AnalyticsService } from '../../src/analytics/analytics.service';
import { MetricsService } from '../../src/observability/metrics.service';

const mockShortenerService = {
  resolveShortCode: jest.fn(),
};

const mockAnalyticsService = {
  enqueueClick: jest.fn().mockResolvedValue(undefined),
};

const mockMetricsService = {
  emitRedirectLatency: jest.fn(),
};

describe('RedirectController (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [RedirectController],
      providers: [
        { provide: ShortenerService, useValue: mockShortenerService },
        { provide: AnalyticsService, useValue: mockAnalyticsService },
        { provide: MetricsService, useValue: mockMetricsService },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('redirects with 302 and Location header', async () => {
    mockShortenerService.resolveShortCode.mockResolvedValue('https://example.com/long-url');

    const response = await request(app.getHttpServer()).get('/abc1234').expect(302);

    expect(response.headers['location']).toBe('https://example.com/long-url');
    expect(response.headers['cache-control']).toBe('public, max-age=60');
    expect(mockShortenerService.resolveShortCode).toHaveBeenCalledWith('abc1234');
  });

  it('returns 404 for non-existent short code', async () => {
    const { NotFoundException } = await import('@nestjs/common');
    mockShortenerService.resolveShortCode.mockRejectedValue(
      new NotFoundException('Short code not found'),
    );

    await request(app.getHttpServer()).get('/missing').expect(404);
  });

  it('fires analytics event asynchronously', async () => {
    mockShortenerService.resolveShortCode.mockResolvedValue('https://example.com');

    await request(app.getHttpServer()).get('/abc1234').expect(302);

    // Analytics is fire-and-forget via setImmediate — wait briefly
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(mockAnalyticsService.enqueueClick).toHaveBeenCalledWith(
      expect.objectContaining({
        shortCode: 'abc1234',
      }),
    );
  });

  it('records redirect latency metric', async () => {
    mockShortenerService.resolveShortCode.mockResolvedValue('https://example.com');

    await request(app.getHttpServer()).get('/test123').expect(302);

    expect(mockMetricsService.emitRedirectLatency).toHaveBeenCalledWith(expect.any(Number));
  });
});
