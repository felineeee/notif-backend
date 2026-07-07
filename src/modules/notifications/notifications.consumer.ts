import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { LogStatus } from '@prisma/client';
import { TemplatesService } from '../templates/templates.service';
import { NotificationsService } from './notifications.service';
import * as nodemailer from 'nodemailer';
import * as sgMail from '@sendgrid/mail';
import * as sgClient from '@sendgrid/client';
import { errorMonitor } from 'events';
import { compile, template } from 'handlebars';
import { log } from 'console';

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

    // Nodemailer
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER || 'mock.user@ethereal.email',
        pass: process.env.SMTP_PASS || 'mockpassword123',
      },
    });

    // SendGrid
    const sgApiKey =
      process.env.SENDGRID_API_KEY || 'SG.mock_development_key_123';
    const isDevelopment = process.env.NODE_ENV !== 'production';

    if (isDevelopment) {
      this.logger.log(
        'SendGrid SDK mapping bound to Local Virtual Sandbox Engine (Port 7000)',
      );

      sgClient.setApiKey(sgApiKey);
      sgClient.setDefaultRequest('baseUrl', 'http://localhost:7000');

      sgMail.setClient(sgClient);
    } else {
      sgMail.setApiKey(sgApiKey);
    }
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

  async processNodeMailer(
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

  async process(
    job: Job<{
      logId: string;
      templateId: string;
      recipientEmail?: string;
      compiledMessageBody: string;
    }>,
  ): Promise<any> {
    const { logId, templateId, recipientEmail, compiledMessageBody } = job.data;

    try {
      await sgMail.send({
        to: recipientEmail || 'test-recipient@example.com',
        from: 'no-reply@notifengine.local',
        subject: templateId === 'WELCOME_EMAIL' ? 'Welcome!' : 'System Update',
        html: compiledMessageBody,
        customArgs: { logId: logId },
      });

      this.logger.log(
        `[Job ${job.id}] Sandbox accepted mock message transmission request safely`,
      );
      await this.notificationsService.updateLogStatus(logId, LogStatus.SENT);
      return { success: true };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error occurred';
      this.logger.error(
        `[Job ${job.id}] SendGrid transmission encountered error state: ${errorMessage}`,
      );
    }
  }
}
