import { RateLimiterGuard } from './rate-limiter.guard';
import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { channel } from 'diagnostics_channel';
import Redis from 'ioredis';
import { Context } from 'twilio/lib/rest/intelligence/v3/configuration';

describe('RateLimiterGuard (Integration Test)', () => {
  let guard: RateLimiterGuard;
  let redisClient: Redis;

  const TEST_API_KEY = 'test_key_123';
  const MAX_REQUEST = 3;
  const WINDOW_MS = 60 * 1000;

  beforeAll(() => {
    redisClient = new Redis({
      host: 'localhost',
      port: 6379,
    });

    guard = new RateLimiterGuard(redisClient);
  });
  const TEST_USER_ID = 'test_user_123';
  const TEST_CHANNEL = 'SMS';
  const redisKey = `ratelimit:${TEST_USER_ID}:${TEST_CHANNEL}`;

  beforeEach(async () => {
    await redisClient.del(redisKey);
  });

  afterEach(async () => {
    await redisClient.del(redisKey);
  });

  afterAll(async () => {
    await redisClient.quit();
  });

  const createMockContext = (apiKey: string): ExecutionContext => {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: { 'x-app-key': apiKey },
          body: { userId: 'test_user_123', channel: 'SMS' },
        }),
      }),
    } as unknown as ExecutionContext;
  };

  describe('Sliding-Window ZSET Execution', () => {
    it('should allow requests under the maximum limit', async () => {
      const context = createMockContext(TEST_API_KEY);

      await expect(guard.canActivate(context)).resolves.toBe(true);
      await expect(guard.canActivate(context)).resolves.toBe(true);

      const thirdRequest = await guard.canActivate(context);
      expect(thirdRequest).toBe(true);
    });

    it('should throw HTTP 429 Too Many Requests when the limit is breached', async () => {
      const context = createMockContext(TEST_API_KEY);

      await guard.canActivate(context);
      await guard.canActivate(context);
      await guard.canActivate(context);

      try {
        await guard.canActivate(context);
      } catch (error) {
        if (error instanceof HttpException) {
          expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
          expect(error.getResponse()).toBe(
            'Frequency capping triggered: Too many requests',
          );
        } else {
          fail('Expected error to be an instance of HttpException');
        }
      }
    });

    it('should allow a new request if previous requests age out of the sliding window', async () => {
      const context = createMockContext(TEST_API_KEY);
      const now = Date.now();

      const oldTimestamp = now - (60 * 1000 + 1000);

      await redisClient.zadd(redisKey, oldTimestamp, `${oldTimestamp}-req1`);
      await redisClient.zadd(redisKey, oldTimestamp, `${oldTimestamp}-req2`);
      await redisClient.zadd(redisKey, oldTimestamp, `${oldTimestamp}-req3`);

      const result = await guard.canActivate(context);

      expect(result).toBe(true);

      const remainingCount = await redisClient.zcard(redisKey);
      expect(remainingCount).toBe(1);
    });
  });
});
