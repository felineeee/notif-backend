import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import * as admin from 'firebase-admin';
import { getMessaging, Message } from 'firebase-admin/messaging';
import { NotificationsService } from './notifications.service';
import { LogStatus } from '@prisma/client';
import { compile } from 'handlebars';
import * as dotenv from 'dotenv';

dotenv.config();

@Processor('PUSH')
@Injectable()
export class PushNotificationConsumer extends WorkerHost {
  private readonly logger = new Logger(PushNotificationConsumer.name);
  constructor(private notificationService: NotificationsService) {
    super();

    const key = Buffer.from(
      process.env.FIREBASE_PRIVATE_KEY_B64 || '',
      'base64',
    ).toString('utf-8');

    if (admin.getApps.length === 0) {
      admin.initializeApp({
        credential: admin.cert({
          projectId: process.env.FIREBASE_PROJECT_ID || 'mock-firebase-project',
          clientEmail:
            process.env.FIREBASE_CLIENT_EMAIL || 'mock-client@firebase.local',
          privateKey: key,
        }),
      });
    }
  }

  async process(
    job: Job<{
      logId: string;
      compiledMessageBody: string;
      deviceToken?: string;
      templateId: string;
    }>,
  ): Promise<any> {
    const { logId, compiledMessageBody, deviceToken, templateId } = job.data;

    try {
      const payload: Message = {
        notification: {
          title:
            templateId === 'MFA_CODE'
              ? 'Verification Security Code'
              : 'System Update',
          body: compiledMessageBody,
        },
        token: deviceToken || 'mock-device-fcm-token-123e4567',
      };

      const response = await getMessaging().send(payload);
      this.logger.log(
        `[Job ${job.id}] Firebase FCM successfully broadcasted push payload: ${response}`,
      );

      await this.notificationService.updateLogStatus(logId, LogStatus.SENT);
      return { success: true, firebaseMessageId: response };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error occurred';
      this.logger.error(`[Push Worker Failure] ${errorMessage}`);
      throw error;
    }
  }
}
