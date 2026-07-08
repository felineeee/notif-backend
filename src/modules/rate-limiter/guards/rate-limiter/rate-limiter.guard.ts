import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import Redis from 'ioredis';
import { error } from 'console';

@Injectable()
export class RateLimiterGuard implements CanActivate {
  private redisClient: Redis;
  private readonly WINDOW_SIZE_IN_SECONDS = 60;
  private readonly MAX_REQUESTS_PER_WINDOW = 3;

  constructor(testRedisClient?: Redis) {
    this.redisClient =
      testRedisClient ??
      new Redis({
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
      });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const { userId, channel } = request.body;

    if (!userId || !channel) return true;

    const currentTimeStamp = Date.now();
    const redisKey = `ratelimit:${userId}:${channel}`;
    const windowStartTimeStamp =
      currentTimeStamp - this.WINDOW_SIZE_IN_SECONDS * 1000;

    const pipeline = this.redisClient.pipeline();

    pipeline.zremrangebyscore(redisKey, 0, windowStartTimeStamp);
    pipeline.zcard(redisKey);
    pipeline.zadd(redisKey, currentTimeStamp, currentTimeStamp.toString());
    pipeline.expire(redisKey, this.WINDOW_SIZE_IN_SECONDS);

    const responses = await pipeline.exec();

    if (!responses) {
      throw new HttpException(
        {
          statusCode: HttpStatus.SERVICE_UNAVAILABLE,
          error: 'Service Unavailable',
          message: 'Rate limiter is temporarily unavailable, please retry.',
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const [zcardError, zcardResult] = responses[1];
    if (zcardError) {
      throw zcardError;
    }
    const totalRequestsInWindow = zcardResult as number;

    if (totalRequestsInWindow >= this.MAX_REQUESTS_PER_WINDOW) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          message: `Frequency capping triggered: User ${userId} is receiving too many ${channel} notifications. Max limit is ${this.MAX_REQUESTS_PER_WINDOW} per minute.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
