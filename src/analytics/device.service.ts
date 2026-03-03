import { Injectable } from '@nestjs/common';
import { UAParser } from 'ua-parser-js';

export interface DeviceInfo {
  device: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown';
  browser: string;
  os: string;
}

@Injectable()
export class DeviceService {
  parse(userAgent: string): DeviceInfo {
    const parser = new UAParser(userAgent);
    const result = parser.getResult();

    let device: DeviceInfo['device'] = 'desktop';
    const deviceType = result.device?.type;

    if (deviceType === 'mobile') device = 'mobile';
    else if (deviceType === 'tablet') device = 'tablet';
    else if (/bot|crawler|spider/i.test(userAgent)) device = 'bot';

    return {
      device,
      browser: result.browser?.name ?? 'Unknown',
      os: result.os?.name ?? 'Unknown',
    };
  }
}
