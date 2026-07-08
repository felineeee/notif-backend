import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import Redis from 'ioredis';

@Injectable()
export class RateLimiterGuard implements CanActivate {
  private redisClient: Redis;
  private readonly WINDOW_SIZE_IN_SECONDS = 60;
  private readonly MAX_REQUESTS_PER_WINDOW = 3;

  constructor(testRedisClient?: Redis) {
    this.redisClient = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
    });
  }

  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const request = context.switchToHttp().getRequest();
    const { userId, channel } = request.body;

    if (!userId || !channel) return true;

    const currentTimeStamp = Date.now();
    const redisKey = `ratelimit: ${userId}:${channel}`;
    const windowStartTimeStamp =
      currentTimeStamp - this.WINDOW_SIZE_IN_SECONDS * 1000;

    const pipeline = this.redisClient.pipeline();

    pipeline.zremrangebyscore(redisKey, 0, windowStartTimeStamp);
    pipeline.zcard(redisKey);
    pipeline.zadd(redisKey, currentTimeStamp, currentTimeStamp.toString());
    pipeline.expire(redisKey, this.WINDOW_SIZE_IN_SECONDS);

    const responses = pipeline.exec();
    const totalRequestsInWindow = responses[1][1] as number;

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
