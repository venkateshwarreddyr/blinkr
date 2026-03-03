import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  HttpCode,
  HttpStatus,
  Query,
} from '@nestjs/common';
import { ShortenerService } from './shortener.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { CreateUrlDto } from './dto/create-url.dto';
import { UrlResponse } from './dto/url.response';
import { AppConfigService } from '../config/config.service';

@Controller('api/v1/urls')
export class ShortenerController {
  constructor(
    private readonly shortener: ShortenerService,
    private readonly analytics: AnalyticsService,
    private readonly config: AppConfigService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createUrl(@Body() dto: CreateUrlDto): Promise<UrlResponse> {
    const { shortCode, shortUrl, record } = await this.shortener.createShortUrl(dto);
    return {
      shortCode,
      shortUrl,
      originalUrl: record.originalUrl,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      clickCount: record.clickCount,
      isActive: record.isActive,
    };
  }

  @Get(':code')
  async getUrl(@Param('code') code: string): Promise<UrlResponse> {
    const record = await this.shortener.getUrlDetails(code);
    return {
      shortCode: record.shortCode,
      shortUrl: `${this.config.baseUrl}/${record.shortCode}`,
      originalUrl: record.originalUrl,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      clickCount: record.clickCount,
      isActive: record.isActive,
    };
  }

  @Get(':code/analytics')
  async getAnalytics(
    @Param('code') code: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const fromDate = from ? new Date(from) : new Date(Date.now() - 30 * 86400000);
    const toDate = to ? new Date(to) : new Date();
    return this.analytics.getStats(code, fromDate, toDate);
  }

  @Delete(':code')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteUrl(@Param('code') code: string): Promise<void> {
    await this.shortener.deactivate(code);
  }
}
