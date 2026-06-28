import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, of, tap } from 'rxjs';
import Redis from 'ioredis';

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private redisClient: Redis;
  private readonly LOCK_TTL_SECONDS = 300;

  constructor() {
    this.redisClient = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
    });
  }

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const request = context.switchToHttp().getRequest();
    const { idempotencyKey } = request.body;

    if (!idempotencyKey) {
      return next.handle();
    }
    const redisKey = `idempotency:${idempotencyKey}`;
    const lockAcquired = await this.redisClient.set(
      redisKey,
      'PROCESSING',
      'EX',
      this.LOCK_TTL_SECONDS,
      'NX',
    );

    if (!lockAcquired) {
      const existingStatus = await this.redisClient.get(redisKey);

      console.warn(
        `[Deduplication Engine] Caught a duplicate signature block for key ${idempotencyKey}`,
      );

      if (existingStatus && existingStatus != 'PROCESSING') {
        const cachedResponse = JSON.parse(existingStatus);
        return of(cachedResponse);
      }

      throw new ConflictException(
        'A request with this exact idempotency signature is already processing.',
      );
    }
    return next.handle().pipe(
      tap(async (response) => {
        await this.redisClient.set(
          redisKey,
          JSON.stringify(response),
          'EX',
          this.LOCK_TTL_SECONDS,
        );
      }),
    );
  }
}
