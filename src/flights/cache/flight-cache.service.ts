import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { NormalizedFlightOffer } from '../types/sabre-search-response.type.js';

const SEARCH_CACHE_TTL_SECONDS = 900;

@Injectable()
export class FlightCacheService implements OnModuleDestroy {
  private readonly logger = new Logger(FlightCacheService.name);
  private readonly redis: Redis;

  constructor(private readonly configService: ConfigService) {
    const redisUrl = this.configService.get<string>('REDIS_URL');
    this.redis = redisUrl
      ? new Redis(redisUrl)
      : new Redis({
          host: this.configService.get<string>('REDIS_HOST') ?? '127.0.0.1',
          port: Number(this.configService.get<string>('REDIS_PORT') ?? 6379),
          password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
        });

    this.redis.on('error', (err) => {
      this.logger.warn(`Redis connection error: ${err.message}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }

  async saveSearchOffers(searchId: string, offers: NormalizedFlightOffer[]): Promise<void> {
    const key = this.buildKey(searchId);
    await this.redis.set(key, JSON.stringify(offers), 'EX', SEARCH_CACHE_TTL_SECONDS);
  }

  async getOffer(searchId: string, offerId: number): Promise<NormalizedFlightOffer | null> {
    const raw = await this.redis.get(this.buildKey(searchId));
    if (!raw) {
      return null;
    }
    const offers = JSON.parse(raw) as NormalizedFlightOffer[];
    return offers.find((offer) => offer.id === offerId) ?? null;
  }

  private buildKey(searchId: string): string {
    return `sabre:search:${searchId}`;
  }
}
