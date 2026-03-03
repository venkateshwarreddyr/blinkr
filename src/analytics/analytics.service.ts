import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { SqsService } from '../queue/sqs.service';
import { DynamoDBService } from '../storage/dynamodb.service';
import { GeoService } from './geo.service';
import { DeviceService } from './device.service';
import { MetricsService } from '../observability/metrics.service';
import { AnalyticsRecord } from '../storage/schemas/url-record.interface';

export interface ClickEvent {
  shortCode: string;
  ip: string;
  userAgent: string;
  referer: string;
  timestamp: string;
}

export interface ClickStats {
  totalClicks: number;
  clicksByDate: Record<string, number>;
  clicksByCountry: Record<string, number>;
  clicksByDevice: Record<string, number>;
  clicksByBrowser: Record<string, number>;
  topReferrers: Array<{ referer: string; count: number }>;
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    private readonly sqs: SqsService,
    private readonly storage: DynamoDBService,
    private readonly geo: GeoService,
    private readonly device: DeviceService,
    private readonly metrics: MetricsService,
  ) {}

  async enqueueClick(event: ClickEvent): Promise<void> {
    await this.sqs.sendMessage({ type: 'click', ...event });
  }

  async processClickBatch(events: ClickEvent[]): Promise<void> {
    await Promise.allSettled(events.map((event) => this.processClick(event)));
  }

  private async processClick(event: ClickEvent): Promise<void> {
    try {
      const [geoResult, deviceInfo] = await Promise.all([
        this.geo.lookup(event.ip),
        Promise.resolve(this.device.parse(event.userAgent)),
      ]);

      const record: AnalyticsRecord = {
        shortCode: event.shortCode,
        sk: `${event.timestamp}#${uuidv4()}`,
        ip: event.ip,
        userAgent: event.userAgent,
        referer: event.referer || 'direct',
        country: geoResult.country,
        city: geoResult.city,
        device: deviceInfo.device,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
        createdAt: event.timestamp,
        ttl: Math.floor(Date.now() / 1000) + 90 * 86400,
      };

      await Promise.all([
        this.storage.putAnalytics(record),
        this.storage.incrementClickCount(event.shortCode),
      ]);

      this.metrics.emitClickProcessed();
    } catch (err) {
      this.logger.error(`Failed to process click for ${event.shortCode}: ${err}`);
      throw err;
    }
  }

  async getStats(shortCode: string, fromDate: Date, toDate: Date): Promise<ClickStats> {
    const records = await this.storage.queryAnalytics(
      shortCode,
      fromDate.toISOString(),
      toDate.toISOString(),
    );

    const clicksByDate: Record<string, number> = {};
    const clicksByCountry: Record<string, number> = {};
    const clicksByDevice: Record<string, number> = {};
    const clicksByBrowser: Record<string, number> = {};
    const referrerMap: Record<string, number> = {};

    for (const r of records) {
      const date = r.createdAt.substring(0, 10);
      clicksByDate[date] = (clicksByDate[date] ?? 0) + 1;
      clicksByCountry[r.country] = (clicksByCountry[r.country] ?? 0) + 1;
      clicksByDevice[r.device] = (clicksByDevice[r.device] ?? 0) + 1;
      clicksByBrowser[r.browser] = (clicksByBrowser[r.browser] ?? 0) + 1;
      referrerMap[r.referer] = (referrerMap[r.referer] ?? 0) + 1;
    }

    const topReferrers = Object.entries(referrerMap)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([referer, count]) => ({ referer, count }));

    return {
      totalClicks: records.length,
      clicksByDate,
      clicksByCountry,
      clicksByDevice,
      clicksByBrowser,
      topReferrers,
    };
  }
}
