import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { LogStatus } from '@prisma/client';
import { TemplatesService } from '../templates/templates.service';
import { NotificationsService } from './notifications.service';
import * as nodemailer from 'nodemailer';
import { errorMonitor } from 'events';

@Processor('EMAIL')
@Injectable()
export class EmailNotificationConsumer extends WorkerHost {
  private readonly logger = new Logger(EmailNotificationConsumer.name);
  private transporter: nodemailer.Transporter;

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {
    super();
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER || 'mock.user@ethereal.email',
        pass: process.env.SMTP_PASS || 'mockpassword123',
      },
    });
  }

  async processMock(
    job: Job<{
      logId: string;
      userId: string;
      templateId: string;
      compiledMessageBody: string;
    }>,
  ): Promise<any> {
    const { logId, compiledMessageBody } = job.data;
    this.logger.log(
      `[Job ${job.id}] Worker handling decoupled background email for processing ID: ${logId}`,
    );
    this.logger.log(
      `[Job ${job.id}] Rendered message payload contents: "${compiledMessageBody}"`,
    );

    try {
      await new Promise((resolve) => setTimeout(resolve, 1500));

      await this.notificationsService.updateLogStatus(logId, LogStatus.SENT);
      this.logger.log(
        `[Job ${job.id}] Asynchronous background email successfully processed.`,
      );
      return { success: true };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error occurred';
      await this.notificationsService.updateLogStatus(
        logId,
        LogStatus.FAILED,
        errorMessage,
      );
      throw error;
    }
  }

  async process(
    job: Job<{
      logId: string;
      compiledMessageBody: string;
      recipientEmail?: string;
    }>,
  ): Promise<any> {
    const { logId, compiledMessageBody, recipientEmail } = job.data;
    const currentAttempt = job.attemptsMade + 1;

    try {
      this.logger.log(
        `[Job ${job.id}] Dispatching SMTP mail payload via Nodemailer...`,
      );

      const info = await this.transporter.sendMail({
        from: '"NotifEngine Core" <no-reply@notifengine.local>',
        to: recipientEmail || 'test-recipient@example.com',
        subject: 'System Alert Blueprint Notification',
        html: compiledMessageBody,
      });

      this.logger.log(
        `[Job ${job.id}] Email successfully accepted by SMTP relay. MessageId: ${info.messageId}`,
      );

      await this.notificationsService.updateLogStatus(logId, LogStatus.SENT);
      return { success: true, messageId: info.messageId };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error occurred';
      this.logger.error(
        `[Job ${job.id}] Nodemailer failed on attempt ${currentAttempt}: ${errorMessage}`,
      );
      if (currentAttempt >= (job.opts.attempts || 3)) {
        await this.notificationsService.updateLogStatus(
          logId,
          LogStatus.FAILED,
          `SMTP Transport Exhausted: ${errorMessage}`,
        );
      }
      throw error;
    }
  }
}
