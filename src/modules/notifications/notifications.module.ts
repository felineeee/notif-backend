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
    NotificationsService,
    EmailNotificationConsumer,
    SmsNotificationConsumer,
    PushNotificationConsumer,
    LogStateService,
  ],
})
export class NotificationsModule {}
