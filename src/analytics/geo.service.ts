import { Injectable, Logger } from '@nestjs/common';

export interface GeoResult {
  country: string;
  city: string;
}

@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);

  async lookup(ip: string): Promise<GeoResult> {
    const cleanIp = ip.replace(/^::ffff:/, '');

    if (cleanIp === '127.0.0.1' || cleanIp === '::1' || cleanIp === 'unknown') {
      return { country: 'Local', city: 'Localhost' };
    }

    try {
      // Production: replace with MaxMind GeoLite2 reader
      // const reader = await Reader.open('./GeoLite2-City.mmdb');
      // const response = reader.city(cleanIp);
      // return { country: response.country?.isoCode ?? 'Unknown', city: response.city?.names?.en ?? 'Unknown' };
      return { country: 'Unknown', city: 'Unknown' };
    } catch (err) {
      this.logger.warn(`Geo lookup failed for ${cleanIp}: ${err}`);
      return { country: 'Unknown', city: 'Unknown' };
    }
  }
}
