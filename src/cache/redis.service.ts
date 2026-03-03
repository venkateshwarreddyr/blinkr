import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../config/config.service';
import { ConsistentHashRing } from './consistent-hash';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly clients = new Map<string, Redis>();
  private readonly ring: ConsistentHashRing;
  private readonly logger = new Logger(RedisService.name);
  private readonly ttlSeconds: number;

  constructor(private readonly config: AppConfigService) {
    this.ring = new ConsistentHashRing(config.hashRingReplicas);
    this.ttlSeconds = config.l2CacheTtlSeconds;
  }

  onModuleInit(): void {
    const nodes = this.config.redisNodes;
    for (const node of nodes) {
      const [host, portStr] = node.split(':');
      const port = parseInt(portStr || '6379', 10);
      const client = new Redis({
        host,
        port,
        lazyConnect: true,
        maxRetriesPerRequest: 3,
        retryStrategy: (times: number) => Math.min(times * 200, 3000),
      });
      client.on('error', (err: Error) => {
        this.logger.error(`Redis client error [${node}]: ${err.message}`);
      });
      this.clients.set(node, client);
      this.ring.addNode(node);
      this.logger.log(`Redis node registered: ${node}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    const disconnects = Array.from(this.clients.values()).map((c) => c.quit());
    await Promise.allSettled(disconnects);
  }

  async get(key: string): Promise<string | null> {
    const client = this.getClient(key);
    if (!client) return null;
    try {
      return await client.get(this.prefixKey(key));
    } catch (err) {
      this.logger.error(`Redis GET failed [${key}]: ${err}`);
      return null;
    }
  }

  async set(key: string, value: string, ttlOverride?: number): Promise<void> {
    const client = this.getClient(key);
    if (!client) return;
    try {
      const ttl = ttlOverride ?? this.ttlSeconds;
      await client.setex(this.prefixKey(key), ttl, value);
    } catch (err) {
      this.logger.error(`Redis SET failed [${key}]: ${err}`);
    }
  }

  async delete(key: string): Promise<void> {
    const client = this.getClient(key);
    if (!client) return;
    try {
      await client.del(this.prefixKey(key));
    } catch (err) {
      this.logger.error(`Redis DEL failed [${key}]: ${err}`);
    }
  }

  async ping(): Promise<boolean> {
    const firstNode = this.ring.getNodes()[0];
    if (!firstNode) return false;
    try {
      const client = this.clients.get(firstNode);
      const pong = await client?.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }

  private getClient(key: string): Redis | null {
    const node = this.ring.getNode(key);
    if (!node) return null;
    return this.clients.get(node) ?? null;
  }

  private prefixKey(key: string): string {
    return `url:${key}`;
  }
}
