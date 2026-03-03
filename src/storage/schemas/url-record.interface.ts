export interface UrlRecord {
  shortCode: string;
  originalUrl: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  isActive: boolean;
  clickCount: number;
  title?: string;
  ttl: number;
}

export interface AnalyticsRecord {
  shortCode: string;
  sk: string;
  ip: string;
  userAgent: string;
  referer: string;
  country: string;
  city: string;
  device: string;
  browser: string;
  os: string;
  createdAt: string;
  ttl: number;
}
