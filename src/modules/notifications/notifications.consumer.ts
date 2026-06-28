import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { LogStatus } from '@prisma/client';
import { TemplatesService } from '../templates/templates.service';
import { NotificationsService } from './notifications.service';

@Processor('EMAIL')
@Injectable()
export class EmailNotificationConsumer extends WorkerHost {
  private readonly logger = new Logger(EmailNotificationConsumer.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {
    super();
  }

  async process(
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
}
