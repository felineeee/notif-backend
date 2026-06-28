import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SendNotificationDto } from './dto/send-notification.dto';
import { LogStatus } from '@prisma/client';

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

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
}
