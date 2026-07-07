import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { Twilio } from 'twilio';
import { NotificationsService } from './notifications.service';
import { LogStatus } from '@prisma/client';

@Processor('SMS')
@Injectable()
export class SmsNotificationConsumer extends WorkerHost {
  private readonly logger = new Logger(SmsNotificationConsumer.name);
  private twilioClient: Twilio;

  constructor(private notificationService: NotificationsService) {
    super();

    const accountSid =
      process.env.TWILIO_ACCOUNT_SID || 'ACXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX';
    const authToken = process.env.TWILIO_AUTH_TOKEN || 'twilio_auth_token';
    this.twilioClient = new Twilio(accountSid, authToken);
  }

  async process(
    job: Job<{
      logId: string;
      compiledMessageBody: string;
      recipientPhone?: string;
    }>,
  ): Promise<any> {
    const { logId, compiledMessageBody, recipientPhone } = job.data;

    try {
      this.logger.log(`[Job ${job.id}] Invoking Twilio SMS API Gateway...`);

      const message = await this.twilioClient.messages.create({
        body: compiledMessageBody,
        from: process.env.TWILIO_PHONE_NUMBER || '+15017122661',
        to: recipientPhone || '+1234567890',
        statusCallback: `http://mydomain.com/v1/webhooks/twilio?logId${logId}`,
      });

      this.logger.log(
        `[Job ${job.id}] Twilio acknowledged SMS transmission. SID: ${message.sid}`,
      );

      await this.notificationService.updateLogStatus(logId, LogStatus.SENT);
      return { success: true, twilioSid: message.sid };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error occurred';
      this.logger.error(`[SMS Worker Failure] ${errorMessage}`);
    }
  }
}
