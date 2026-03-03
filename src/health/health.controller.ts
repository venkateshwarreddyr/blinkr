import { Controller, Get } from '@nestjs/common';
import { DynamoDBService } from '../storage/dynamodb.service';
import { RedisService } from '../cache/redis.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly storage: DynamoDBService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  async health() {
    const [dynamo, redisOk] = await Promise.all([
      this.storage.healthCheck(),
      this.redis.ping(),
    ]);

    const status = dynamo && redisOk ? 'ok' : 'degraded';
    return {
      status,
      timestamp: new Date().toISOString(),
      checks: { dynamodb: dynamo, redis: redisOk },
    };
  }
}
