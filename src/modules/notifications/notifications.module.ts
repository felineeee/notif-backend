import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { BullBoardModule } from '@bull-board/nestjs';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { EmailNotificationConsumer } from './notifications.consumer';
import { LogStateService } from './services/log-state.service';
import { SmsNotificationConsumer } from './sms.consumer';
import { PushNotificationConsumer } from './push.consumer';
import { WebhooksController } from './webhooks.controller';
import { RateLimiterGuard } from '../rate-limiter/guards/rate-limiter/rate-limiter.guard';
import Redis from 'ioredis';
@Module({
  imports: [
    BullModule.registerQueue(
      { name: 'EMAIL' },
      { name: 'SMS' },
      { name: 'PUSH' },
    ),
    BullBoardModule.forFeature({
      name: 'EMAIL',
      adapter: BullMQAdapter,
    }),
    BullBoardModule.forFeature({
      name: 'SMS',
      adapter: BullMQAdapter,
    }),
    BullBoardModule.forFeature({
      name: 'PUSH',
      adapter: BullMQAdapter,
    }),
  ],
  controllers: [NotificationsController, WebhooksController],
  providers: [
    RateLimiterGuard,
    {
      provide: Redis,
      useFactory: () => {
        return new Redis({
          host: process.env.REDIS_HOST || 'localhost',
          port: 6379,
        });
      },
    },
    NotificationsService,
    EmailNotificationConsumer,
    SmsNotificationConsumer,
    PushNotificationConsumer,
    LogStateService,
  ],
})
export class NotificationsModule {}
