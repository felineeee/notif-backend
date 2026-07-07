import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SendNotificationDto } from './dto/send-notification.dto';
import { LogStatus } from '@prisma/client';
import { LogStateService } from './services/log-state.service';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { TemplatesService } from '../templates/templates.service';

@Injectable()
export class NotificationsService {
  constructor(
    private prisma: PrismaService,
    private templatesService: TemplatesService,
    private logStateService: LogStateService,
    private readonly PRIORITY_MAP: Record<string, number> = {
      MFA_CODE: 1,
      PASSWORD_RESET: 2,
      WELCOME_EMAIL: 10,
    },
    @InjectQueue('EMAIL') private emailQueue: Queue,
    @InjectQueue('SMS') private smsQueue: Queue,
    @InjectQueue('PUSH') private pushQueue: Queue,
  ) {}

  async processSynchronusNotification(dto: SendNotificationDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      include: {
        settings: {
          where: { channel: dto.channel },
        },
      },
    });

    if (!user) {
      throw new BadRequestException(
        `Target profile error: User ${dto.userId} not found.`,
      );
    }

    const userSettings = user.settings[0];
    if (userSettings && !userSettings.isOptedIn) {
      return {
        success: false,
        message: `Action suppressed: Recipient has turned off native ${dto.channel} configurations.`,
      };
    }

    const log = await this.prisma.notificationLog.create({
      data: {
        userId: dto.userId,
        channel: dto.channel,
        templateId: dto.templateId,
        idempotencyKey: dto.idempotencyKey || null,
        status: LogStatus.QUEUED,
      },
    });

    try {
      console.log(
        `[Processing Event Trace] Sending template ${dto.templateId} straight to User ${dto.userId}`,
      );

      await this.prisma.notificationLog.update({
        where: { id: log.id },
        data: { status: LogStatus.SENT },
      });

      return {
        notificationId: log.id,
        status: 'SENT',
        message:
          'Synchronous validation blueprint pipeline completed successfully.',
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error occured';
      await this.prisma.notificationLog.update({
        where: { id: log.id },
        data: { status: LogStatus.FAILED, errorMessage: errorMessage },
      });
      throw new HttpException(
        'Asynchronous delivery simulation failed.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async processAsynchronousNotification(dto: SendNotificationDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      include: {
        settings: {
          where: { channel: dto.channel },
        },
      },
    });

    if (!user) {
      throw new BadRequestException(
        `Target profile error: User ${dto.userId} not found.`,
      );
    }

    const userSettings = user.settings[0];
    if (userSettings && !userSettings.isOptedIn) {
      return {
        success: false,
        message: `Action suppressed: Recipient has turned off native ${dto.channel} configurations.`,
      };
    }

    const log = await this.prisma.notificationLog.create({
      data: {
        userId: dto.userId,
        channel: dto.channel,
        templateId: dto.templateId,
        idempotencyKey: dto.idempotencyKey || null,
        status: LogStatus.QUEUED,
      },
    });

    const targetQueue = this.getQueueByChannel(dto.channel);
    const assignedPriority = this.PRIORITY_MAP[dto.templateId] || 5;
    const compiledBody = this.templatesService.compile(
      dto.templateId,
      dto.variables,
    );

    await targetQueue.add(
      'dispatch-notification',
      {
        logId: log.id,
        userId: dto.userId,
        templateId: dto.templateId,
        compiledMessageBody: compiledBody,
      },
      {
        priority: assignedPriority,
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
      },
    );

    return {
      notificationId: log.id,
      status: 'QUEUED',
      message: 'Event safely offloaded to decoupled async engine pipeline.',
    };
  }

  async updateLogStatus(
    logId: string,
    targetStatus: LogStatus,
    errorMessage?: string,
  ) {
    return await this.prisma.$transaction(async (tx) => {
      const existingLog = await tx.notificationLog.findUnique({
        where: { id: logId },
      });

      if (!existingLog) {
        throw new BadRequestException(
          `Log sequence mismatch: Log tracing record ${logId} not found.`,
        );
      }

      // ERR existingLog possibly null
      if (
        !this.logStateService.isValidTransitions(
          existingLog!.status,
          targetStatus,
        )
      ) {
        console.warn(
          `[DLP Engine Boundary] Suppressed an out-of-order update attempt. Target status: '${targetStatus}' is invalid for a log currently marked as '${existingLog!.status}'.`,
        );
        return existingLog;
      }

      return await tx.notificationLog.update({
        where: { id: logId },
        data: {
          status: targetStatus,
          sequenceNUmber: existingLog!.sequenceNUmber + 1,
          errorMessage: errorMessage || null,
        },
      });
    });
  }
  private getQueueByChannel(channel: string): Queue {
    if (channel === 'EMAIL') return this.emailQueue;
    if (channel === 'SMS') return this.smsQueue;
    if (channel === 'PUSH') return this.pushQueue;
    throw new BadRequestException(
      `Unsupported engine channel route: ${channel}`,
    );
  }
}
