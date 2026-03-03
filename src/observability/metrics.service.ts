import { Injectable } from '@nestjs/common';

@Injectable()
export class MetricsService {
  private readonly namespace = 'UrlShortener';
  private readonly environment = process.env.ENVIRONMENT || 'development';

  emitRedirectLatency(ms: number): void {
    this.emitMetric('RedirectLatencyMs', ms, 'Milliseconds');
  }

  emitCacheHit(layer: 'L1' | 'L2'): void {
    this.emitMetric(`CacheHit_${layer}`, 1, 'Count');
  }

  emitCacheMiss(): void {
    this.emitMetric('CacheMiss', 1, 'Count');
  }

  emitUrlCreated(): void {
    this.emitMetric('UrlCreated', 1, 'Count');
  }

  emitClickProcessed(): void {
    this.emitMetric('ClickProcessed', 1, 'Count');
  }

  emitAnalyticsQueueDepth(depth: number): void {
    this.emitMetric('AnalyticsQueueDepth', depth, 'Count');
  }

  private emitMetric(name: string, value: number, unit: string): void {
    const emfLog = {
      _aws: {
        Timestamp: Date.now(),
        CloudWatchMetrics: [
          {
            Namespace: this.namespace,
            Dimensions: [['environment']],
            Metrics: [{ Name: name, Unit: unit }],
          },
        ],
      },
      environment: this.environment,
      [name]: value,
    };
    process.stdout.write(JSON.stringify(emfLog) + '\n');
  }
}
