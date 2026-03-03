import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { ShortenerService } from '../shortener/shortener.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { MetricsService } from '../observability/metrics.service';

@Controller()
export class RedirectController {
  constructor(
    private readonly shortener: ShortenerService,
    private readonly analytics: AnalyticsService,
    private readonly metrics: MetricsService,
  ) {}

  @Get(':code')
  async redirect(
    @Param('code') code: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const start = Date.now();

    const originalUrl = await this.shortener.resolveShortCode(code);

    this.metrics.emitRedirectLatency(Date.now() - start);

    // Fire-and-forget: enqueue analytics event without blocking response
    setImmediate(() => {
      const ip =
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.socket.remoteAddress ||
        'unknown';

      this.analytics
        .enqueueClick({
          shortCode: code,
          ip,
          userAgent: req.headers['user-agent'] || '',
          referer: req.headers['referer'] || '',
          timestamp: new Date().toISOString(),
        })
        .catch(() => {
          // Swallow analytics errors — never affect redirect
        });
    });

    res.setHeader('Cache-Control', 'public, max-age=60');
    res.redirect(302, originalUrl);
  }
}
